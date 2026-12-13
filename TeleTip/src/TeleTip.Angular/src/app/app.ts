import { Component } from '@angular/core';
import Swal from 'sweetalert2';
import { AuthService } from './services/auth.service';

@Component({
  selector: 'app-root',
  standalone: false,
  styleUrl: './app.css',
  template: '<header class="topbar">' +
    '<a routerLink="/" class="brand"><i class="fa-solid fa-heart-pulse" aria-hidden="true"></i> Teletıp</a>' +
    '<nav aria-label="Ana menü">' +
    '@if (auth.session(); as user) {' +
    '<a routerLink="/dashboard">Genel bakış</a>' +
    '<span>{{ user.firstName }} {{ user.lastName }}</span>' +
    '<button type="button" class="link-button" (click)="logout()">Çıkış</button>' +
    '} @else {' +
    '<a routerLink="/login">Giriş</a>' +
    '<a routerLink="/register">Kayıt ol</a>' +
    '}' +
    '</nav>' +
    '</header>' +
    '<main class="container"><router-outlet /></main>' +
    '<app-footer />',
})
export class App {
  constructor(public readonly auth: AuthService) {}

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
