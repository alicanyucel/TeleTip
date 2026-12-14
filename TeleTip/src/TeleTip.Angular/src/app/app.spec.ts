import { TestBed } from '@angular/core/testing';
import { provideRouter, RouterModule } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from './app';
import { FooterComponent } from './components/footer/footer.component';
import { CalendarOverlayComponent } from './components/calendar-overlay/calendar-overlay.component';
import { AuthService } from './services/auth.service';

describe('App theme control', () => {
  afterEach(() => {
    localStorage.removeItem('teletip.theme');
    document.documentElement.removeAttribute('data-theme');
  });

  it('is available while logged out and updates its accessible state', () => {
    localStorage.removeItem('teletip.theme');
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
});
