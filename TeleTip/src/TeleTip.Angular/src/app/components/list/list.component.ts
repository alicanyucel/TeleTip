import { LanguageService } from '../../services/language.service';
import { TranslatePipe } from '../../pipe/translate.pipe';
import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map, Observable } from 'rxjs';
import { TelecareService } from '../../services/telecare.service';
import { AuthService } from '../../services/auth.service';
import { BlockchainRecordType } from '../../services/blockchain.service';
import { BlockchainRecordComponent } from '../blockchain-record/blockchain-record.component';
import { DocumentSignatureComponent } from '../document-signature/document-signature.component';
import { SignableDocument } from '../../services/telecare-mutations.service';
import { ClinicalRecord, ClinicalRecordActionsComponent } from '../clinical-record-actions/clinical-record-actions.component';
import { ConsultationAgendaComponent } from '../consultation-agenda/consultation-agenda.component';
import { SearchPipe } from '../../pipe/search.pipe';
import { PaginatePipe } from '../../pipe/paginate.pipe';
import { SearchBoxComponent } from '../search-box/search-box.component';
import { ReportExplanationComponent } from '../report-explanation/report-explanation.component';

interface ListRow {
  id: string;
  title: string;
  detail: string;
  date?: string;
  clinical?: ClinicalRecord;
}

@Component({
  selector: 'app-list',
  standalone: true,
  imports: [TranslatePipe, CommonModule, RouterLink, BlockchainRecordComponent, DocumentSignatureComponent, ClinicalRecordActionsComponent, ConsultationAgendaComponent, SearchPipe, PaginatePipe, SearchBoxComponent, ReportExplanationComponent],
  template: `
    <a routerLink="/dashboard">{{ '← Genel bakış' | t }}</a>
    <h1>{{ title | t }}</h1>
    @if (route.snapshot.data['resource'] === 'consultations') {
      <a class="action-link" routerLink="/consultations/new">{{ 'Yeni görüşme planla' | t }}</a>
      <app-consultation-agenda />
    }
    @if (route.snapshot.data['resource'] === 'analyses') {
      <p class="notice">{{ 'Yapay zekâ sonuçları tanı değildir; bir sağlık profesyoneli tarafından değerlendirilmelidir.' | t }}</p>
    }
    @if (loading) { <p>{{ 'Yükleniyor…' | t }}</p> }
    @if (failed) { <p role="alert">{{ 'Kayıtlar yüklenemedi.' | t }} <button type="button" (click)="load()">{{ 'Tekrar dene' | t }}</button></p> }
    @if (!loading && !failed && rows.length === 0) { <p>{{ 'Kayıt bulunamadı.' | t }}</p> }
    <app-search-box [(query)]="query" [(page)]="searchPage" [paginate]="true" [count]="(rows | search:query:['title', 'detail']).length" />
    @for (row of (rows | search:query:['title', 'detail'] | paginate:searchPage); track row.id) {
      <article class="card list-item">
        <strong>{{ row.title }}</strong>
        <span>{{ row.detail }}</span>
        @if (row.date) { <time>{{ row.date | date:'dd.MM.yyyy HH:mm' }}</time> }
        @if (route.snapshot.data['resource'] === 'patients') {
          <a [routerLink]="['/patients', row.id]">{{ 'Hasta profilini görüntüle' | t }}</a>
        }
        @if (route.snapshot.data['resource'] === 'consultations') {
          <a [routerLink]="['/consultations', row.id]">{{ 'Görüşme ayrıntıları' | t }}</a>
        }
        @if (signableResource; as resource) {
          <app-document-signature [resource]="resource" [recordId]="row.id" [revision]="revision" />
        }
        @if (row.clinical && canEdit(row.clinical)) {
          <app-clinical-record-actions [record]="row.clinical" (changed)="load()" />
        }
        @if (route.snapshot.data['resource'] === 'reports' && (auth.session()?.role === 'Doctor' || auth.session()?.role === 'Patient')) {
          <app-report-explanation [reportId]="row.id" />
        }
        @if ((auth.session()?.role === 'Doctor' || auth.session()?.role === 'Admin') && blockchainType; as type) {
          <app-blockchain-record [recordType]="type" [recordId]="row.id" [revision]="revision" />
        }
      </article>
    }
  `
})
export class ListComponent implements OnInit {
  private readonly language = inject(LanguageService);
  title = '';
  rows: ListRow[] = [];
  loading = false;
  failed = false;
  revision = 0;
  query = '';
  searchPage = 1;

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

