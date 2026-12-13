import { DOCUMENT } from '@angular/common';
import { Inject, Injectable, signal } from '@angular/core';

type Theme = 'light' | 'dark';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly storageKey = 'teletip.theme';
  private readonly selected = signal<Theme>('light');
  readonly theme = this.selected.asReadonly();
  readonly persistenceUnavailable = signal(false);

  constructor(@Inject(DOCUMENT) private readonly document: Document) {
    let stored: string | null = null;
    try {
      const storage = this.document.defaultView?.localStorage;
      if (storage) stored = storage.getItem(this.storageKey);
      else this.persistenceUnavailable.set(true);
    } catch (error) {
      if (!(error instanceof DOMException)) throw error;
      this.persistenceUnavailable.set(true);
    }
    this.apply(stored === 'dark' ? 'dark' : 'light');
  }

  toggle(): void {
    const theme = this.theme() === 'dark' ? 'light' : 'dark';
    this.apply(theme);
    try {
      const storage = this.document.defaultView?.localStorage;
      if (storage) {
        storage.setItem(this.storageKey, theme);
        this.persistenceUnavailable.set(false);
      } else {
        this.persistenceUnavailable.set(true);
      }
    } catch (error) {
      if (!(error instanceof DOMException)) throw error;
      this.persistenceUnavailable.set(true);
    }
  }

  private apply(theme: Theme): void {
    this.selected.set(theme);
    this.document.documentElement.setAttribute('data-theme', theme);
  }
}
