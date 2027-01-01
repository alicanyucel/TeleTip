import { Component, ComponentRef, ViewChild, ViewContainerRef } from '@angular/core';
import Swal from 'sweetalert2';
import { AuthService } from './services/auth.service';
import { ThemeService } from './services/theme.service';
import { LanguageService } from './services/language.service';
import type { LiveSupportChatComponent } from './components/live-support-chat/live-support-chat.component';

@Component({
  selector: 'app-root',
  standalone: false,
  styleUrl: './app.css',
  template: '<header class="topbar">' +
    '<a routerLink="/" class="brand"><i class="fa-solid fa-heart-pulse" aria-hidden="true"></i> {{ language.translate("Teletıp") }}</a>' +
    '<nav [attr.aria-label]="language.translate(\'Ana menü\')">' +
    '<a routerLink="/dashboard">{{ language.translate("Genel bakış") }}</a>' +
    '@if (auth.session(); as user) {' +
    '<span>{{ user.firstName }} {{ user.lastName }}</span>' +
    '<button type="button" class="link-button" (click)="logout()">{{ language.translate("Çıkış") }}</button>' +
    '} @else {' +
    '<a routerLink="/login">{{ language.translate("Giriş") }}</a>' +
    '<a routerLink="/register">{{ language.translate("Kayıt ol") }}</a>' +
    '}' +
    '<div class="language-switch" role="group" [attr.aria-label]="language.translate(\'Dil seçimi\')">' +
    '<button type="button" class="language-option" data-language="tr" [class.active]="language.language() === \'tr\'" [attr.aria-pressed]="language.language() === \'tr\'" [attr.aria-label]="language.translate(\'Türkçe\')" (click)="language.setLanguage(\'tr\')">TR</button>' +
    '<button type="button" class="language-option" data-language="en" [class.active]="language.language() === \'en\'" [attr.aria-pressed]="language.language() === \'en\'" [attr.aria-label]="language.translate(\'İngilizce\')" (click)="language.setLanguage(\'en\')">EN</button>' +
    '</div>' +
    '<button type="button" class="theme-toggle" [attr.aria-label]="language.translate(\'Koyu tema\')" [attr.aria-pressed]="theme.theme() === \'dark\'" (click)="theme.toggle()">' +
    '<i class="fa-solid" [class.fa-moon]="theme.theme() === \'light\'" [class.fa-sun]="theme.theme() === \'dark\'" aria-hidden="true"></i> ' +
    '{{ language.translate("Koyu tema") }} <span aria-hidden="true">{{ language.translate(theme.theme() === "dark" ? "açık" : "kapalı") }}</span></button>' +
    '</nav>' +
    '</header>' +
    '@if (auth.session() && !auth.isDemo()) { <app-gesture-logout /> }' +
    '@if (auth.isDemo()) { <p class="theme-warning" role="status">{{ language.translate("Yerel demo: Gerçek oturum yoktur; veriler ve API işlemleri kullanılamaz.") }}</p> }' +
    '@if (!auth.session()) { <p class="theme-warning" role="status">{{ language.translate("Oturum açılmadı. Yetki gerektiren veriler ve işlemler için giriş yapmanız gerekir.") }}</p> }' +
    '@if (theme.persistenceUnavailable()) { <p class="theme-warning" role="status">{{ language.translate("Tema tercihi bu tarayıcıda kaydedilemiyor; sayfa yenilenince sıfırlanabilir.") }}</p> }' +
    '@if (language.persistenceUnavailable()) { <p class="theme-warning" role="status">{{ language.translate("Dil tercihi bu tarayıcıda kaydedilemiyor; sayfa yenilenince sıfırlanabilir.") }}</p> }' +
    '@if (language.translationLoadError()) { <p class="theme-warning" role="alert">İngilizce dil paketi yüklenemedi. Bağlantınızı kontrol edip EN seçimini yeniden deneyin.</p> }' +
    '<main class="container"><router-outlet /></main>' +
    '<app-footer />' +
    '<app-calendar-overlay />' +
    '<div [hidden]="!chatOpen"><ng-template #chatHost /></div>' +
    '<div class="floating-actions">' +
    '<button type="button" class="accessibility-fab" (click)="toggleAccessibility()" [attr.aria-expanded]="accessibilityOpen" [attr.aria-label]="language.translate(\'Erişilebilirlik Ayarları\')">' +
    '<i class="fa-solid fa-universal-access" aria-hidden="true"></i></button>' +
    '<button type="button" class="support-fab" (click)="toggleChat()" [attr.aria-expanded]="chatOpen" [attr.aria-label]="language.translate(\'Canlı Yardım\')">' +
    '<i class="fa-solid" [class.fa-headset]="!chatOpen" [class.fa-xmark]="chatOpen" aria-hidden="true"></i> ' +
    '<span>{{ language.translate(chatOpen ? "Kapat" : "Canlı Yardım") }}</span></button>' +
    '</div>' +
    '@if (accessibilityOpen) {' +
    '<section class="accessibility-panel" role="dialog" [attr.aria-label]="language.translate(\'Erişilebilirlik Ayarları\')" aria-modal="false">' +
    '<header class="accessibility-header"><h2>{{ language.translate("Erişilebilirlik Ayarları") }}</h2><button type="button" class="accessibility-reset" (click)="resetAccessibility()">{{ language.translate("sıfırla") }}</button><button type="button" class="accessibility-close" (click)="accessibilityOpen=false" [attr.aria-label]="language.translate(\'Kapat\')"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button></header>' +
    '<div class="accessibility-body">' +
    '<article class="profile-option"><div><strong>{{ language.translate("Görme Engelli Profili") }}</strong><p>{{ language.translate("Bu profil, web sitesini bozucu görme, tünel görme, katarakt, glokom ve diğer görme bozukluklarının çoğuna erişilebilir şekilde ayarlar.") }}</p></div><button type="button" role="switch" [attr.aria-checked]="visualImpaired" [class.on]="visualImpaired" (click)="toggleVisualImpaired()" [attr.aria-label]="language.translate(\'Görme Engelli Profili\')"><span></span></button></article>' +
    '<article class="profile-option"><div><strong>{{ language.translate("Bilişsel Engelli Profili") }}</strong><p>{{ language.translate("Okumaya ve odaklanmaya yardımcı olur. Bu profil, dikkat, disleksi, CVA ve diğer bilişsel engelli kullanıcıların web sitesinin temel öğelerini daha kolay odaklamasına yardımcı özellikler sağlar.") }}</p></div><button type="button" role="switch" [attr.aria-checked]="cognitiveAssist" [class.on]="cognitiveAssist" (click)="toggleCognitiveAssist()" [attr.aria-label]="language.translate(\'Bilişsel Engelli Profili\')"><span></span></button></article>' +
    '<div class="accessibility-grid">' +
    '<article class="accessibility-control"><strong>{{ language.translate("Görünüm Boyutu") }}</strong><input type="range" min="0" max="100" step="25" [value]="pageScale - 100" (input)="setPageScale($event)" [attr.aria-label]="language.translate(\'Görünüm boyutu\')"><div class="scale-labels"><span>+0%</span><span>+25%</span><span>+50%</span><span>+75%</span><span>+100%</span></div></article>' +
    '<article class="accessibility-control"><strong>{{ language.translate("Yüksek Kontrast") }}</strong><button type="button" role="switch" [attr.aria-checked]="highContrast" [class.on]="highContrast" (click)="toggleHighContrast()" [attr.aria-label]="language.translate(\'Yüksek Kontrast\')"><span></span></button></article>' +
    '<article class="accessibility-control"><strong>{{ language.translate("Monochrome") }}</strong><button type="button" role="switch" [attr.aria-checked]="monochrome" [class.on]="monochrome" (click)="toggleMonochrome()" [attr.aria-label]="language.translate(\'Monochrome\')"><span></span></button></article>' +
    '<article class="accessibility-control"><strong>{{ language.translate("Metin Büyütücü") }}</strong><button type="button" role="switch" [attr.aria-checked]="textMagnifier" [class.on]="textMagnifier" (click)="toggleTextMagnifier()" [attr.aria-label]="language.translate(\'Metin Büyütücü\')"><span></span></button></article>' +
    '</div></div></section>' +
    '}',
})
export class App {
  @ViewChild('chatHost', { read: ViewContainerRef }) private chatHost?: ViewContainerRef;
  private chatRef?: ComponentRef<LiveSupportChatComponent>;
  chatOpen = false;
  accessibilityOpen = false;
  visualImpaired = false;
  cognitiveAssist = false;
  highContrast = false;
  monochrome = false;
  textMagnifier = false;
  pageScale = 100;
  constructor(
    public readonly auth: AuthService,
    public readonly theme: ThemeService,
    public readonly language: LanguageService
  ) {
    this.pageScale = this.readNumber('teletip.a11y.scale', 100);
    this.visualImpaired = this.readBoolean('teletip.a11y.visual');
    this.cognitiveAssist = this.readBoolean('teletip.a11y.cognitive');
    this.highContrast = this.readBoolean('teletip.a11y.contrast');
    this.monochrome = this.readBoolean('teletip.a11y.monochrome');
    this.textMagnifier = this.readBoolean('teletip.a11y.text');
    queueMicrotask(() => this.applyAccessibility());
  }