  get signableResource(): SignableDocument | null {
    const resource = this.route.snapshot.data['resource'];
    return resource === 'prescriptions' || resource === 'reports' ? resource : null;
  }

  canEdit(record: ClinicalRecord): boolean {
    const session = this.auth.session();
    if (session?.role === 'Admin') return true;
    if (record.kind === 'devices') return session?.role === 'Patient' || session?.role === 'Doctor';
    if (session?.role !== 'Doctor') return false;
    return record.kind !== 'prescriptions' && record.kind !== 'reports' || record.value.doctorId === session.userId;
  }

  ngOnInit(): void {
    this.title = this.route.snapshot.data['title'];
    this.load();
  }

  load(): void {
    this.revision++;
    this.loading = true;
    this.failed = false;
    this.rows = [];
    const language = this.language;
    let request: Observable<ListRow[]>;
    switch (this.route.snapshot.data['resource']) {
      case 'patients':
        request = this.telecare.patients().pipe(map(items => items.map(item => ({
          id: item.id, title: `${item.firstName} ${item.lastName}`, get detail() { return item.phoneNumber || language.translate('Telefon belirtilmemiş'); }
        }))));
        break;
      case 'doctors':
        request = this.telecare.doctors().pipe(map(items => items.map(item => ({
          id: item.id, title: `${item.firstName} ${item.lastName}`, detail: item.specialization
        }))));
        break;
      case 'consultations':
        request = this.telecare.consultations().pipe(map(items => items.map(item => ({
          id: item.id, get title() { return `${language.translate('Görüşme')} ${item.id}`; }, get detail() { return `${language.translate('Durum:')} ${[language.translate('Planlandı'), language.translate('Devam ediyor'), language.translate('Tamamlandı'), language.translate('İptal edildi')][item.status] ?? item.status}`; }, date: item.scheduledAt
        }))));
        break;
      case 'devices':
        request = this.telecare.devices().pipe(map(items => items.map(item => ({
          id: item.id, title: item.name, get detail() { return `${item.serialNumber} · ${item.isActive ? language.translate('Aktif') : language.translate('Pasif')}`; }, clinical: { kind: 'devices', value: item }
        }))));
        break;
      case 'measurements':
        request = this.telecare.measurements().pipe(map(items => items.map(item => ({
          id: item.id, title: `${item.value} ${item.unit}`, get detail() { return [language.translate('Nabız'), language.translate('Tansiyon'), language.translate('Kan şekeri'), language.translate('Oksijen satürasyonu'), language.translate('Vücut sıcaklığı'), language.translate('Adım')][item.type] ?? `${language.translate('Ölçüm türü:')} ${item.type}`; }, date: item.measuredAt, clinical: { kind: 'measurements', value: item }
        }))));
        break;
      case 'prescriptions':
        request = this.telecare.prescriptions().pipe(map(items => items.map(item => ({
          id: item.id, title: item.medicationName, detail: `${item.dosage} · ${item.instructions}`, date: item.issuedAt, clinical: { kind: 'prescriptions', value: item }
        }))));
        break;
      case 'reports':
        request = this.telecare.reports().pipe(map(items => items.map(item => ({
          id: item.id, title: item.title, detail: item.content, date: item.issuedAt, clinical: { kind: 'reports', value: item }
        }))));
        break;
      case 'analyses':
        request = this.telecare.analyses().pipe(map(items => items.map(item => ({
          id: item.id, get title() { return language.translate('Yapay zekâ analizi'); }, detail: item.analysisResult, date: item.analyzedAt, clinical: { kind: 'analyses', value: item }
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
