import { DOCUMENT } from '@angular/common';
import { Inject, Injectable, signal } from '@angular/core';

export type AppLanguage = 'tr' | 'en';

@Injectable({ providedIn: 'root' })
export class LanguageService {
  private readonly storageKey = 'teletip.language';
  private readonly selected = signal<AppLanguage>('tr');
  private englishTranslations: Record<string, string> | null = null;
  private languageChangeVersion = 0;
  readonly language = this.selected.asReadonly();
  readonly persistenceUnavailable = signal(false);
  readonly translationLoadError = signal(false);

  constructor(@Inject(DOCUMENT) private readonly document: Document) {
    let storedLanguage: string | null = null;
    try {
      const storage = this.document.defaultView?.localStorage;
      storedLanguage = storage?.getItem(this.storageKey) ?? null;
      if (!storage) this.persistenceUnavailable.set(true);
    } catch (error) {
      if (!(error instanceof DOMException)) throw error;
      this.persistenceUnavailable.set(true);
    }
    this.applyLanguage('tr');
    if (storedLanguage === 'en') void this.setLanguage('en');
  }

  async setLanguage(language: AppLanguage): Promise<void> {
    if (language !== 'tr' && language !== 'en') {
      throw new Error(`Unsupported language: ${language}`);
    }
    const changeVersion = ++this.languageChangeVersion;
    if (language === 'en' && !this.englishTranslations) {
      try {
        const translations = await import('../i18n/en/translations');
        this.englishTranslations = translations.englishTranslations;
      } catch {
        if (changeVersion === this.languageChangeVersion) this.translationLoadError.set(true);
        return;
      }
    }
    if (changeVersion !== this.languageChangeVersion) return;
    this.selected.set(language);
    this.applyLanguage(language);
    this.translationLoadError.set(false);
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
    return this.englishTranslations?.[value] ?? value;
  }

  private applyLanguage(language: AppLanguage): void {
    this.document.documentElement.setAttribute('lang', language);
    this.document.title = this.translate('Teletıp - Ali Can Yücel');
  }
}
