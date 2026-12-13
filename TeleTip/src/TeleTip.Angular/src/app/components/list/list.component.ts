import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map, Observable } from 'rxjs';
import { TelecareService } from '../../services/telecare.service';
import { AuthService } from '../../services/auth.service';
import { BlockchainRecordType } from '../../services/blockchain.service';
import { BlockchainRecordComponent } from '../blockchain-record/blockchain-record.component';

interface ListRow {
  id: string;
  title: string;
  detail: string;
  date?: string;
}

@Component({
  selector: 'app-list',
  standalone: true,
  imports: [CommonModule, RouterLink, BlockchainRecordComponent],
  template: `
    <a routerLink="/dashboard">← Genel bakış</a>
    <h1>{{ title }}</h1>
    @if (route.snapshot.data['resource'] === 'consultations') {
      <a class="action-link" routerLink="/consultations/new">Yeni görüşme planla</a>
    }
    @if (route.snapshot.data['resource'] === 'analyses') {
      <p class="notice">Yapay zekâ sonuçları tanı değildir; bir sağlık profesyoneli tarafından değerlendirilmelidir.</p>
    }
    @if (loading) { <p>Yükleniyor…</p> }
    @if (failed) { <p role="alert">Kayıtlar yüklenemedi. <button type="button" (click)="load()">Tekrar dene</button></p> }
    @if (!loading && !failed && rows.length === 0) { <p>Kayıt bulunamadı.</p> }
    @for (row of rows; track row.id) {
      <article class="card list-item">
        <strong>{{ row.title }}</strong>
        <span>{{ row.detail }}</span>
        @if (row.date) { <time>{{ row.date | date:'dd.MM.yyyy HH:mm' }}</time> }
        @if (route.snapshot.data['resource'] === 'consultations') {
          <a [routerLink]="['/consultations', row.id]">Görüşme ayrıntıları</a>
        }
        @if (auth.session()?.role === 'Doctor' && blockchainType; as type) {
          <app-blockchain-record [recordType]="type" [recordId]="row.id" />
        }
      </article>
    }
  `
})
export class ListComponent implements OnInit {
  title = '';
  rows: ListRow[] = [];
  loading = false;
  failed = false;

  constructor(public readonly route: ActivatedRoute, public readonly auth: AuthService, private readonly telecare: TelecareService, private readonly changeDetector: ChangeDetectorRef) {}

  get blockchainType(): BlockchainRecordType | null {
    switch (this.route.snapshot.data['resource']) {
      case 'measurements': return 'measurement';
      case 'prescriptions': return 'prescription';
      case 'reports': return 'report';
      case 'analyses': return 'analysis';
      default: return null;
    }
  }

  ngOnInit(): void {
    this.title = this.route.snapshot.data['title'];
    this.load();
  }

  load(): void {
    this.loading = true;
    this.failed = false;
    this.rows = [];
    let request: Observable<ListRow[]>;
    switch (this.route.snapshot.data['resource']) {
      case 'patients':
        request = this.telecare.patients().pipe(map(items => items.map(item => ({
          id: item.id, title: `${item.firstName} ${item.lastName}`, detail: item.phoneNumber || 'Telefon belirtilmemiş'
        }))));
        break;
      case 'doctors':
        request = this.telecare.doctors().pipe(map(items => items.map(item => ({
          id: item.id, title: `${item.firstName} ${item.lastName}`, detail: item.specialization
        }))));
        break;
      case 'consultations':
        request = this.telecare.consultations().pipe(map(items => items.map(item => ({
          id: item.id, title: `Görüşme ${item.id}`, detail: `Durum: ${['Planlandı', 'Devam ediyor', 'Tamamlandı', 'İptal edildi'][item.status] ?? item.status}`, date: item.scheduledAt
        }))));
        break;
      case 'devices':
        request = this.telecare.devices().pipe(map(items => items.map(item => ({
          id: item.id, title: item.name, detail: `${item.serialNumber} · ${item.isActive ? 'Aktif' : 'Pasif'}`
        }))));
        break;
      case 'measurements':
        request = this.telecare.measurements().pipe(map(items => items.map(item => ({
          id: item.id, title: `${item.value} ${item.unit}`, detail: ['Nabız', 'Tansiyon', 'Kan şekeri', 'Oksijen satürasyonu', 'Vücut sıcaklığı', 'Adım'][item.type] ?? `Ölçüm türü: ${item.type}`, date: item.measuredAt
        }))));
        break;
      case 'prescriptions':
        request = this.telecare.prescriptions().pipe(map(items => items.map(item => ({
          id: item.id, title: item.medicationName, detail: `${item.dosage} · ${item.instructions}`, date: item.issuedAt
        }))));
        break;
      case 'reports':
        request = this.telecare.reports().pipe(map(items => items.map(item => ({
          id: item.id, title: item.title, detail: item.content, date: item.issuedAt
        }))));
        break;
      case 'analyses':
        request = this.telecare.analyses().pipe(map(items => items.map(item => ({
          id: item.id, title: 'Yapay zekâ analizi', detail: item.analysisResult, date: item.analyzedAt
        }))));
        break;
      default:
        this.loading = false;
        this.failed = true;
        return;
    }
    request.subscribe({
      next: rows => { this.rows = rows; this.loading = false; this.changeDetector.markForCheck(); },
      error: () => { this.failed = true; this.loading = false; this.changeDetector.markForCheck(); }
    });
  }
}
