import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import Swal from 'sweetalert2';
import { AuthService } from '../../services/auth.service';
import { EmergencyIncident, EmergencyService } from '../../services/emergency.service';
import { EmergencyIncidentDetailsComponent } from '../emergency-incident-details/emergency-incident-details.component';
import { EmergencyProfileComponent } from '../emergency-profile/emergency-profile.component';
import { EmergencyFleetComponent } from '../emergency-fleet/emergency-fleet.component';
import { EmergencyRouteMapComponent } from '../emergency-route-map/emergency-route-map.component';
import { SearchPipe } from '../../pipe/search.pipe';
import { PaginatePipe } from '../../pipe/paginate.pipe';
import { SearchBoxComponent } from '../search-box/search-box.component';

@Component({
  selector: 'app-emergency',
  imports: [DatePipe, FormsModule, RouterLink, EmergencyIncidentDetailsComponent, EmergencyProfileComponent, EmergencyFleetComponent, EmergencyRouteMapComponent, SearchPipe, PaginatePipe, SearchBoxComponent],
  styles: [`
    .emergency-page { display: grid; gap: 1.15rem; }
    .page-header { display: flex; flex-wrap: wrap; align-items: end; justify-content: space-between; gap: 1rem; }
    .back-link { display: inline-flex; align-items: center; gap: .45rem; font-size: .88rem; font-weight: 650; text-decoration: none; }
    .eyebrow { margin: .9rem 0 .25rem; color: var(--accent); font-size: .73rem; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; }
    h1 { margin: 0; font-size: clamp(1.7rem, 3vw, 2.35rem); letter-spacing: -.035em; }
    .subtitle { margin: .4rem 0 0; color: var(--muted); line-height: 1.5; }
    .safety { display: flex; align-items: start; gap: .8rem; margin: 0; padding: 1rem 1.1rem; border-radius: 12px; line-height: 1.5; }
    .safety i { padding-top: .2rem; }
    .panel, .queue-panel { margin: 0; padding: 1.2rem; border: 1px solid var(--border); border-radius: 14px; background: var(--surface); box-shadow: var(--card-shadow); }
    .panel h2, .queue-panel h2 { margin: 0; font-size: 1.08rem; }
    .section-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: 1rem; }
    .section-intro { margin: .35rem 0 0; color: var(--muted); font-size: .88rem; line-height: 1.45; }
    .create-form { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .75rem; margin-top: 1rem; }
    .create-form label { margin: 0; }
    .create-form .address-field { grid-column: 1 / -1; }
    .create-form button { justify-self: start; }
    .queue-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; align-items: start; }
    .queue-panel { min-width: 0; display: grid; gap: .75rem; }
    .queue-panel app-search-box { min-width: 0; }
    .count { flex: 0 0 auto; padding: .2rem .55rem; border-radius: 999px; background: color-mix(in srgb, var(--accent) 12%, var(--surface)); color: var(--accent); font-size: .8rem; font-weight: 750; }
    .queue-card { display: grid; gap: .45rem; padding: .9rem; border-radius: 10px; background: var(--page-bg); }
    .queue-card p, .queue-card time { margin: 0; font-size: .88rem; overflow-wrap: anywhere; }
    .queue-card time, .queue-card .location { color: var(--muted); }
    .queue-actions { display: flex; flex-wrap: wrap; gap: .5rem; margin-top: .25rem; }
    .empty { margin: 0; padding: 1rem; border: 1px dashed var(--border); border-radius: 10px; color: var(--muted); font-size: .9rem; }
    .fleet-section { min-width: 0; }
    .demo-panel { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: .8rem; }
    .demo-panel > div { flex: 1 1 240px; }
    .demo-panel app-emergency-route-map { flex: 1 1 100%; min-width: 0; }
    @media (max-width: 700px) {
      .queue-grid, .create-form { grid-template-columns: 1fr; }
      .create-form .address-field { grid-column: auto; }
      .panel, .queue-panel { padding: 1rem; }
    }
  `],
  template: `
    <div class="emergency-page">
      <header class="page-header">
        <div>
          <a class="back-link" routerLink="/dashboard"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> Genel bakış</a>
          <p class="eyebrow">Uygulama içi operasyon</p>
          <h1>Acil durum merkezi</h1>
          <p class="subtitle">Kayıtları ve ambulans filosunu tek bir yerden takip edin.</p>
        </div>
      </header>
      <div class="safety" role="alert">
        <i class="fa-solid fa-circle-exclamation" aria-hidden="true"></i>
        <div><strong>Gerçek acil durumda 112'yi arayın.</strong> Bu ekran 112'ye bağlı değildir ve acil hizmetlerin yerine geçmez.</div>
      </div>
    @if (auth.session()?.role === 'Patient' || auth.session()?.role === 'Admin') {
      <section class="panel">
        <div class="section-heading">
          <div><h2>Uygulama içi acil kayıt</h2>
          <p class="section-intro">Bu kayıt resmi acil çağrı veya ambulans sevki değildir.</p></div>
          <i class="fa-solid fa-location-dot" aria-hidden="true"></i>
        </div>
        @if (auth.session()?.role === 'Admin') {
          <p class="section-intro">Kayıt yönetici hesabınıza bağlı kendi hasta profiliniz adına oluşturulur.</p>
        }
        <form class="create-form" #incidentForm="ngForm" (ngSubmit)="incidentForm.valid && create()">
          <label>Enlem<input type="number" step="any" name="latitude" [(ngModel)]="latitude" min="-90" max="90" required></label>
          <label>Boylam<input type="number" step="any" name="longitude" [(ngModel)]="longitude" min="-180" max="180" required></label>
          <label class="address-field">Adres tarifi<input name="address" [(ngModel)]="addressHint" maxlength="500"></label>
          <button class="primary" type="submit" [disabled]="busy || incidentForm.invalid">Uygulama içi kayıt oluştur</button>
        </form>
        @if (creationUncertain) {
          <p role="alert">Kayıt sonucunun durumu doğrulanamadı. 112'yi arayın; tekrar göndermeden önce yetkiliyle kontrol edin.</p>
        }
        @if (auth.session()?.role === 'Admin' && incident; as item) {
          <p>Kayıt numarası: {{ item.id }}. Ambulans atamak için kaydı aşağıdan üstlenin.</p>
        }
      </section>
    }
    @if (auth.session()?.role === 'Patient') {
      <app-emergency-profile />
      <section class="form-card">
        <h2>Kayıt durumu</h2>
        <label>Kayıt numarası<input name="incidentId" [(ngModel)]="incidentId"></label>
        <button type="button" [disabled]="busy || !incidentId.trim()" (click)="loadIncident()">Durumu getir</button>
        <p>Sayfadan ayrılmadan kayıt numaranızı not edin; bu ekran kayıtlarınızı otomatik listelemez.</p>
        @if (incident; as item) {
          <p>Numara: {{ item.id }}</p>
          <p>Durum: {{ status(item.status) }}</p>
          <p>Oluşturulma: {{ item.createdAt | date:'dd.MM.yyyy HH:mm' }}</p>
          <p>Bu durum 112'ye ulaşıldığını veya yardımın yola çıktığını garanti etmez.</p>
          <app-emergency-incident-details [incident]="item" (changed)="loadIncident()" />
        }
      </section>
    } @else {
      @if (loading) { <p>Kayıtlar yükleniyor…</p> }
      @if (failed) { <p role="alert">Kayıtlar yüklenemedi. Listelerin güncel olduğunu varsaymayın.</p> }
      <div class="queue-grid">
        <section class="queue-panel">
          <div class="section-heading"><div><h2>Bekleyen kayıtlar</h2><p class="section-intro">İşleme alınmayı bekleyen kayıtlar</p></div>
            @if (!loading && !failed) { <span class="count">{{ open.length }} kayıt</span> }</div>
          <app-search-box label="Bekleyen kayıtlarda ara" [(query)]="openQuery" [(page)]="openPage" [paginate]="true"
            [count]="(open | search:openQuery:['id', 'addressHint']).length" />
          @if (!loading && !failed && open.length === 0) { <p class="empty">Bekleyen kayıt bulunamadı.</p> }
          @for (item of (open | search:openQuery:['id', 'addressHint'] | paginate:openPage); track item.id) {
            <article class="card queue-card">
              <p><strong>{{ status(item.status) }}</strong> · {{ item.id }}</p>
              <p class="location">{{ item.addressHint || 'Adres tarifi yok' }} · {{ item.latitude }}, {{ item.longitude }}</p>
              <time>{{ item.createdAt | date:'dd.MM.yyyy HH:mm' }}</time>
              <div class="queue-actions"><button type="button" [disabled]="busy" (click)="claim(item)">Kaydı üstlen</button></div>
            </article>
          }
        </section>
        <section class="queue-panel">
          <div class="section-heading"><div><h2>Üstlendiğim kayıtlar</h2><p class="section-intro">Yönettiğiniz açık kayıtlar</p></div>
            @if (!loading && !failed) { <span class="count">{{ mine.length }} kayıt</span> }</div>
          <app-search-box label="Üstlenilen kayıtlarda ara" [(query)]="mineQuery" [(page)]="minePage" [paginate]="true"
            [count]="(mine | search:mineQuery:['id', 'addressHint']).length" />
          @if (!loading && !failed && mine.length === 0) { <p class="empty">Üstlenilmiş kayıt bulunamadı.</p> }
          @for (item of (mine | search:mineQuery:['id', 'addressHint'] | paginate:minePage); track item.id) {
            <article class="card queue-card">
              <p><strong>{{ status(item.status) }}</strong> · {{ item.id }}</p>
              <p class="location">{{ item.addressHint || 'Adres tarifi yok' }} · {{ item.latitude }}, {{ item.longitude }}</p>
              <div class="queue-actions">
                <button type="button" [disabled]="busy" (click)="selected = item">Ayrıntılar</button>
                @if (item.status === 1) {
                  <button type="button" [disabled]="busy" (click)="dispatch(item)">En yakın uygun ambulansı ata</button>
                }
              </div>
            </article>
          }
        </section>
      </div>
      <p class="section-intro">Listeler sayfalıdır; diğer kayıtlar filtrelerde veya diğer sayfalarda olabilir.</p>
      @if (selected; as item) {
        <app-emergency-incident-details [incident]="item" (changed)="incidentChanged()" />
      }
      <section class="panel fleet-section">
        <app-emergency-fleet (assigned)="selected = $event; loadQueues()" (assignmentCancelled)="loadQueues()" />
      </section>
    }
      <section class="panel demo-panel">
        <div><h2>Ambulans takip demosu</h2>
          <p class="section-intro">Örnek bir rota üzerinde takip ekranını deneyin. Bu bir simülasyondur.</p></div>
        <button type="button" (click)="demoActive = !demoActive">
          <i class="fa-solid" [class.fa-play]="!demoActive" [class.fa-xmark]="demoActive" aria-hidden="true"></i>
          {{ demoActive ? 'Demoyu kapat' : 'Demoyu başlat' }}
        </button>
        @if (demoActive) {
          <app-emergency-route-map [incident]="demoIncident" [demoMode]="true" />
        }
      </section>
    </div>
  `
})
export class EmergencyComponent implements OnInit {
  @ViewChild(EmergencyFleetComponent) private fleet?: EmergencyFleetComponent;
  latitude: number | null = null;
  longitude: number | null = null;
  addressHint = '';
  incidentId = '';
  incident: EmergencyIncident | null = null;
  selected: EmergencyIncident | null = null;
  open: EmergencyIncident[] = [];
  mine: EmergencyIncident[] = [];
  openQuery = '';
  openPage = 1;
  mineQuery = '';
  minePage = 1;
  loading = false;
  failed = false;
  busy = false;
  creationUncertain = false;
  demoActive = false;
  readonly demoIncident: EmergencyIncident = {
    id: 'demo-incident-1',
    patientId: 'demo-patient',
    operatorId: null,
    latitude: 41.0480,
    longitude: 29.0290,
    accuracyMeters: 10,
    addressHint: 'Örnek Demo Konumu',
    status: 2,
    ambulanceId: 'demo-amb-1',
    createdAt: new Date().toISOString()
  };

