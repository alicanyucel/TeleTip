import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LanguageService } from './language.service';

describe('LanguageService', () => {
  const originalTitle = document.title;

  beforeEach(() => {
    localStorage.removeItem('teletip.language');
    document.documentElement.removeAttribute('lang');
    TestBed.configureTestingModule({
      providers: [
        LanguageService,
        { provide: DOCUMENT, useValue: document }
      ]
    });
  });

  afterEach(() => {
    localStorage.removeItem('teletip.language');
    document.documentElement.removeAttribute('lang');
    document.title = originalTitle;
  });

  it('defaults to Turkish and updates the document language', () => {
    const language = TestBed.inject(LanguageService);
    expect(language.language()).toBe('tr');
    expect(document.documentElement.lang).toBe('tr');
    expect(language.translate('Genel bakış')).toBe('Genel bakış');
  });

  it('persists English and translates known phrases', async () => {
    const language = TestBed.inject(LanguageService);
    await language.setLanguage('en');
    expect(language.language()).toBe('en');
    expect(document.documentElement.lang).toBe('en');
    expect(localStorage.getItem('teletip.language')).toBe('en');
    expect(language.translate('Genel bakış')).toBe('Overview');
    expect(language.translate('An unknown phrase')).toBe('An unknown phrase');
  });
});
