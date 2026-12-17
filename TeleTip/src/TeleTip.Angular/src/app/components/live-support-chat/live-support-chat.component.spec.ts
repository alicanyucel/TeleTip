import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../services/auth.service';
import { LanguageService } from '../../services/language.service';
import { LiveSupportChatComponent } from './live-support-chat.component';

describe('LiveSupportChatComponent', () => {
  afterEach(() => vi.useRealTimers());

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
});
