import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DashboardSummary } from '../../models/telecare.model';
import { AuthService } from '../../services/auth.service';
import { TelecareService } from '../../services/telecare.service';

@Component({
  selector: 'app-dashboard',
  imports: [DatePipe, RouterLink],
  template: `
    <h1>Merhaba{{ auth.session()?.firstName ? ', ' + auth.session()?.firstName : '' }}</h1>
    @if (auth.session()?.role === 'Operator') {
      <p>Operatör hesabınızla giriş yaptınız.</p>
      <div class="links">
        <a routerLink="/emergency"><i class="fa-solid fa-truck-medical" aria-hidden="true"></i> Acil durum kayıtları</a>
        <a routerLink="/products"><i class="fa-solid fa-box" aria-hidden="true"></i> Ürünler</a>
      </div>
    } @else {
      <p>Sağlık hizmetlerinize genel bakış.</p>
      @if (auth.isDemo()) { <p class="notice"><i class="fa-solid fa-flask" aria-hidden="true"></i> Demo ekranı verisizdir. Sayfalardaki API işlemleri engellenir.</p> }
      @if (!auth.session()) { <p>Özet bilgilerinizi görmek için <a routerLink="/login">giriş yapın</a>.</p> }
      @if (loading) { <p>Özet yükleniyor…</p> }
      @if (failed) { <p role="alert">Özet yüklenemedi. <button type="button" (click)="load()">Tekrar dene</button></p> }
      @if (summary; as data) {
        <div class="stats">
          <div class="card"><strong>{{ data.upcomingConsultationCount }}</strong><span>Yaklaşan görüşme</span></div>
          <div class="card"><strong>{{ data.upcomingConferenceCount }}</strong><span>Yaklaşan toplantı</span></div>
          <div class="card"><strong>{{ data.openActionItemCount }}</strong><span>Açık takip görevi</span></div>
          <div class="card"><strong>{{ data.activeEmergencyCount }}</strong><span>Aktif acil durum</span></div>
        </div>
        <p class="muted">Güncellenme: {{ data.asOfUtc | date:'dd.MM.yyyy HH:mm' }}</p>
      }
      <h2>İşlemler</h2>
      <div class="links">
        <a routerLink="/profile"><i class="fa-solid fa-user" aria-hidden="true"></i> Profilim</a>
        <a routerLink="/emergency"><i class="fa-solid fa-truck-medical" aria-hidden="true"></i> Acil durum kayıtları</a>
        <a routerLink="/doctors"><i class="fa-solid fa-user-doctor" aria-hidden="true"></i> Doktorlar</a>
        @if (!auth.session() || auth.session()?.role === 'Doctor' || auth.session()?.role === 'Admin') {
          <a routerLink="/patients"><i class="fa-solid fa-user" aria-hidden="true"></i> Hastalarım</a>
        }
        <a routerLink="/consultations"><i class="fa-solid fa-calendar" aria-hidden="true"></i> Görüşmeler</a>
        <a routerLink="/waitlist"><i class="fa-solid fa-clock" aria-hidden="true"></i> Görüşme bekleme listesi</a>
        <a routerLink="/devices"><i class="fa-solid fa-heart-pulse" aria-hidden="true"></i> Cihazlar</a>
        <a routerLink="/iot-devices"><i class="fa-solid fa-heart-pulse" aria-hidden="true"></i> IoT cihazlarını yönet</a>
        <a routerLink="/measurements"><i class="fa-solid fa-chart-line" aria-hidden="true"></i> Ölçümler</a>
        <a routerLink="/measurement-insights"><i class="fa-solid fa-chart-line" aria-hidden="true"></i> Ölçüm analizi</a>
        <a routerLink="/prescriptions"><i class="fa-solid fa-prescription-bottle-medical" aria-hidden="true"></i> Reçeteler</a>
        @if (auth.session()?.role === 'Patient' || auth.session()?.role === 'Doctor' || auth.session()?.role === 'Admin') {
          <a routerLink="/medication-adherence"><i class="fa-solid fa-pills" aria-hidden="true"></i> İlaç kullanım günlüğü</a>
        }
        <a routerLink="/reports"><i class="fa-solid fa-file-medical" aria-hidden="true"></i> Raporlar</a>
        <a routerLink="/dicom"><i class="fa-solid fa-file-medical" aria-hidden="true"></i> DICOM kayıtları</a>
        <a routerLink="/radiology"><i class="fa-solid fa-file-medical" aria-hidden="true"></i> Radyoloji</a>
        <a routerLink="/analyses"><i class="fa-solid fa-microscope" aria-hidden="true"></i> Analizler</a>
        <a routerLink="/notifications"><i class="fa-solid fa-bell" aria-hidden="true"></i> Bildirimler</a>
        <a routerLink="/care-tasks"><i class="fa-solid fa-list-check" aria-hidden="true"></i> Takip görevleri</a>
        <a routerLink="/care-conferences"><i class="fa-solid fa-users" aria-hidden="true"></i> Bakım toplantıları</a>
        <a routerLink="/care-plans"><i class="fa-solid fa-list-check" aria-hidden="true"></i> Bakım planları</a>
        <a routerLink="/privacy"><i class="fa-solid fa-shield-halved" aria-hidden="true"></i> Kişisel verilerim</a>
        <a routerLink="/products"><i class="fa-solid fa-box" aria-hidden="true"></i> Ürünler</a>
        <a routerLink="/subscriptions"><i class="fa-solid fa-credit-card" aria-hidden="true"></i> Aboneliğim</a>
        @if (!auth.session() || auth.session()?.role === 'Patient' || auth.session()?.role === 'Admin') {
          <a routerLink="/symptoms"><i class="fa-solid fa-clipboard-list" aria-hidden="true"></i> Belirtilerim</a>
        }
      </div>
    }
  `
})
export class DashboardComponent implements OnInit {
  summary: DashboardSummary | null = null;
  loading = false;
  failed = false;

  constructor(public readonly auth: AuthService, private readonly telecare: TelecareService, private readonly changeDetector: ChangeDetectorRef) {}

  ngOnInit(): void {
    if (this.auth.session() && !this.auth.isDemo() && this.auth.session()?.role !== 'Operator') this.load();
  }

  load(): void {
    this.loading = true;
    this.failed = false;
    this.telecare.dashboard().subscribe({
      next: data => { this.summary = data; this.loading = false; this.changeDetector.markForCheck(); },
      error: () => { this.failed = true; this.loading = false; this.changeDetector.markForCheck(); }
    });
  }
}
