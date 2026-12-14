import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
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
  template: `
    <a routerLink="/dashboard">← Genel bakış</a>
    <h1>Acil durum</h1>
    <p role="alert"><strong>Gerçek acil durumda 112'yi arayın.</strong> Bu ekran 112'ye bağlı değildir ve acil hizmetlerin yerine geçmez.</p>
    <section class="card" style="margin: 1rem 0;">
      <div class="toolbar" style="margin: 0; justify-content: space-between;">
        <div>
          <strong>Canlı Ambulans Takip Demosu</strong>
          <div class="muted">Ambulansın rota boyunca ilerleyişini, kalan km ve dakikayı canlı olarak izleyin.</div>
        </div>
        <button type="button" class="primary" (click)="demoActive = !demoActive">
          <i class="fa-solid" [class.fa-play]="!demoActive" [class.fa-xmark]="demoActive" aria-hidden="true"></i>
          {{ demoActive ? 'Demoyu kapat' : 'Canlı Ambulans Demosunu Başlat' }}
        </button>
      </div>
      @if (demoActive) {
        <app-emergency-route-map [incident]="demoIncident" [demoMode]="true" />
      }
    </section>
    @if (auth.session()?.role === 'Patient' || auth.session()?.role === 'Admin') {
      <section class="form-card">
        <h2>Uygulama içi acil kayıt</h2>
        <p>Bu kayıt resmi acil çağrı veya ambulans sevki değildir.</p>
        @if (auth.session()?.role === 'Admin') {
          <p>Kayıt yönetici hesabınıza bağlı kendi hasta profiliniz adına oluşturulur.</p>
        }
        <form #incidentForm="ngForm" (ngSubmit)="incidentForm.valid && create()">
          <label>Enlem<input type="number" step="any" name="latitude" [(ngModel)]="latitude" min="-90" max="90" required></label>
          <label>Boylam<input type="number" step="any" name="longitude" [(ngModel)]="longitude" min="-180" max="180" required></label>
          <label>Adres tarifi<input name="address" [(ngModel)]="addressHint" maxlength="500"></label>
          <button type="submit" [disabled]="busy || incidentForm.invalid">Uygulama içi kayıt oluştur</button>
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
      <h2>Bekleyen kayıtlar</h2>
      <p>Bu listeler sayfalıdır; filtreler diğer kayıtları gizleyebilir. Tüm sayfaları ve filtreleri kontrol edin.</p>
      <app-search-box label="Bekleyen kayıtlarda ara" [(query)]="openQuery" [(page)]="openPage" [paginate]="true"
        [count]="(open | search:openQuery:['id', 'addressHint']).length" />
      @if (!loading && !failed && open.length === 0) { <p>Bekleyen kayıt bulunamadı.</p> }
      @for (item of (open | search:openQuery:['id', 'addressHint'] | paginate:openPage); track item.id) {
        <article class="card">
          <p>Numara: {{ item.id }} · {{ status(item.status) }}</p>
          <p>Konum: {{ item.latitude }}, {{ item.longitude }} · {{ item.addressHint || 'Adres tarifi yok' }}</p>
          <time>{{ item.createdAt | date:'dd.MM.yyyy HH:mm' }}</time>
          <button type="button" [disabled]="busy" (click)="claim(item)">Kaydı üstlen</button>
        </article>
      }
      @if (selected; as item) {
        <app-emergency-incident-details [incident]="item" (changed)="loadQueues()" />
      }
      <h2>Üstlendiğim kayıtlar</h2>
      <app-search-box label="Üstlenilen kayıtlarda ara" [(query)]="mineQuery" [(page)]="minePage" [paginate]="true"
        [count]="(mine | search:mineQuery:['id', 'addressHint']).length" />
      @if (!loading && !failed && mine.length === 0) { <p>Üstlenilmiş kayıt bulunamadı.</p> }
      @for (item of (mine | search:mineQuery:['id', 'addressHint'] | paginate:minePage); track item.id) {
        <article class="card">
          <p>Numara: {{ item.id }} · {{ status(item.status) }}</p>
          <p>Konum: {{ item.latitude }}, {{ item.longitude }} · {{ item.addressHint || 'Adres tarifi yok' }}</p>
          <button type="button" [disabled]="busy" (click)="selected = item">Ayrıntılar</button>
          @if (item.status === 1) {
            <button type="button" [disabled]="busy" (click)="dispatch(item)">En yakın uygun ambulansı ata</button>
          }
        </article>
      }
      <app-emergency-fleet (assigned)="selected = $event; loadQueues()" />
    }
  `
})
export class EmergencyComponent implements OnInit {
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
