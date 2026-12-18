import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../services/auth.service';
import { LanguageService } from '../../services/language.service';
import { LocalSpeechService } from '../../services/local-speech.service';
import { environment } from '../../environments/environment';
import { LiveSupportChatComponent } from './live-support-chat.component';

describe('LiveSupportChatComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('offers the personality assessment through the quick reply and navigates to it', () => {
    vi.useFakeTimers();
    const router = { url: '/dashboard', navigateByUrl: vi.fn().mockResolvedValue(true) };
    TestBed.configureTestingModule({
      imports: [LiveSupportChatComponent],
      providers: [
        { provide: AuthService, useValue: { session: (): null => null } },
        { provide: Router, useValue: router },
        { provide: LanguageService, useValue: { translate: (value: string) => value } }
      ]
    });

    const fixture = TestBed.createComponent(LiveSupportChatComponent);
    fixture.detectChanges();
    const quickReply = Array.from(fixture.nativeElement.querySelectorAll('.quick-chip') as NodeListOf<HTMLButtonElement>)
      .find(button => button.textContent?.includes('Kişilik testini'));
    expect(quickReply).toBeDefined();
    quickReply!.click();
    vi.advanceTimersByTime(180);
    fixture.detectChanges();

    const link = Array.from(fixture.nativeElement.querySelectorAll('.msg.bot .nav-chip') as NodeListOf<HTMLButtonElement>)
      .find(button => button.textContent?.includes('Kişilik eğilimleri testi'));
    expect(link).toBeDefined();
    link!.click();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/personality-assessment');
  });

  it.each(['neo pr testi', 'kişilik envanteri', 'personality assessment'])('finds the assessment for "%s"', query => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      imports: [LiveSupportChatComponent],
      providers: [
        { provide: AuthService, useValue: { session: (): null => null } },
        { provide: Router, useValue: { navigateByUrl: vi.fn() } },
        { provide: LanguageService, useValue: { translate: (value: string) => value } }
      ]
    });
    const fixture = TestBed.createComponent(LiveSupportChatComponent);
    fixture.componentInstance.send(query);
    vi.advanceTimersByTime(180);

    const reply = fixture.componentInstance.entries.at(-1);
    expect(reply?.links?.map(link => link.route)).toContain('/personality-assessment');
  });

  it('opens a spoken command and reads the response using a local voice', async () => {
    let onText: (text: string) => void = () => {};
    const localSpeech = {
      start: vi.fn(async (_language: string, callback: (text: string) => void) => { onText = callback; return true; }),
      cancel: vi.fn(),
      finish: vi.fn()
    };
    class Utterance {
      lang = '';
      voice: unknown;
      onerror: (() => void) | null = null;
      constructor(public text: string) {}
    }
    const speech = { getVoices: () => [{ lang: 'tr-TR', localService: true }], cancel: vi.fn(), speak: vi.fn() };
    vi.stubGlobal('SpeechSynthesisUtterance', Utterance);
    vi.stubGlobal('speechSynthesis', speech);
    const router = {
      url: '/dashboard',
      navigateByUrl: vi.fn(async (url: string) => { router.url = url; return true; })
    };
    TestBed.configureTestingModule({
      imports: [LiveSupportChatComponent],
      providers: [
        { provide: AuthService, useValue: { session: (): null => null } },
        { provide: Router, useValue: router },
        { provide: LocalSpeechService, useValue: localSpeech },
        { provide: LanguageService, useValue: { language: () => 'tr', translate: (value: string) => value } }
      ]
    });
    const fixture = TestBed.createComponent(LiveSupportChatComponent);
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    await fixture.componentInstance.toggleListening();
    expect(localSpeech.start).toHaveBeenCalledWith('tr', expect.any(Function), expect.any(Function), expect.any(Function), expect.any(Function), expect.any(Function));
    onText('kişilik testini aç');
    await Promise.resolve();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/personality-assessment');
    expect(speech.speak).toHaveBeenCalledWith(expect.objectContaining({ text: 'Kişilik eğilimleri testi açılıyor.' }));
    expect(closed).toHaveBeenCalledOnce();

    router.navigateByUrl.mockClear();
    await fixture.componentInstance.toggleListening();
    onText('doktorlar servis maç');
    await Promise.resolve();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/doctors');

    router.navigateByUrl.mockClear();
    await fixture.componentInstance.toggleListening();
    onText('doktorlar hakkında bilgi verir misin');
    expect(router.navigateByUrl).not.toHaveBeenCalled();

    await fixture.componentInstance.toggleListening();
    onText('hasta görev aç');
    expect(router.navigateByUrl).not.toHaveBeenCalled();
    expect(fixture.componentInstance.entries.at(-1)?.text).toContain('Birden fazla sayfa');
    expect(speech.speak).toHaveBeenLastCalledWith(expect.objectContaining({ text: expect.stringContaining('Birden fazla sayfa') }));
    fixture.destroy();
  });

  it('shows recognition errors and releases the microphone on close', async () => {
    const localSpeech = {
      start: vi.fn(async (_language: string, _onText: (text: string) => void, onError: (message: string) => void) => {
        onError('Mikrofon iznini kontrol edin.');
        return false;
      }),
      cancel: vi.fn()
    };
    TestBed.configureTestingModule({
      imports: [LiveSupportChatComponent],
      providers: [
        { provide: AuthService, useValue: { session: (): null => null } },
        { provide: Router, useValue: { navigateByUrl: vi.fn() } },
        { provide: LocalSpeechService, useValue: localSpeech },
        { provide: LanguageService, useValue: { language: () => 'tr', translate: (value: string) => value } }
      ]
    });
    const fixture = TestBed.createComponent(LiveSupportChatComponent);
    await fixture.componentInstance.toggleListening();
    expect(fixture.componentInstance.voiceStatus).toContain('Mikrofon');
    fixture.componentInstance.voiceTranscript = 'önceki konuşma';
    fixture.componentInstance.voiceLevel = 50;
    fixture.componentInstance.stopVoice();
    expect(localSpeech.cancel).toHaveBeenCalled();
    expect(fixture.componentInstance.voiceStatus).toBe('');
    expect(fixture.componentInstance.voiceTranscript).toBe('');
    expect(fixture.componentInstance.voiceLevel).toBe(0);
  });

  it('uses the English model for a spoken page command', async () => {
    let onText: (text: string) => void = () => {};
    const localSpeech = {
      start: vi.fn(async (_language: string, callback: (text: string) => void) => { onText = callback; return true; }),
      cancel: vi.fn()
    };
    const router = { url: '/dashboard', navigateByUrl: vi.fn().mockResolvedValue(true) };
    TestBed.configureTestingModule({
      imports: [LiveSupportChatComponent],
      providers: [
        { provide: AuthService, useValue: { session: (): null => null } },
        { provide: Router, useValue: router },
        { provide: LocalSpeechService, useValue: localSpeech },
        { provide: LanguageService, useValue: { language: () => 'en', translate: (value: string) => value } }
      ]
    });
    const fixture = TestBed.createComponent(LiveSupportChatComponent);
    await fixture.componentInstance.toggleListening();
    expect(localSpeech.start).toHaveBeenCalledWith('en', expect.any(Function), expect.any(Function), expect.any(Function), expect.any(Function), expect.any(Function));
    onText('open personality test');
    expect(router.navigateByUrl).toHaveBeenCalledWith('/personality-assessment');
    fixture.destroy();
  });

  it('keeps chat open and reports an error when navigation redirects elsewhere', async () => {
    let onText: (text: string) => void = () => {};
    const localSpeech = {
      start: vi.fn(async (_language: string, callback: (text: string) => void) => { onText = callback; return true; }),
      cancel: vi.fn()
    };
    const router = {
      url: '/dashboard',
      navigateByUrl: vi.fn(async () => { router.url = '/login'; return true; })
    };
    TestBed.configureTestingModule({
      imports: [LiveSupportChatComponent],
      providers: [
        { provide: AuthService, useValue: { session: (): null => null } },
        { provide: Router, useValue: router },
        { provide: LocalSpeechService, useValue: localSpeech },
        { provide: LanguageService, useValue: { language: () => 'tr', translate: (value: string) => value } }
      ]
    });
    const fixture = TestBed.createComponent(LiveSupportChatComponent);
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    await fixture.componentInstance.toggleListening();
    fixture.componentInstance.spokenReplies = false;
    onText('kişilik testini aç');
    await Promise.resolve();
    expect(closed).not.toHaveBeenCalled();
    expect(fixture.componentInstance.voiceStatus).toContain('Sayfa açılamadı');
    fixture.destroy();
  });

  it.each([
    { currentUrl: '/personality-assessment', shouldClose: true },
    { currentUrl: '/dashboard', shouldClose: false }
  ])('handles a skipped navigation from $currentUrl', async ({ currentUrl, shouldClose }) => {
    let onText: (text: string) => void = () => {};
    const localSpeech = {
      start: vi.fn(async (_language: string, callback: (text: string) => void) => { onText = callback; return true; }),
      cancel: vi.fn()
    };
    TestBed.configureTestingModule({
      imports: [LiveSupportChatComponent],
      providers: [
        { provide: AuthService, useValue: { session: (): null => null } },
        { provide: Router, useValue: { url: currentUrl, navigateByUrl: vi.fn().mockResolvedValue(false) } },
        { provide: LocalSpeechService, useValue: localSpeech },
        { provide: LanguageService, useValue: { language: () => 'tr', translate: (value: string) => value } }
      ]
    });
    const fixture = TestBed.createComponent(LiveSupportChatComponent);
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    await fixture.componentInstance.toggleListening();
    fixture.componentInstance.spokenReplies = false;
    onText('kişilik testini aç');
    await Promise.resolve();
    expect(closed).toHaveBeenCalledTimes(shouldClose ? 1 : 0);
    expect(fixture.componentInstance.voiceStatus).toBe(shouldClose ? '' : 'Sayfa açılamadı. Yetkinizi ve bağlantınızı kontrol edin.');
    fixture.destroy();
  });

  it('waits for a local voice when voices load after speech is enabled', () => {
    let onVoices = (): void => {};
    let voices: { lang: string; localService: boolean }[] = [];
    class Utterance {
      lang = '';
      voice: unknown;
      onerror: (() => void) | null = null;
      constructor(public text: string) {}
    }
    const speech = {
      getVoices: () => voices,
      addEventListener: vi.fn((_event: string, callback: () => void) => { onVoices = callback; }),
      removeEventListener: vi.fn(),
      cancel: vi.fn(),
      speak: vi.fn()
    };
    vi.stubGlobal('SpeechSynthesisUtterance', Utterance);
    vi.stubGlobal('speechSynthesis', speech);
    TestBed.configureTestingModule({
      imports: [LiveSupportChatComponent],
      providers: [
        { provide: AuthService, useValue: { session: (): null => null } },
        { provide: Router, useValue: { navigateByUrl: vi.fn() } },
        { provide: LanguageService, useValue: { language: () => 'en', translate: (value: string) => value } }
      ]
    });

    it('keeps continuous mode active while waiting for voices to load', async () => {
      let onVoices = (): void => {};
      let onText: (text: string) => void = () => {};
      let voices: { lang: string; localService: boolean }[] = [];
      class Utterance {
        lang = '';
        voice: unknown;
        onend: (() => void) | null = null;
        onerror: (() => void) | null = null;
        constructor(public text: string) {}
      }
      let lastUtterance: Utterance | undefined;
      vi.stubGlobal('SpeechSynthesisUtterance', Utterance);
      vi.stubGlobal('speechSynthesis', {
        getVoices: () => voices,
        addEventListener: vi.fn((_event: string, callback: () => void) => { onVoices = callback; }),
        removeEventListener: vi.fn(),
        cancel: vi.fn(),
        speak: vi.fn((utterance: Utterance) => { lastUtterance = utterance; })
      });
      const localSpeech = {
        start: vi.fn(async (_language: string, callback: (text: string) => void) => { onText = callback; return true; }),
        cancel: vi.fn()
      };
      TestBed.configureTestingModule({
        imports: [LiveSupportChatComponent],
        providers: [
          { provide: AuthService, useValue: { session: () => ({ userId: '1', firstName: 'Test', role: 'Patient' }) } },
          { provide: Router, useValue: { navigateByUrl: vi.fn() } },
          { provide: LocalSpeechService, useValue: localSpeech },
          { provide: LanguageService, useValue: { language: () => 'tr', translate: (value: string) => value } }
        ]
      });
      const fixture = TestBed.createComponent(LiveSupportChatComponent);
      await fixture.componentInstance.toggleContinuous();
      onText('yeni ürün oluştur');
      expect(fixture.componentInstance.continuous).toBe(true);
      voices = [{ lang: 'tr-TR', localService: true }];
      onVoices();
      lastUtterance?.onend?.();
      await Promise.resolve();
      expect(localSpeech.start).toHaveBeenCalledTimes(2);
      fixture.destroy();
    });
    const fixture = TestBed.createComponent(LiveSupportChatComponent);
    fixture.componentInstance.toggleSpokenReplies();
    expect(speech.speak).not.toHaveBeenCalled();
    voices = [{ lang: 'en-US', localService: true }];
    onVoices();
    expect(speech.speak).toHaveBeenCalledOnce();
    fixture.destroy();
  });

  it('sends general conversation to the local chat API with session-only history', () => {
    TestBed.configureTestingModule({
      imports: [LiveSupportChatComponent],
      providers: [
        { provide: AuthService, useValue: { session: (): null => null } },
        { provide: Router, useValue: { navigateByUrl: vi.fn() } },
        { provide: LanguageService, useValue: { language: () => 'en', translate: (value: string) => value } }
      ]
    });
    const component = TestBed.createComponent(LiveSupportChatComponent).componentInstance;
    const http = TestBed.inject(HttpTestingController);
    component.send('Hello how are you?');
    const first = http.expectOne(`${environment.apiUrl}/support-chat/reply`);
    expect(first.request.body).toEqual({ language: 'en', messages: [{ role: 'user', content: 'Hello how are you?' }] });
    first.flush({ text: 'I am well!' });
    component.send('Tell me a joke');
    const second = http.expectOne(`${environment.apiUrl}/support-chat/reply`);
    expect(second.request.body.messages).toEqual([
      { role: 'user', content: 'Hello how are you?' },
      { role: 'assistant', content: 'I am well!' },
      { role: 'user', content: 'Tell me a joke' }
    ]);
    second.flush({ text: 'Sure!' });
    component.resetChat();
    component.send('Hello again');
    const third = http.expectOne(`${environment.apiUrl}/support-chat/reply`);
    expect(third.request.body.messages).toHaveLength(1);
    third.flush({ text: 'Welcome back!' });
    http.verify();
  });

  it('creates a product only after an explicit confirmation of the spoken details', () => {
    TestBed.configureTestingModule({
      imports: [LiveSupportChatComponent],
      providers: [
        { provide: AuthService, useValue: { session: () => ({ userId: 'user-1', firstName: 'Test', role: 'Patient' }) } },
        { provide: Router, useValue: { navigateByUrl: vi.fn() } },
        { provide: LanguageService, useValue: { language: () => 'tr', translate: (value: string) => value } }
      ]
    });

    const component = TestBed.createComponent(LiveSupportChatComponent).componentInstance;
    const http = TestBed.inject(HttpTestingController);
    component.send('yeni ürün oluştur');
    component.send('Termometre');
    component.send('yüz yirmi virgül beş');
    component.send('üç');
    component.send('geç');
    expect(component.entries.at(-1)?.text).toContain('Termometre');
    expect(component.entries.at(-1)?.text).toContain('120.5');
    http.expectNone(`${environment.apiUrl}/products`);
    component.send('evet');
    http.expectNone(`${environment.apiUrl}/products`);
    component.send('onayla');
    const request = http.expectOne(`${environment.apiUrl}/products`);
    expect(request.request.body).toEqual({ name: 'Termometre', description: '', price: 120.5, stock: 3 });
    request.flush('id');
    expect(component.entries.at(-1)?.text).toBe('Ürün kaydedildi.');
    http.verify();
  });

  it('resumes continuous listening after a spoken reply and stops on command', async () => {
      let onText: (text: string) => void = () => {};
      const localSpeech = {
        start: vi.fn(async (_language: string, callback: (text: string) => void) => { onText = callback; return true; }),
        cancel: vi.fn()
      };
      class Utterance {
        lang = '';
        voice: unknown;
        onend: (() => void) | null = null;
        onerror: (() => void) | null = null;
        constructor(public text: string) {}
      }
      const utterances: Utterance[] = [];
      vi.stubGlobal('SpeechSynthesisUtterance', Utterance);
      vi.stubGlobal('speechSynthesis', {
        getVoices: () => [{ lang: 'tr-TR', localService: true }],
        cancel: vi.fn(),
        speak: vi.fn((utterance: Utterance) => utterances.push(utterance))
      });
      TestBed.configureTestingModule({
        imports: [LiveSupportChatComponent],
        providers: [
          { provide: AuthService, useValue: { session: () => ({ userId: 'user-1', firstName: 'Test', role: 'Patient' }) } },
          { provide: Router, useValue: { navigateByUrl: vi.fn() } },
          { provide: LocalSpeechService, useValue: localSpeech },
          { provide: LanguageService, useValue: { language: () => 'tr', translate: (value: string) => value } }
        ]
      });
      const fixture = TestBed.createComponent(LiveSupportChatComponent);
      await fixture.componentInstance.toggleContinuous();
      expect(localSpeech.start).toHaveBeenCalledWith('tr', expect.any(Function), expect.any(Function), expect.any(Function), expect.any(Function), expect.any(Function), true);
      onText('yeni ürün oluştur');
      expect(utterances.at(-1)?.text).toContain('adını söyleyin');
      utterances.at(-1)?.onend?.();
      await Promise.resolve();
      expect(localSpeech.start).toHaveBeenCalledTimes(2);
      onText('konuşmayı bitir');
      expect(fixture.componentInstance.continuous).toBe(false);
      utterances.at(-1)?.onend?.();
      expect(localSpeech.start).toHaveBeenCalledTimes(2);
      fixture.destroy();
  });

  it('cancels without saving and does not retry an uncertain save automatically', () => {
    TestBed.configureTestingModule({
      imports: [LiveSupportChatComponent],
      providers: [
        { provide: AuthService, useValue: { session: () => ({ userId: 'user-1', firstName: 'Test', role: 'Patient' }) } },
        { provide: Router, useValue: { navigateByUrl: vi.fn() } },
        { provide: LanguageService, useValue: { language: () => 'tr', translate: (value: string) => value } }
      ]
    });
    const component = TestBed.createComponent(LiveSupportChatComponent).componentInstance;
    const http = TestBed.inject(HttpTestingController);
    component.send('yeni ürün ekle');
    component.send('iptal');
    http.expectNone(`${environment.apiUrl}/products`);
    component.send('yeni ürün ekle');
    component.send('Cihaz');
    component.send('0');
    expect(component.entries.at(-1)?.text).toContain('fiyat');
    component.send('15');
    component.send('2');
    component.send('geç');
    component.send('onayla');
    http.expectOne(`${environment.apiUrl}/products`).flush('error', { status: 500, statusText: 'Error' });
    expect(component.entries.at(-1)?.text).toContain('ürün listesini kontrol edin');
    http.verify();
  });
});
