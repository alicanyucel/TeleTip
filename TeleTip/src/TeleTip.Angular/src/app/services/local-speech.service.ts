import { Injectable } from '@angular/core';
import type { KaldiRecognizer, Model } from 'vosk-browser';

@Injectable({ providedIn: 'root' })
export class LocalSpeechService {
  private generation = 0;
  private model: Model | null = null;
  private recognizer: KaldiRecognizer | null = null;
  private stream: MediaStream | null = null;
  private context: AudioContext | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private processor: ScriptProcessorNode | null = null;
  private silence: GainNode | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private cancelLoading: (() => void) | null = null;
  private finishRecording: (() => void) | null = null;

  async start(
    language: 'tr' | 'en',
    onText: (text: string) => void,
    onError: (message: string) => void,
    onPartial: (text: string) => void,
    onFinishing: () => void,
    onLevel: (level: number) => void,
    autoFinish = false
  ): Promise<boolean> {
    this.cancel();
    const generation = this.generation;
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('microphone-unavailable');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
      if (generation !== this.generation) {
        stream.getTracks().forEach(track => track.stop());
        return false;
      }
      this.stream = stream;
      const imported = await import('vosk-browser') as {
        Model?: typeof import('vosk-browser').Model;
        default?: { Model?: typeof import('vosk-browser').Model };
      };
      const Model = imported.Model ?? imported.default?.Model;
      if (typeof Model !== 'function') throw new Error('model-module');
      if (generation !== this.generation) return false;
      const url = new URL(`assets/speech/${language}.tar.gz?v=2`, document.baseURI).toString();
      const model = new Model(url, -1);
      this.model = model;
      await new Promise<void>((resolve, reject) => {
        const cleanup = (): void => {
          clearTimeout(timeout);
          this.cancelLoading = null;
        };
        const timeout = setTimeout(() => {
          cleanup();
          reject(new Error('model-timeout'));
        }, 120000);
        this.cancelLoading = () => {
          cleanup();
          reject(new Error('model-cancelled'));
        };
        model.on('load', event => {
          if (event.event !== 'load') return;
          cleanup();
          if (event.result) resolve();
          else reject(new Error('model-load'));
        });
        model.on('error', event => {
          if (event.event !== 'error') return;
          cleanup();
          reject(new Error(event.error));
        });
      });
      if (generation !== this.generation) return false;
      const context = new AudioContext();
      this.context = context;
      await context.resume();
      if (generation !== this.generation) return false;
      const recognizer = new model.KaldiRecognizer(context.sampleRate);
      this.recognizer = recognizer;
      const segments: string[] = [];
      let pendingFrames = 0;
      let finishing = false;
      let partial = '';
      let heardAudio = false;
      let lastSpeechAt = 0;
      let lastLevelAt = 0;
      const updatePartial = (): void => onPartial([...segments, partial].filter(Boolean).join(' '));
      recognizer.on('result', message => {
        if (generation !== this.generation || message.event !== 'result') return;
        const text = message.result.text.trim();
        if (finishing && pendingFrames === 0) {
          if (text) segments.push(text);
          const transcript = segments.join(' ').trim();
          this.cancel();
          if (transcript) onText(transcript);
          else onError(heardAudio
            ? 'Ses duyuldu ama anlaşılamadı. Seçili dili kontrol edip tekrar deneyin.'
            : 'Mikrofondan yeterli ses alınamadı. Seçili mikrofonu kontrol edin.');
          return;
        }
        pendingFrames = Math.max(0, pendingFrames - 1);
        if (text) segments.push(text);
        partial = '';
        updatePartial();
      });
      recognizer.on('partialresult', message => {
        if (generation !== this.generation || message.event !== 'partialresult') return;
        pendingFrames = Math.max(0, pendingFrames - 1);
        partial = message.result.partial.trim();
        updatePartial();
      });
      recognizer.on('error', message => {
        if (generation !== this.generation || message.event !== 'error') return;
        this.cancel();
        onError('Sesli komut alınamadı. Mikrofonunuzu kontrol edip tekrar deneyin.');
      });
      this.source = context.createMediaStreamSource(stream);
      this.processor = context.createScriptProcessor(4096, 1, 1);
      this.silence = context.createGain();
      this.silence.gain.value = 0;
      this.processor.onaudioprocess = event => {
        if (finishing) return;
        try {
          const samples = event.inputBuffer.getChannelData(0);
          let sum = 0;
          for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
          const rms = Math.sqrt(sum / samples.length);
          if (rms >= 0.002) heardAudio = true;
          const now = performance.now();
          if (rms >= 0.01) lastSpeechAt = now;
          if (autoFinish && lastSpeechAt && now - lastSpeechAt >= 1800 && (segments.length > 0 || partial)) {
            this.finishRecording?.();
            return;
          }
          if (now - lastLevelAt >= 150) {
            lastLevelAt = now;
            onLevel(Math.min(100, Math.round(rms * 1000)));
          }
          pendingFrames++;
          recognizer.acceptWaveform(event.inputBuffer);
        } catch {
          this.cancel();
          onError('Sesli komut alınamadı. Mikrofonunuzu kontrol edip tekrar deneyin.');
        }
      };
      this.source.connect(this.processor);
      this.processor.connect(this.silence);
      this.silence.connect(context.destination);
      this.finishRecording = () => {
        if (finishing) return;
        finishing = true;
        onFinishing();
        if (this.processor) this.processor.onaudioprocess = null;
        this.processor?.disconnect();
        this.stream?.getTracks().forEach(track => track.stop());
        recognizer.retrieveFinalResult();
        if (this.timer) clearTimeout(this.timer);
        this.timer = setTimeout(() => {
          this.cancel();
          onError('Ses işleme zaman aşımına uğradı. Tekrar deneyin.');
        }, 30000);
      };
      this.timer = setTimeout(() => {
        this.cancel();
        onError('Dinleme süresi doldu. Tekrar deneyin.');
      }, 120000);
      return true;
    } catch (error) {
      if (generation !== this.generation) return false;
      this.cancel();
      onError(error instanceof DOMException && (error.name === 'NotAllowedError' || error.name === 'SecurityError')
        ? 'Mikrofon izni engellendi. Tarayıcıda site ayarlarından mikrofona izin verin.'
        : 'Sesli komut başlatılamadı. Mikrofonu ve dil paketini kontrol edin.');
      return false;
    }
  }

  finish(): void {
    this.finishRecording?.();
  }

  cancel(): void {
    this.generation++;
    this.cancelLoading?.();
    this.finishRecording = null;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (this.processor) this.processor.onaudioprocess = null;
    this.processor?.disconnect();
    this.source?.disconnect();
    this.silence?.disconnect();
    this.stream?.getTracks().forEach(track => track.stop());
    this.recognizer?.remove();
    this.model?.terminate();
    if (this.context) void this.context.close();
    this.processor = null;
    this.source = null;
    this.silence = null;
    this.stream = null;
    this.recognizer = null;
    this.model = null;
    this.context = null;
  }
}
