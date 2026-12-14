import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, EventEmitter, Input, OnChanges, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import { forkJoin } from 'rxjs';
import Swal from 'sweetalert2';
import { AuthService } from '../../services/auth.service';
import { EmergencyEvent, EmergencyIncident, EmergencyLocationHistory, EmergencyPatientProfile, EmergencyService } from '../../services/emergency.service';
import { SearchPipe } from '../../pipe/search.pipe';
import { PaginatePipe } from '../../pipe/paginate.pipe';
import { SearchBoxComponent } from '../search-box/search-box.component';
import { EmergencyRouteMapComponent } from '../emergency-route-map/emergency-route-map.component';

@Component({
  selector: 'app-emergency-incident-details',
  imports: [DatePipe, FormsModule, SearchPipe, PaginatePipe, SearchBoxComponent, EmergencyRouteMapComponent],
  template: `
    <section class="card">
      <h3>Olay ayrıntıları: {{ incident.id }}</h3>
      <p>112'ye bildirim değildir.</p>
      <app-emergency-route-map [incident]="incident" />
      <div class="toolbar">
        <button type="button" [disabled]="busy || loading" (click)="loadHistory()">Olay ve konum geçmişini getir</button>
        @if (incident.status < 4) {
          <button type="button" [disabled]="busy" (click)="changeStatus(5)">Kaydı iptal et</button>
        }
        @if (auth.session()?.role !== 'Patient' && incident.status === 2) {
          <button type="button" [disabled]="busy" (click)="changeStatus(3)">Varışı kaydet</button>
        }
        @if (auth.session()?.role !== 'Patient' && incident.status === 3) {
          <button type="button" [disabled]="busy" (click)="changeStatus(4)">Kaydı tamamla</button>
        }
      </div>
      @if (auth.session()?.role === 'Patient' && incident.status < 4) {
        <form class="form-card" #locationForm="ngForm" (ngSubmit)="locationForm.valid && updateLocation()">
          <h4>Konumu güncelle</h4>
          <label>Enlem<input type="number" step="any" name="latitude" [(ngModel)]="latitude" min="-90" max="90" required></label>
          <label>Boylam<input type="number" step="any" name="longitude" [(ngModel)]="longitude" min="-180" max="180" required></label>
          <label>Hassasiyet (metre, isteğe bağlı)<input type="number" step="any" name="accuracy" [(ngModel)]="accuracy" min="0"></label>
          <button type="submit" [disabled]="busy || locationForm.invalid">Konumu kaydet</button>
        </form>
      }
      @if (auth.session()?.role === 'Doctor') {
        <div class="toolbar">
          <button type="button" [disabled]="busy" (click)="loadProfile()">Paylaşıma açık acil profili getir</button>
          @if (incident.status < 4) {
            <button type="button" [disabled]="busy" (click)="acknowledge()">Görevi aldığımı kaydet</button>
            <button type="button" [disabled]="busy" (click)="escalate()">Eskalasyon kaydet</button>
          }
        </div>
        @if (profile; as item) {
          <div>
            <p>{{ item.firstName }} {{ item.lastName }}</p>
            <p>Alerjiler: {{ item.allergies || 'Belirtilmemiş' }}</p>
            <p>İlaçlar: {{ item.medications || 'Belirtilmemiş' }}</p>
            <p>Sağlık durumu: {{ item.conditions || 'Belirtilmemiş' }}</p>
            <p>Acil durum yakını: {{ item.emergencyContactName || 'Belirtilmemiş' }} · {{ item.emergencyContactPhone || 'Belirtilmemiş' }}</p>
          </div>
        }
      }
      @if (loading) { <p>Geçmiş yükleniyor…</p> }
      @if (historyFailed) { <p role="alert">Geçmiş yüklenemedi. Tekrar deneyin.</p> }
      @if (historyLoaded) {
        <h4>Konum geçmişi</h4>
        <app-search-box label="Konum geçmişinde ara" [(query)]="locationQuery" [(page)]="locationPage" [paginate]="true"
          [count]="(locations | search:locationQuery:['latitude', 'longitude', 'createdAt']).length" />
        @if (locations.length === 0) { <p>Konum kaydı yok.</p> }
        @for (item of (locations | search:locationQuery:['latitude', 'longitude', 'createdAt'] | paginate:locationPage); track item.id) {
          <p>{{ item.source === 0 ? 'Hasta' : 'Ambulans' }}: {{ item.latitude }}, {{ item.longitude }} · {{ item.createdAt | date:'dd.MM.yyyy HH:mm:ss' }}</p>
        }
        <h4>İşlem geçmişi</h4>
        <app-search-box label="İşlem geçmişinde ara" [(query)]="eventQuery" [(page)]="eventPage" [paginate]="true"
          [count]="(events | search:eventQuery:['details', 'createdAt']).length" />
        @if (events.length === 0) { <p>İşlem kaydı yok.</p> }
        @for (item of (events | search:eventQuery:['details', 'createdAt'] | paginate:eventPage); track item.id) {
          <p>{{ item.createdAt | date:'dd.MM.yyyy HH:mm:ss' }} · {{ item.details || 'Olay türü: ' + item.type }}</p>
        }
      }
    </section>
  `
})
export class EmergencyIncidentDetailsComponent implements OnChanges {
  @Input({ required: true }) incident!: EmergencyIncident;
  @Output() changed = new EventEmitter<void>();
  latitude: number | null = null;
  longitude: number | null = null;
  accuracy: number | null = null;
  locations: EmergencyLocationHistory[] = [];
  events: EmergencyEvent[] = [];
  locationQuery = '';
  locationPage = 1;
  eventQuery = '';
  eventPage = 1;
  profile: EmergencyPatientProfile | null = null;
  busy = false;
  loading = false;
  historyLoaded = false;
  historyFailed = false;
  private revision = 0;

