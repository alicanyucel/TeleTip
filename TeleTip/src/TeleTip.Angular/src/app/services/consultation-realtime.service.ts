import { inject, Injectable, InjectionToken } from '@angular/core';
import { HubConnection, HubConnectionBuilder } from '@microsoft/signalr';
import { AuthService } from './auth.service';

export type ConsultationConnectionState = 'connecting' | 'connected' | 'disconnected';

export const CONSULTATION_HUB_FACTORY = new InjectionToken<(accessTokenFactory: () => string) => HubConnection>(
  'Consultation hub factory',
  {
    providedIn: 'root',
    factory: () => accessTokenFactory => new HubConnectionBuilder()
      .withUrl('/hubs/consultation', { accessTokenFactory })
      .withAutomaticReconnect()
      .build()
  }
);

@Injectable()
export class ConsultationRealtimeService {
  private readonly createHub = inject(CONSULTATION_HUB_FACTORY);
  private connection: HubConnection | null = null;
  private stopped = false;

  constructor(private readonly auth: AuthService) {}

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

  async disconnect(): Promise<void> {
    this.stopped = true;
    const connection = this.connection;
    this.connection = null;
    if (connection) await connection.stop();
  }
}