  toggleAccessibility(): void {
    this.accessibilityOpen = !this.accessibilityOpen;
  }

  toggleVisualImpaired(): void {
    this.visualImpaired = !this.visualImpaired;
    if (this.visualImpaired) this.highContrast = true;
    this.persistAndApply();
  }

  toggleCognitiveAssist(): void {
    this.cognitiveAssist = !this.cognitiveAssist;
    this.persistAndApply();
  }

  toggleHighContrast(): void {
    this.highContrast = !this.highContrast;
    if (!this.highContrast) this.visualImpaired = false;
    this.persistAndApply();
  }

  toggleMonochrome(): void {
    this.monochrome = !this.monochrome;
    this.persistAndApply();
  }

  toggleTextMagnifier(): void {
    this.textMagnifier = !this.textMagnifier;
    this.persistAndApply();
  }

  setPageScale(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.pageScale = Number(input.value) + 100;
    this.persistAndApply();
  }

  resetAccessibility(): void {
    this.visualImpaired = false;
    this.cognitiveAssist = false;
    this.highContrast = false;
    this.monochrome = false;
    this.textMagnifier = false;
    this.pageScale = 100;
    for (const key of ['teletip.a11y.visual', 'teletip.a11y.cognitive', 'teletip.a11y.contrast', 'teletip.a11y.monochrome', 'teletip.a11y.text', 'teletip.a11y.scale']) {
      localStorage.removeItem(key);
    }
    this.applyAccessibility();
  }

