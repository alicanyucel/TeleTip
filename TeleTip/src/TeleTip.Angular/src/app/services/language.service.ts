import { DOCUMENT } from '@angular/common';
import { Inject, Injectable, signal } from '@angular/core';
import { authEnglish } from '../i18n/en/auth';
import { clinicalEnglish } from '../i18n/en/clinical';
import { commonEnglish } from '../i18n/en/common';
import { emergencyEnglish } from '../i18n/en/emergency';
import { healthEnglish } from '../i18n/en/health';

export type AppLanguage = 'tr' | 'en';

const englishTranslations: Record<string, string> = {
  ...commonEnglish,
  ...authEnglish,
  ...clinicalEnglish,
  ...emergencyEnglish,
  ...healthEnglish
};

@Injectable({ providedIn: 'root' })
export class LanguageService {
  private readonly storageKey = 'teletip.language';
  private readonly selected = signal<AppLanguage>('tr');
  readonly language = this.selected.asReadonly();
  readonly persistenceUnavailable = signal(false);

  constructor(@Inject(DOCUMENT) private readonly document: Document) {
    try {
      const storage = this.document.defaultView?.localStorage;
      const stored = storage?.getItem(this.storageKey);
      if (!storage) this.persistenceUnavailable.set(true);
      if (stored === 'en') this.selected.set('en');
    } catch (error) {
      if (!(error instanceof DOMException)) throw error;
      this.persistenceUnavailable.set(true);
    }
    this.applyLanguage(this.language());
  }

  setLanguage(language: AppLanguage): void {
    if (language !== 'tr' && language !== 'en') {
      throw new Error(`Unsupported language: ${language}`);
    }
    this.selected.set(language);
    this.applyLanguage(language);
    try {
      const storage = this.document.defaultView?.localStorage;
      if (storage) {
        storage.setItem(this.storageKey, language);
        this.persistenceUnavailable.set(false);
      } else {
        this.persistenceUnavailable.set(true);
      }
    } catch (error) {
      if (!(error instanceof DOMException)) throw error;
      this.persistenceUnavailable.set(true);
    }
  }

  translate(value: string): string {
    if (this.language() !== 'en') return value;
    const requestFailure = /^İstek başarısız oldu \((\d+)\)\.$/.exec(value);
    if (requestFailure) return `Request failed (${requestFailure[1]}).`;
    return englishTranslations[value] ?? value;
  }

  private applyLanguage(language: AppLanguage): void {
    this.document.documentElement.setAttribute('lang', language);
    this.document.title = this.translate('Teletıp - Ali Can Yücel');
  }
}
