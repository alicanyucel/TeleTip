import { inject, Injectable, InjectionToken } from '@angular/core';
import { HubConnection, HubConnectionBuilder } from '@microsoft/signalr';
import { AuthService } from './auth.service';
import { getHubUrl } from './mobile-hub-url';

export type ConsultationConnectionState = 'connecting' | 'connected' | 'disconnected';

export interface ConsultationSignalListener {
  joined(participantCount: number): void;
  participantJoined(role: string): void;
  participantLeft(role: string): void;
  offer(sdp: string): void;
  answer(sdp: string): void;
  iceCandidate(candidate: RTCIceCandidateInit): void;
}

export const CONSULTATION_HUB_FACTORY = new InjectionToken<(accessTokenFactory: () => string) => HubConnection>(
  'Consultation hub factory',
  {
    providedIn: 'root',
    factory: () => accessTokenFactory => new HubConnectionBuilder()
    .withUrl(getHubUrl('consultation'), { accessTokenFactory })
      .withAutomaticReconnect()
      .build()
  }
);

@Injectable()
export class ConsultationRealtimeService {
  private readonly createHub = inject(CONSULTATION_HUB_FACTORY);
  private connection: HubConnection | null = null;
  private stopped = false;
  private signalListener: ConsultationSignalListener | null = null;

  constructor(private readonly auth: AuthService) {}

  listenForSignals(listener: ConsultationSignalListener | null): void {
    this.signalListener = listener;
  }

  async connect(id: string, onMessage: () => void, onState: (state: ConsultationConnectionState) => void): Promise<void> {
    if (this.auth.isDemo()) throw new Error('Demo modunda canlı bağlantı kullanılamaz.');
    if (this.connection) throw new Error('Canlı bağlantı zaten başlatıldı.');
    this.stopped = false;
    const connection = this.createHub(() => {
      const token = this.auth.getToken();
      if (!token) throw new Error('Oturum bulunamadı.');
      return token;
    });
    this.connection = connection;
    connection.on('ChatMessageReceived', onMessage);
    connection.on('ConsultationJoined', (joined: { participantCount: number }) => this.signalListener?.joined(joined.participantCount));
    connection.on('ParticipantJoined', (role: string) => this.signalListener?.participantJoined(role));
    connection.on('ParticipantLeft', (role: string) => this.signalListener?.participantLeft(role));
    connection.on('WebRtcOfferReceived', (message: { sdp: string }) => this.signalListener?.offer(message.sdp));
    connection.on('WebRtcAnswerReceived', (message: { sdp: string }) => this.signalListener?.answer(message.sdp));
    connection.on('IceCandidateReceived', (message: { candidate: string; sdpMid: string | null; sdpMLineIndex: number | null }) =>
      this.signalListener?.iceCandidate({ candidate: message.candidate, sdpMid: message.sdpMid, sdpMLineIndex: message.sdpMLineIndex }));
    connection.onreconnecting(() => onState('connecting'));
    connection.onclose(() => {
      if (this.connection === connection) this.connection = null;
      if (!this.stopped) onState('disconnected');
    });
    connection.onreconnected(async () => {
      try {
        await connection.invoke('JoinConsultation', { consultationId: id });
        if (!this.stopped) { onState('connected'); onMessage(); }
      } catch {
        if (!this.stopped) onState('disconnected');
        await this.disconnect();
      }
    });
    onState('connecting');
    try {
      await connection.start();
      if (this.stopped) return;
      await connection.invoke('JoinConsultation', { consultationId: id });
      if (!this.stopped) onState('connected');
    } catch (error) {
      await this.disconnect();
      onState('disconnected');
      throw error;
    }
  }

  send(id: string, message: string): Promise<void> {
    if (!this.connection) return Promise.reject(new Error('Canlı bağlantı kurulmadı.'));
    return this.connection.invoke('SendChatMessage', id, message);
  }

  sendOffer(id: string, sdp: string): Promise<void> {
    return this.invokeSignal('SendOffer', id, sdp);
  }

  sendAnswer(id: string, sdp: string): Promise<void> {
    return this.invokeSignal('SendAnswer', id, sdp);
  }

  sendIceCandidate(id: string, candidate: RTCIceCandidateInit): Promise<void> {
    return this.invokeSignal('SendIceCandidate', id, candidate.candidate ?? '', candidate.sdpMid ?? null, candidate.sdpMLineIndex ?? null);
  }

  private invokeSignal(method: string, ...args: unknown[]): Promise<void> {
    if (!this.connection) return Promise.reject(new Error('Canlı bağlantı kurulmadı.'));
    return this.connection.invoke(method, ...args);
  }

  async disconnect(): Promise<void> {
    this.stopped = true;
    const connection = this.connection;
    this.connection = null;
    if (connection) await connection.stop();
  }
}