  constructor(
    public readonly auth: AuthService,
    private readonly api: EmergencyService,
    private readonly toastr: ToastrService,
    private readonly changeDetector: ChangeDetectorRef,
  ) {}

  ngOnChanges(): void {
    this.revision++;
    this.locations = []; this.events = []; this.profile = null;
    this.historyLoaded = false; this.historyFailed = false;
  }
  loadHistory(): void {
    if (this.loading) return;
    this.loading = true; this.historyLoaded = false; this.historyFailed = false;
    const id = this.incident.id;
    const revision = this.revision;
    forkJoin({ locations: this.api.locations(id), events: this.api.events(id) }).subscribe({
      next: value => {
        this.loading = false;
        if (this.revision === revision) { this.locations = value.locations; this.events = value.events; this.historyLoaded = true; }
        this.changeDetector.markForCheck();
      },
      error: () => { this.loading = false; if (this.revision === revision) this.historyFailed = true; this.changeDetector.markForCheck(); }
    });
  }
  updateLocation(): void {
    const { latitude, longitude, accuracy } = this;
    if (this.busy) return;
    if (latitude === null || longitude === null || !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
        latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180 ||
        (accuracy !== null && (!Number.isFinite(accuracy) || accuracy < 0))) {
      this.toastr.error('Geçerli konum ve hassasiyet girin.');
      return;
    }
    this.busy = true;
    this.api.updateLocation(this.incident.id, { latitude, longitude, accuracyMeters: accuracy }).subscribe({
      next: () => { this.busy = false; this.toastr.success('Uygulamadaki konum kaydedildi.'); this.changed.emit(); this.changeDetector.markForCheck(); },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }
  async changeStatus(status: 3 | 4 | 5): Promise<void> {
    const id = this.incident.id;
    const revision = this.revision;
    const label = status === 3 ? 'Varış kaydı oluştur' : status === 4 ? 'Kaydı tamamla' : 'Kaydı iptal et';
    const result = await Swal.fire({ title: `${label}?`, text: 'Bu işlem yalnızca uygulama içindeki durumu değiştirir.',
      icon: 'warning', showCancelButton: true, confirmButtonText: label, cancelButtonText: 'Vazgeç' });
    if (!result.isConfirmed || this.busy || this.revision !== revision) return;
    this.busy = true;
    this.api.updateIncidentStatus(id, status).subscribe({
      next: () => { this.busy = false; this.toastr.success('Uygulama içi durum güncellendi.'); this.changed.emit(); this.changeDetector.markForCheck(); },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }
  loadProfile(): void {
    if (this.busy) return;
    this.busy = true; this.profile = null;
    const id = this.incident.id;
    const revision = this.revision;
    this.api.patientEmergencyProfile(id).subscribe({
      next: profile => { this.busy = false; if (this.revision === revision) this.profile = profile; this.changeDetector.markForCheck(); },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }
  acknowledge(): void {
    if (this.busy) return;
    this.busy = true;
    this.api.acknowledge(this.incident.id).subscribe({
      next: () => { this.busy = false; this.toastr.success('Görev alındı kaydedildi.'); this.changeDetector.markForCheck(); },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }
  async escalate(): Promise<void> {
    const id = this.incident.id;
    const revision = this.revision;
    const result = await Swal.fire({ title: 'Eskalasyon gerekçesi', input: 'textarea',
      inputAttributes: { maxlength: '500' }, showCancelButton: true, confirmButtonText: 'Kaydet', cancelButtonText: 'Vazgeç' });
    if (!result.isConfirmed || this.busy || this.revision !== revision) return;
    const reason = typeof result.value === 'string' ? result.value.trim() : '';
    if (!reason || reason.length > 500) { this.toastr.error('1–500 karakterlik gerekçe girin.'); return; }
    this.busy = true;
    this.api.escalate(id, reason).subscribe({
      next: () => { this.busy = false; this.toastr.success('Eskalasyon uygulama içinde kaydedildi.'); this.changeDetector.markForCheck(); },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }
}
