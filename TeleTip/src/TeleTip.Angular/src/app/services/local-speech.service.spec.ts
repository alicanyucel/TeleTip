import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LocalSpeechService } from './local-speech.service';

const state = {
  listeners: {} as Record<string, (message: { event: string; result: { text?: string; partial?: string } }) => void>,
  final: vi.fn(),
  remove: vi.fn(),
  stop: vi.fn()
};

vi.doMock('vosk-browser', () => {
  class Recognizer {
    on(event: string, listener: typeof state.listeners[string]): void { state.listeners[event] = listener; }
    acceptWaveform(): void {}
    retrieveFinalResult(): void { state.final(); }
    remove(): void { state.remove(); }
  }
  class Model {
    KaldiRecognizer = Recognizer;
    on(event: string, listener: (event: { event: string; result: boolean }) => void): void {
      if (event === 'load') queueMicrotask(() => listener({ event: 'load', result: true }));
    }
    terminate(): void {}
  }
  return { Model };
});

class AudioContextMock {
  static latest: AudioContextMock;
  sampleRate = 48000;
  processor: { onaudioprocess: ((event: { inputBuffer: Pick<AudioBuffer, 'getChannelData'> }) => void) | null; connect: () => void; disconnect: () => void } = {
    onaudioprocess: null,
    connect: () => {},
    disconnect: () => {}
  };
  destination = {};
  constructor() { AudioContextMock.latest = this; }
  resume(): Promise<void> { return Promise.resolve(); }
  close(): Promise<void> { return Promise.resolve(); }
  createMediaStreamSource(): { connect: () => void; disconnect: () => void } { return { connect: () => {}, disconnect: () => {} }; }
  createScriptProcessor(): typeof this.processor { return this.processor; }
  createGain(): { gain: { value: number }; connect: () => void; disconnect: () => void } {
    return { gain: { value: 1 }, connect: () => {}, disconnect: () => {} };
  }
}

describe('LocalSpeechService', () => {
  beforeEach(() => {
    state.listeners = {};
    state.final.mockClear();
    state.remove.mockClear();
    state.stop.mockClear();
    vi.stubGlobal('AudioContext', AudioContextMock);
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [{ stop: state.stop }] }) } });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('waits for Stop and all queued audio before submitting the full transcript', async () => {
    const service = new LocalSpeechService();
    const onText = vi.fn();
    const onError = vi.fn();
    const onPartial = vi.fn();
    const onFinishing = vi.fn();
    expect(await service.start('en', onText, onError, onPartial, onFinishing, vi.fn())).toBe(true);

    const frame = { inputBuffer: { getChannelData: () => new Float32Array([0.1, -0.1]) } };
    AudioContextMock.latest.processor.onaudioprocess!(frame);
    state.listeners['result']({ event: 'result', result: { text: 'hello' } });
    expect(onText).not.toHaveBeenCalled();
    AudioContextMock.latest.processor.onaudioprocess!(frame);
    service.finish();
    expect(state.stop).toHaveBeenCalled();
    expect(onFinishing).toHaveBeenCalledOnce();
    expect(state.final).toHaveBeenCalledOnce();
    state.listeners['partialresult']({ event: 'partialresult', result: { partial: 'there' } });
    expect(onPartial).toHaveBeenLastCalledWith('hello there');
    expect(onText).not.toHaveBeenCalled();
    state.listeners['result']({ event: 'result', result: { text: 'there' } });
    expect(onText).toHaveBeenCalledExactlyOnceWith('hello there');
    expect(onError).not.toHaveBeenCalled();
  });

  it('reports an empty final result instead of sending an empty message', async () => {
    const service = new LocalSpeechService();
    const onText = vi.fn();
    const onError = vi.fn();
    await service.start('tr', onText, onError, vi.fn(), vi.fn(), vi.fn());
    service.finish();
    state.listeners['result']({ event: 'result', result: { text: '' } });
    expect(onText).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith('Mikrofondan yeterli ses alınamadı. Seçili mikrofonu kontrol edin.');
  });

  it('distinguishes audible but unrecognized speech from a silent microphone', async () => {
    const service = new LocalSpeechService();
    const onError = vi.fn();
    await service.start('tr', vi.fn(), onError, vi.fn(), vi.fn(), vi.fn());
    AudioContextMock.latest.processor.onaudioprocess!({
      inputBuffer: { getChannelData: () => new Float32Array([0.1, -0.1]) }
    });
    state.listeners['partialresult']({ event: 'partialresult', result: { partial: '' } });
    service.finish();
    state.listeners['result']({ event: 'result', result: { text: '' } });
    expect(onError).toHaveBeenCalledWith('Ses duyuldu ama anlaşılamadı. Seçili dili kontrol edip tekrar deneyin.');
  });

  it('finishes after recognized speech and a pause only in continuous mode', async () => {
    const now = vi.spyOn(performance, 'now');
    now.mockReturnValue(100);
    const service = new LocalSpeechService();
    await service.start('tr', vi.fn(), vi.fn(), vi.fn(), vi.fn(), vi.fn(), true);
    AudioContextMock.latest.processor.onaudioprocess!({
      inputBuffer: { getChannelData: () => new Float32Array([0.1, -0.1]) }
    });
    state.listeners['partialresult']({ event: 'partialresult', result: { partial: 'merhaba' } });
    now.mockReturnValue(2000);
    AudioContextMock.latest.processor.onaudioprocess!({
      inputBuffer: { getChannelData: () => new Float32Array([0, 0]) }
    });
    expect(state.final).toHaveBeenCalledOnce();
    service.cancel();
    now.mockRestore();
  });
});
