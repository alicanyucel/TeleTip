import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../services/auth.service';
import { LanguageService } from '../../services/language.service';
import { LiveSupportChatComponent } from './live-support-chat.component';

describe('LiveSupportChatComponent', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('offers the personality assessment through the quick reply and navigates to it', () => {
    vi.useFakeTimers();
    const router = { navigateByUrl: vi.fn().mockResolvedValue(true) };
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
    class Recognition {
      static latest: Recognition;
      static available = vi.fn().mockResolvedValue('available');
      lang = '';
      processLocally = false;
      continuous = false;
      interimResults = false;
      onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null = null;
      onerror: ((event: { error: string }) => void) | null = null;
      onend: (() => void) | null = null;
      start = vi.fn();
      abort = vi.fn();
      constructor() { Recognition.latest = this; }
    }
    class Utterance {
      lang = '';
      voice: unknown;
      onerror: (() => void) | null = null;
      constructor(public text: string) {}
    }
    const speech = { getVoices: () => [{ lang: 'tr-TR', localService: true }], cancel: vi.fn(), speak: vi.fn() };
    vi.stubGlobal('SpeechRecognition', Recognition);
    vi.stubGlobal('SpeechSynthesisUtterance', Utterance);
    vi.stubGlobal('speechSynthesis', speech);
    const router = { navigateByUrl: vi.fn().mockResolvedValue(true) };
    TestBed.configureTestingModule({
      imports: [LiveSupportChatComponent],
      providers: [
        { provide: AuthService, useValue: { session: (): null => null } },
        { provide: Router, useValue: router },
        { provide: LanguageService, useValue: { language: () => 'tr', translate: (value: string) => value } }
      ]
    });
    const fixture = TestBed.createComponent(LiveSupportChatComponent);
    await fixture.componentInstance.toggleListening();
    expect(Recognition.available).toHaveBeenCalledWith({ langs: ['tr-TR'], processLocally: true });
    expect(Recognition.latest.processLocally).toBe(true);
    Recognition.latest.onresult!({ results: [[{ transcript: 'kişilik testini aç' }]] });
    expect(router.navigateByUrl).toHaveBeenCalledWith('/personality-assessment');
    expect(speech.speak).toHaveBeenCalledWith(expect.objectContaining({ text: 'Kişilik eğilimleri testi açılıyor.' }));

    router.navigateByUrl.mockClear();
    Recognition.latest.onresult!({ results: [[{ transcript: 'hasta görev aç' }]] });
    expect(router.navigateByUrl).not.toHaveBeenCalled();
    expect(fixture.componentInstance.entries.at(-1)?.text).toContain('Birden fazla sayfa');
    expect(speech.speak).toHaveBeenLastCalledWith(expect.objectContaining({ text: expect.stringContaining('Birden fazla sayfa') }));
    fixture.destroy();
  });

  it('does not start recognition when on-device processing is unavailable', async () => {
    const recognition = vi.fn();
    vi.stubGlobal('SpeechRecognition', recognition);
    TestBed.configureTestingModule({
      imports: [LiveSupportChatComponent],
      providers: [
        { provide: AuthService, useValue: { session: (): null => null } },
        { provide: Router, useValue: { navigateByUrl: vi.fn() } },
        { provide: LanguageService, useValue: { language: () => 'tr', translate: (value: string) => value } }
      ]
    });
    const fixture = TestBed.createComponent(LiveSupportChatComponent);
    await fixture.componentInstance.toggleListening();
    expect(recognition).not.toHaveBeenCalled();
    expect(fixture.componentInstance.voiceStatus).toContain('cihaz üzerinde');
  });
});
