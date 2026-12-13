import { afterEach, describe, expect, it, vi } from 'vitest';
import { ThemeService } from './theme.service';

describe('ThemeService', () => {
  afterEach(() => {
    localStorage.removeItem('teletip.theme');
    document.documentElement.removeAttribute('data-theme');
    vi.restoreAllMocks();
  });

  it('switches themes and restores the saved selection', () => {
    localStorage.removeItem('teletip.theme');
    const theme = new ThemeService(document);
    expect(theme.theme()).toBe('light');
    theme.toggle();
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(localStorage.getItem('teletip.theme')).toBe('dark');
    expect(new ThemeService(document).theme()).toBe('dark');
    theme.toggle();
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });

  it('keeps the active theme and reports when persistence is blocked', () => {
    const theme = new ThemeService(document);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('Blocked', 'SecurityError'); });
    theme.toggle();
    expect(theme.theme()).toBe('dark');
    expect(theme.persistenceUnavailable()).toBe(true);
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });
});
