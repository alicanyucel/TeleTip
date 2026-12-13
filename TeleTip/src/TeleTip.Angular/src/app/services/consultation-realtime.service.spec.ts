import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth.service';
import { CONSULTATION_HUB_FACTORY, ConsultationRealtimeService } from './consultation-realtime.service';

describe('ConsultationRealtimeService', () => {
  const callbacks: Record<string, () => unknown> = {};
  const connection = {
    on: vi.fn((name: string, callback: () => unknown) => { callbacks[name] = callback; }),
    onreconnecting: vi.fn((callback: () => unknown) => { callbacks['reconnecting'] = callback; }),
    onreconnected: vi.fn((callback: () => unknown) => { callbacks['reconnected'] = callback; }),
    onclose: vi.fn((callback: () => unknown) => { callbacks['close'] = callback; }),
    start: vi.fn().mockResolvedValue(undefined),
    stop: vi.fn().mockResolvedValue(undefined),
    invoke: vi.fn().mockResolvedValue(undefined)
  };
  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        ConsultationRealtimeService,
        { provide: AuthService, useValue: { getToken: () => 'token' } },
        { provide: CONSULTATION_HUB_FACTORY, useValue: () => connection }
      ]
    });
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
});
