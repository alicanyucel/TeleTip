import { TestBed } from '@angular/core/testing';
import { provideRouter, RouterModule } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from './app';
import { FooterComponent } from './components/footer/footer.component';
import { CalendarOverlayComponent } from './components/calendar-overlay/calendar-overlay.component';
import { AuthService } from './services/auth.service';
import { LanguageService } from './services/language.service';

describe('App global preferences', () => {
  const originalTitle = document.title;

  afterEach(() => {
    localStorage.removeItem('teletip.theme');
    localStorage.removeItem('teletip.language');
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.removeAttribute('lang');
    document.title = originalTitle;
  });

  it('is available while logged out and updates its accessible state', () => {
    localStorage.removeItem('teletip.theme');
    localStorage.removeItem('teletip.language');
    TestBed.configureTestingModule({
      declarations: [App],
      imports: [FooterComponent, CalendarOverlayComponent, RouterModule],
      providers: [provideRouter([]), { provide: AuthService, useValue: { session: (): null => null, isDemo: () => false } }]
    });
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('[aria-label="Koyu tema"]');
    expect(button.getAttribute('aria-pressed')).toBe('false');
    button.click();
    fixture.detectChanges();
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });

  it('switches the application language and persists the selection', async () => {
    localStorage.removeItem('teletip.language');
    TestBed.configureTestingModule({
      declarations: [App],
      imports: [FooterComponent, CalendarOverlayComponent, RouterModule],
      providers: [provideRouter([]), { provide: AuthService, useValue: { session: (): null => null, isDemo: () => false } }]
    });
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const englishButton: HTMLButtonElement = fixture.nativeElement.querySelector('[data-language="en"]');
    englishButton.click();
    await TestBed.inject(LanguageService).setLanguage('en');
    fixture.detectChanges();
    expect(document.documentElement.getAttribute('lang')).toBe('en');
    expect(localStorage.getItem('teletip.language')).toBe('en');
    expect(fixture.nativeElement.querySelector('nav a[routerLink="/dashboard"]').textContent).toContain('Overview');
    fixture.destroy();
  });
});
