import { Component } from '@angular/core';
import { TranslatePipe } from '../../pipe/translate.pipe';

@Component({
  selector: 'app-not-found',
  standalone: true,
  imports: [TranslatePipe],
  template: `
    <main>
      <h1>{{ 'Sayfa bulunamadı' | t }}</h1>
      <a href="/">{{ 'Ana sayfaya dön' | t }}</a>
    </main>
  `,
  styleUrl: './not-found.component.css'
})
export class NotFoundComponent {}
