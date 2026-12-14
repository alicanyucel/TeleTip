import { Component, ComponentRef, ViewChild, ViewContainerRef } from '@angular/core';
import Swal from 'sweetalert2';
import { AuthService } from './services/auth.service';
import { ThemeService } from './services/theme.service';
import type { LiveSupportChatComponent } from './components/live-support-chat/live-support-chat.component';

@Component({
  selector: 'app-root',
  standalone: false,
  styleUrl: './app.css',
  template: '<header class="topbar">' +
    '<a routerLink="/" class="brand"><i class="fa-solid fa-heart-pulse" aria-hidden="true"></i> Teletıp</a>' +
    '<nav aria-label="Ana menü">' +
    '<a routerLink="/dashboard">Genel bakış</a>' +
    '@if (auth.session(); as user) {' +
    '<span>{{ user.firstName }} {{ user.lastName }}</span>' +
    '<button type="button" class="link-button" (click)="logout()">Çıkış</button>' +
    '} @else {' +
    '<a routerLink="/login">Giriş</a>' +
    '<a routerLink="/register">Kayıt ol</a>' +
    '}' +
    '<button type="button" class="theme-toggle" aria-label="Koyu tema" [attr.aria-pressed]="theme.theme() === \'dark\'" (click)="theme.toggle()">' +
    '<i class="fa-solid" [class.fa-moon]="theme.theme() === \'light\'" [class.fa-sun]="theme.theme() === \'dark\'" aria-hidden="true"></i> ' +
    'Koyu tema <span aria-hidden="true">{{ theme.theme() === "dark" ? "açık" : "kapalı" }}</span></button>' +
    '</nav>' +
    '</header>' +
    '@if (auth.isDemo()) { <p class="theme-warning" role="status">Yerel demo: Gerçek oturum yoktur; veriler ve API işlemleri kullanılamaz.</p> }' +
    '@if (!auth.session()) { <p class="theme-warning" role="status">Oturum açılmadı. Yetki gerektiren veriler ve işlemler için giriş yapmanız gerekir.</p> }' +
    '@if (theme.persistenceUnavailable()) { <p class="theme-warning" role="status">Tema tercihi bu tarayıcıda kaydedilemiyor; sayfa yenilenince sıfırlanabilir.</p> }' +
    '<main class="container"><router-outlet /></main>' +
    '<app-footer />' +
    '<app-calendar-overlay />' +
    '<div [hidden]="!chatOpen"><ng-template #chatHost /></div>' +
    '<button type="button" class="support-fab" (click)="toggleChat()" [attr.aria-expanded]="chatOpen" aria-label="Canlı Yardım">' +
    '<i class="fa-solid" [class.fa-headset]="!chatOpen" [class.fa-xmark]="chatOpen" aria-hidden="true"></i> ' +
    '<span>{{ chatOpen ? "Kapat" : "Canlı Yardım" }}</span></button>',
})
export class App {
  @ViewChild('chatHost', { read: ViewContainerRef }) private chatHost?: ViewContainerRef;
  private chatRef?: ComponentRef<LiveSupportChatComponent>;
  chatOpen = false;
  constructor(public readonly auth: AuthService, public readonly theme: ThemeService) {}

  async toggleChat(): Promise<void> {
    this.chatOpen = !this.chatOpen;
    if (this.chatOpen && !this.chatRef && this.chatHost) {
      const { LiveSupportChatComponent } = await import('./components/live-support-chat/live-support-chat.component');
      this.chatRef = this.chatHost.createComponent(LiveSupportChatComponent);
      this.chatRef.instance.closed.subscribe(() => { this.chatOpen = false; });
    }
  }

  async logout(): Promise<void> {
    const result = await Swal.fire({
      title: 'Çıkış yapmak istiyor musunuz?',
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Çıkış yap',
      cancelButtonText: 'Vazgeç'
    });
    if (result.isConfirmed) {
      this.auth.logout();
      window.location.assign('/login');
    }
  }
}
