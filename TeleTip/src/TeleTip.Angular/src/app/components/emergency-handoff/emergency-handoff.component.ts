import { TranslatePipe } from '../../pipe/translate.pipe';
import { LanguageService } from '../../services/language.service';
import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { EmergencyCapsule, EmergencyCapsuleService } from '../../services/emergency-capsule.service';

@Component({
  selector: 'app-emergency-handoff',
  imports: [TranslatePipe, DatePipe, FormsModule, RouterLink],
  styles: [`
    .page { display:grid; gap:1rem; max-width:760px; margin:0 auto; }
    .panel { display:grid; gap:.75rem; padding:1.2rem; border:1px solid var(--border); border-radius:12px; background:var(--surface); }
    .notice { padding:.85rem; border-left:4px solid var(--notice-border); background:var(--notice-bg); }
    .result-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,14rem),1fr)); gap:.75rem; }
    .error { color:var(--danger); }
  `],
  template: `
    <main class="page">
      <a routerLink="/dashboard">{{ "← Genel bakış" | t }}</a>
      <section class="panel">
        <p class="eyebrow">{{ "ACİL DURUM DEVRİ" | t }}</p>
        <h1>{{ "Tek kullanımlık acil durum bilgisi" | t }}</h1>
        <p class="notice">{{ "Bu sayfa 112/acil yardım çağrısı yapmaz. Yalnızca geçerli, tek kullanımlık belirteci giren kişiye sınırlı acil durum bilgisini gösterir. Belirteci URL'ye veya mesaj geçmişine eklemeyin." | t }}</p>
        @if (!result) {
          <form #form="ngForm" (ngSubmit)="form.valid && redeem()">
            <label>{{ "Tek kullanımlık belirteç" | t }}
              <input name="token" [(ngModel)]="token" required minlength="43" maxlength="43"
                pattern="[A-Za-z0-9_-]{43}" autocomplete="off" autocapitalize="off" spellcheck="false">
            </label>
            <button type="submit" [disabled]="form.invalid || loading">{{ loading ? ("Belirteç doğrulanıyor…" | t) : ("Belirteci bir kez kullan" | t) }}</button>
          </form>
        }
        @if (error) { <p class="error" role="alert">{{ error }}</p> }
        @if (result; as item) {
          <p><strong>{{ item.notice }}</strong></p>
          <div class="result-grid">
            <article class="card">
              <h2>{{ "Hasta" | t }}</h2>
              <p>{{ item.patient.firstName }} {{ item.patient.lastName }}</p>
              <p>{{ "Doğum tarihi:" | t }} {{ item.patient.dateOfBirth | date:'dd.MM.yyyy' }}</p>
              <p>{{ "Bilinen alerjiler:" | t }} {{ item.patient.allergies || ("Belirtilmemiş" | t) }}</p>
              <p>{{ "İlaçlar:" | t }} {{ item.patient.medications || ("Belirtilmemiş" | t) }}</p>
              <p>{{ "Bilinen durumlar:" | t }} {{ item.patient.conditions || ("Belirtilmemiş" | t) }}</p>
              <p>{{ "Yakın:" | t }} {{ item.patient.emergencyContactName || ("Belirtilmemiş" | t) }} · {{ item.patient.emergencyContactPhone || ("Belirtilmemiş" | t) }}</p>
            </article>
            <article class="card">
              <h2>{{ "Olay ve konum" | t }}</h2>
              <p>{{ "Enlem/boylam:" | t }} {{ item.incidentLocation.latitude }}, {{ item.incidentLocation.longitude }}</p>
              <p>{{ "Konum zamanı:" | t }} {{ item.incidentLocation.lastPatientLocationCapturedAtUtc ? (item.incidentLocation.lastPatientLocationCapturedAtUtc | date:'dd.MM.yyyy HH:mm:ss') : ("Belirtilmemiş" | t) }}</p>
              @if (item.ambulance) { <p>{{ "Ambulans:" | t }} {{ item.ambulance.name }} · {{ item.ambulance.plateNumber }}</p> }
            </article>
          </div>
          <button type="button" (click)="clear()">{{ "Bilgileri bu ekrandan kaldır" | t }}</button>
        }
      </section>
    </main>
  `
})
export class EmergencyHandoffComponent {
  private readonly language = inject(LanguageService);
  token = '';
  result: EmergencyCapsule | null = null;
  loading = false;
  private errorKey = '';
  get error(): string { return this.language.translate(this.errorKey); }
  set error(value: string) { this.errorKey = value; }

  constructor(private readonly api: EmergencyCapsuleService, private readonly changeDetector: ChangeDetectorRef) {}

  redeem(): void {
    const token = this.token.trim();
    if (!/^[A-Za-z0-9_-]{43}$/.test(token) || this.loading) {
      this.error = 'Belirteç 43 karakterli geçerli bir kod olmalıdır.';
      return;
    }
    this.token = '';
    this.loading = true;
    this.error = '';
    this.api.redeem(token).subscribe({
      next: result => { this.result = result; this.loading = false; this.changeDetector.markForCheck(); },
      error: (error: unknown) => {
        const status = error instanceof HttpErrorResponse ? error.status : 0;
        this.error = status === 410
          ? 'Belirtecin süresi dolmuş.'
          : status === 404
            ? 'Belirteç geçersiz, süresi dolmuş veya daha önce kullanılmış.'
            : status === 503
              ? 'Acil paylaşım servisine şu anda ulaşılamıyor. Tekrar deneyin; belirteç tüketilmiş olabilir.'
              : 'Belirteç kullanılamadı. Kodu kontrol edin veya yeni belirteç isteyin.';
        this.loading = false; this.changeDetector.markForCheck();
      }
    });
  }

  clear(): void {
    this.result = null; this.error = ''; this.token = ''; this.changeDetector.markForCheck();
  }
}
