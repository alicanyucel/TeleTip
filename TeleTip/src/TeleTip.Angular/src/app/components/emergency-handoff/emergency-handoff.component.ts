import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { EmergencyCapsule, EmergencyCapsuleService } from '../../services/emergency-capsule.service';

@Component({
  selector: 'app-emergency-handoff',
  imports: [DatePipe, FormsModule, RouterLink],
  styles: [`
    .page { display:grid; gap:1rem; max-width:760px; margin:0 auto; }
    .panel { display:grid; gap:.75rem; padding:1.2rem; border:1px solid var(--border); border-radius:12px; background:var(--surface); }
    .notice { padding:.85rem; border-left:4px solid var(--notice-border); background:var(--notice-bg); }
    .result-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,14rem),1fr)); gap:.75rem; }
    .error { color:var(--danger); }
  `],
  template: `
    <main class="page">
      <a routerLink="/dashboard">← Genel bakış</a>
      <section class="panel">
        <p class="eyebrow">ACİL DURUM DEVRİ</p>
        <h1>Tek kullanımlık acil durum bilgisi</h1>
        <p class="notice">Bu sayfa 112/acil yardım çağrısı yapmaz. Yalnızca geçerli, tek kullanımlık belirteci giren kişiye sınırlı acil durum bilgisini gösterir. Belirteci URL'ye veya mesaj geçmişine eklemeyin.</p>
        @if (!result) {
          <form #form="ngForm" (ngSubmit)="form.valid && redeem()">
            <label>Tek kullanımlık belirteç
              <input name="token" [(ngModel)]="token" required minlength="43" maxlength="43"
                pattern="[A-Za-z0-9_-]{43}" autocomplete="off" autocapitalize="off" spellcheck="false">
            </label>
            <button type="submit" [disabled]="form.invalid || loading">{{ loading ? 'Belirteç doğrulanıyor…' : 'Belirteci bir kez kullan' }}</button>
          </form>
        }
        @if (error) { <p class="error" role="alert">{{ error }}</p> }
        @if (result; as item) {
          <p><strong>{{ item.notice }}</strong></p>
          <div class="result-grid">
            <article class="card">
              <h2>Hasta</h2>
              <p>{{ item.patient.firstName }} {{ item.patient.lastName }}</p>
              <p>Doğum tarihi: {{ item.patient.dateOfBirth | date:'dd.MM.yyyy' }}</p>
              <p>Bilinen alerjiler: {{ item.patient.allergies || 'Belirtilmemiş' }}</p>
              <p>İlaçlar: {{ item.patient.medications || 'Belirtilmemiş' }}</p>
              <p>Bilinen durumlar: {{ item.patient.conditions || 'Belirtilmemiş' }}</p>
              <p>Yakın: {{ item.patient.emergencyContactName || 'Belirtilmemiş' }} · {{ item.patient.emergencyContactPhone || 'Belirtilmemiş' }}</p>
            </article>
            <article class="card">
              <h2>Olay ve konum</h2>
              <p>Enlem/boylam: {{ item.incidentLocation.latitude }}, {{ item.incidentLocation.longitude }}</p>
              <p>Konum zamanı: {{ item.incidentLocation.lastPatientLocationCapturedAtUtc ? (item.incidentLocation.lastPatientLocationCapturedAtUtc | date:'dd.MM.yyyy HH:mm:ss') : 'Belirtilmemiş' }}</p>
              @if (item.ambulance) { <p>Ambulans: {{ item.ambulance.name }} · {{ item.ambulance.plateNumber }}</p> }
            </article>
          </div>
          <button type="button" (click)="clear()">Bilgileri bu ekrandan kaldır</button>
        }
      </section>
    </main>
  `
})
export class EmergencyHandoffComponent {
  token = '';
  result: EmergencyCapsule | null = null;
  loading = false;
  error = '';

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