  constructor(
    public readonly auth: AuthService,
    private readonly api: EmergencyService,
    private readonly toastr: ToastrService,
    private readonly changeDetector: ChangeDetectorRef,
  ) {}

  ngOnInit(): void { if (this.auth.session()?.role !== 'Patient') this.loadQueues(); }
  status(value: number): string {
    return ['Bekliyor', 'Operatör üstlendi', 'Uygulamada ambulans atandı', 'Varış kaydedildi', 'Tamamlandı', 'İptal edildi'][value] ?? `Bilinmeyen durum: ${value}`;
  }
  async create(): Promise<void> {
    const latitude = this.latitude;
    const longitude = this.longitude;
    if (latitude === null || longitude === null || !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
        latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      this.toastr.error('Geçerli enlem ve boylam girin.');
      return;
    }
    const result = await Swal.fire({ title: 'Uygulama içi kayıt oluşturulsun mu?',
      text: 'Bu kayıt 112 çağrısı değildir. Gerçek acil durumda 112’yi arayın.',
      icon: 'warning', showCancelButton: true, confirmButtonText: 'Kayıt oluştur', cancelButtonText: 'Vazgeç' });
    if (!result.isConfirmed || this.busy) return;
    this.busy = true; this.creationUncertain = false;
    this.api.createIncident({ latitude, longitude, accuracyMeters: null, addressHint: this.addressHint.trim() || null }).subscribe({
      next: item => {
        this.busy = false; this.incident = item; this.incidentId = item.id;
        this.toastr.success('Uygulama içi kayıt oluşturuldu. Acil durumda 112’yi arayın.');
        if (this.auth.session()?.role === 'Admin') this.loadQueues();
        this.changeDetector.markForCheck();
      },
      error: () => { this.busy = false; this.creationUncertain = true; this.changeDetector.markForCheck(); }
    });
  }
  loadIncident(): void {
    const id = this.incidentId.trim();
    if (!id || this.busy) return;
    this.busy = true; this.incident = null;
    this.api.incident(id).subscribe({
      next: item => { this.incident = item; this.busy = false; this.changeDetector.markForCheck(); },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }
  incidentChanged(): void {
    this.loadQueues();
    this.fleet?.load();
  }
  loadQueues(): void {
    const selectedId = this.selected?.id;
    this.selected = null;
    this.loading = true; this.failed = false; this.open = []; this.mine = [];
    this.api.openIncidents().subscribe({
      next: items => {
        this.open = items;
        this.api.myIncidents().subscribe({
          next: mine => {
            this.mine = mine;
            if (selectedId) this.selected = mine.find(item => item.id === selectedId) ?? null;
            this.loading = false; this.changeDetector.markForCheck();
          },
          error: () => { this.selected = null; this.loading = false; this.failed = true; this.changeDetector.markForCheck(); }
        });
      },
      error: () => { this.selected = null; this.loading = false; this.failed = true; this.changeDetector.markForCheck(); }
    });
  }
  claim(item: EmergencyIncident): void {
    if (this.busy) return;
    this.busy = true;
    this.api.claim(item.id).subscribe({
      next: () => { this.busy = false; this.toastr.success('Kayıt üstlenildi.'); this.loadQueues(); },
      error: () => { this.busy = false; this.loadQueues(); }
    });
  }
  async dispatch(item: EmergencyIncident): Promise<void> {
    const result = await Swal.fire({ title: 'Uygulamada ambulans atansın mı?',
      text: 'Son iki dakikada konum bildiren müsait araçlar arasından kuş uçuşu en yakını seçilir. Bu işlem 112 entegrasyonu değildir ve gerçek sevki garanti etmez.',
      icon: 'warning', showCancelButton: true, confirmButtonText: 'Ata', cancelButtonText: 'Vazgeç' });
    if (!result.isConfirmed || this.busy) return;
    this.busy = true;
    this.api.dispatch(item.id).subscribe({
      next: result => {
        this.busy = false;
        this.selected = result.incident;
        this.toastr.success(`Uygulamada ${result.ambulance.name} atandı.`);
        this.loadQueues();
      },
      error: () => { this.busy = false; this.loadQueues(); }
    });
  }
}
