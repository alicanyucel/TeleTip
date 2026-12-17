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
    '<button type="button" class="support-fab" (click)="toggleChat()" [attr.aria-expanded]="chatOpen" [attr.aria-label]="language.translate(\'Canlı Yardım\')">' +
    '<i class="fa-solid" [class.fa-headset]="!chatOpen" [class.fa-xmark]="chatOpen" aria-hidden="true"></i> ' +
    '<span>{{ language.translate(chatOpen ? "Kapat" : "Canlı Yardım") }}</span></button>',
})
export class App {
  @ViewChild('chatHost', { read: ViewContainerRef }) private chatHost?: ViewContainerRef;
  private chatRef?: ComponentRef<LiveSupportChatComponent>;
  chatOpen = false;
  constructor(
    public readonly auth: AuthService,
    public readonly theme: ThemeService,
    public readonly language: LanguageService
  ) {}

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
