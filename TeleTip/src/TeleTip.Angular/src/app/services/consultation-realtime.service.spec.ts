import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth.service';
import { CONSULTATION_HUB_FACTORY, ConsultationRealtimeService } from './consultation-realtime.service';

describe('ConsultationRealtimeService', () => {
  const callbacks: Record<string, (...args: unknown[]) => unknown> = {};
  const connection = {
    on: vi.fn((name: string, callback: () => unknown) => { callbacks[name] = callback; }),
    onreconnecting: vi.fn((callback: () => unknown) => { callbacks['reconnecting'] = callback; }),
    onreconnected: vi.fn((callback: () => unknown) => { callbacks['reconnected'] = callback; }),
    onclose: vi.fn((callback: () => unknown) => { callbacks['close'] = callback; }),
    start: vi.fn().mockResolvedValue(undefined),
    stop: vi.fn().mockResolvedValue(undefined),
    invoke: vi.fn().mockResolvedValue(undefined)
  };
  const isDemo = vi.fn(() => false);
  const createHub = vi.fn(() => connection);
  beforeEach(() => {
    vi.clearAllMocks();
    isDemo.mockReturnValue(false);
    TestBed.configureTestingModule({
      providers: [
        ConsultationRealtimeService,
        { provide: AuthService, useValue: { getToken: () => 'token', isDemo } },
        { provide: CONSULTATION_HUB_FACTORY, useValue: createHub }
      ]
    });
  });

  it('does not create a live connection in demo mode', async () => {
    isDemo.mockReturnValue(true);
    const service = TestBed.inject(ConsultationRealtimeService);
    await expect(service.connect('consultation', vi.fn(), vi.fn())).rejects.toThrow('Demo modunda');
    expect(createHub).not.toHaveBeenCalled();
    expect(connection.start).not.toHaveBeenCalled();
  });

  it('joins the consultation, sends messages, rejoins after reconnect and stops', async () => {
    const service = TestBed.inject(ConsultationRealtimeService);
    const onMessage = vi.fn();
    const onState = vi.fn();
    await service.connect('consultation', onMessage, onState);
    expect(connection.invoke).toHaveBeenCalledWith('JoinConsultation', { consultationId: 'consultation' });
    expect(onState).toHaveBeenLastCalledWith('connected');
    await service.send('consultation', 'Merhaba');
    expect(connection.invoke).toHaveBeenCalledWith('SendChatMessage', 'consultation', 'Merhaba');
    callbacks['reconnecting']();
    expect(onState).toHaveBeenLastCalledWith('connecting');
    await callbacks['reconnected']();
    expect(connection.invoke).toHaveBeenCalledTimes(3);
    expect(onMessage).toHaveBeenCalled();
    await service.disconnect();
    expect(connection.stop).toHaveBeenCalled();
  });

  it('allows a new connection after the hub closes', async () => {
    const service = TestBed.inject(ConsultationRealtimeService);
    const onState = vi.fn();
    await service.connect('consultation', vi.fn(), onState);
    callbacks['close']();
    expect(onState).toHaveBeenLastCalledWith('disconnected');
    await service.connect('consultation', vi.fn(), onState);
    expect(connection.start).toHaveBeenCalledTimes(2);
    await service.disconnect();
  });

  it('forwards WebRTC signals and participant events to the listener', async () => {
    const service = TestBed.inject(ConsultationRealtimeService);
    await service.connect('consultation', vi.fn(), vi.fn());
    const listener = { joined: vi.fn(), participantJoined: vi.fn(), participantLeft: vi.fn(), offer: vi.fn(), answer: vi.fn(), iceCandidate: vi.fn() };
    service.listenForSignals(listener);
    callbacks['ParticipantJoined']('Patient');
    callbacks['WebRtcOfferReceived']({ consultationId: 'consultation', senderId: 'x', sdp: 'offer-sdp' });
    callbacks['IceCandidateReceived']({ consultationId: 'consultation', senderId: 'x', candidate: 'cand', sdpMid: '0', sdpMLineIndex: 0 });
    expect(listener.participantJoined).toHaveBeenCalledWith('Patient');
    expect(listener.offer).toHaveBeenCalledWith('offer-sdp');
    expect(listener.iceCandidate).toHaveBeenCalledWith({ candidate: 'cand', sdpMid: '0', sdpMLineIndex: 0 });
    service.listenForSignals(null);
    callbacks['ParticipantLeft']('Patient');
    expect(listener.participantLeft).not.toHaveBeenCalled();
    await service.disconnect();
  });

  it('sends SDP and ICE candidates with the hub argument order', async () => {
    const service = TestBed.inject(ConsultationRealtimeService);
    await service.connect('consultation', vi.fn(), vi.fn());
    await service.sendOffer('consultation', 'offer-sdp');
    await service.sendAnswer('consultation', 'answer-sdp');
    await service.sendIceCandidate('consultation', { candidate: 'cand', sdpMid: '1', sdpMLineIndex: 2 });
    expect(connection.invoke).toHaveBeenCalledWith('SendOffer', 'consultation', 'offer-sdp');
    expect(connection.invoke).toHaveBeenCalledWith('SendAnswer', 'consultation', 'answer-sdp');
    expect(connection.invoke).toHaveBeenCalledWith('SendIceCandidate', 'consultation', 'cand', '1', 2);
    await service.disconnect();
  });
});