  private persistAndApply(): void {
    localStorage.setItem('teletip.a11y.visual', String(this.visualImpaired));
    localStorage.setItem('teletip.a11y.cognitive', String(this.cognitiveAssist));
    localStorage.setItem('teletip.a11y.contrast', String(this.highContrast));
    localStorage.setItem('teletip.a11y.monochrome', String(this.monochrome));
    localStorage.setItem('teletip.a11y.text', String(this.textMagnifier));
    localStorage.setItem('teletip.a11y.scale', String(this.pageScale));
    this.applyAccessibility();
  }

  private applyAccessibility(): void {
    const root = document.documentElement;
    root.dataset['a11yContrast'] = String(this.highContrast);
    root.dataset['a11yMonochrome'] = String(this.monochrome);
    root.dataset['a11yText'] = String(this.textMagnifier);
    root.dataset['a11yCognitive'] = String(this.cognitiveAssist);
    root.style.setProperty('--teletip-page-scale', String(this.pageScale / 100));
    document.body.style.zoom = String(this.pageScale / 100);
  }

  private readBoolean(key: string): boolean {
    return localStorage.getItem(key) === 'true';
  }

  private readNumber(key: string, fallback: number): number {
    const value = Number(localStorage.getItem(key));
    return [100, 125, 150, 175, 200].includes(value) ? value : fallback;
  }

  async toggleChat(): Promise<void> {
    this.chatOpen = !this.chatOpen;
    if (!this.chatOpen) this.chatRef?.instance.stopVoice();
    if (this.chatOpen && !this.chatRef && this.chatHost) {
      const { LiveSupportChatComponent } = await import('./components/live-support-chat/live-support-chat.component');
      this.chatRef = this.chatHost.createComponent(LiveSupportChatComponent);
      this.chatRef.instance.closed.subscribe(() => { this.chatOpen = false; });
    }
  }

  async logout(): Promise<void> {
    const result = await Swal.fire({
      title: this.language.translate('Çıkış yapmak istiyor musunuz?'),
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: this.language.translate('Çıkış yap'),
      cancelButtonText: this.language.translate('Vazgeç')
    });
    if (result.isConfirmed) {
      this.auth.logout();
      window.location.assign('/login');
    }
  }
}
