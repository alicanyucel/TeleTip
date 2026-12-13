import { Component } from '@angular/core';

@Component({
  selector: 'app-not-found',
  standalone: true,
  template: `
    <main>
      <h1>Sayfa bulunamadı</h1>
      <a href="/">Ana sayfaya dön</a>
    </main>
  `,
  styleUrl: './not-found.component.css'
})
export class NotFoundComponent {}
