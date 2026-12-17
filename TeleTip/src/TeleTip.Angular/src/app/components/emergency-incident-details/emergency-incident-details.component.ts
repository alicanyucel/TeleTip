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
import { EmergencyCapsuleIssueComponent } from '../emergency-capsule-issue/emergency-capsule-issue.component';

@Component({
  selector: 'app-emergency-incident-details',
  imports: [DatePipe, FormsModule, SearchPipe, PaginatePipe, SearchBoxComponent, EmergencyRouteMapComponent, EmergencyCapsuleIssueComponent],
  styles: [`
    .incident-card { display: grid; gap: 1rem; border-radius: 12px; }
    .incident-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start; gap: .75rem; padding-bottom: .75rem; border-bottom: 1px solid var(--border); }
    .incident-head h3 { margin: 0 0 .25rem; font-size: 1.15rem; }
    .incident-id { font-family: monospace; font-size: .85rem; color: var(--muted); }
    .incident-disclaimer { display: inline-flex; align-items: center; gap: .4rem; padding: .25rem .65rem; border-radius: 999px; font-size: .78rem; font-weight: 600; background: var(--notice-bg); color: var(--notice-border); border: 1px solid var(--notice-border); }
    .history-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 290px), 1fr)); gap: 1rem; margin-top: .5rem; }
    .history-panel { min-width: 0; display: grid; gap: .65rem; align-content: start; padding: 1rem; border-radius: 10px; background: var(--page-bg); border: 1px solid var(--border); }
    .history-panel h4 { margin: 0; display: flex; align-items: center; gap: .45rem; font-size: 1rem; }
    .timeline-item { display: grid; gap: .25rem; padding: .65rem .8rem; border-radius: 8px; background: var(--surface); border: 1px solid var(--border); border-left: 3px solid var(--accent); }
    .timeline-top { display: flex; justify-content: space-between; align-items: center; gap: .5rem; font-size: .82rem; }
    .source-tag { padding: .15rem .5rem; border-radius: 999px; font-size: .75rem; font-weight: 700; background: color-mix(in srgb, var(--accent) 12%, var(--surface)); color: var(--accent); }
    .timeline-body { font-size: .9rem; font-weight: 500; overflow-wrap: anywhere; }
    .profile-box { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: .65rem; padding: .9rem; border-radius: 10px; background: var(--page-bg); border: 1px solid var(--border); }
  `],
  template: `
    <section class="card incident-card">
      <div class="incident-head">
        <div>
          <h3><i class="fa-solid fa-kit-medical" aria-hidden="true"></i> Olay Ayrıntıları</h3>
          <div class="incident-id">Kayıt No: {{ incident.id }}</div>
        </div>
        <span class="incident-disclaimer"><i class="fa-solid fa-circle-info" aria-hidden="true"></i> 112'ye bildirim değildir</span>
      </div>

      <app-emergency-route-map [incident]="incident" />

      <div class="toolbar">
        <button type="button" [disabled]="busy || loading" (click)="loadHistory()">
          <i class="fa-solid fa-clock-rotate-left" aria-hidden="true"></i> Olay ve konum geçmişini getir
        </button>
        @if (incident.status < 4) {
          <button type="button" [disabled]="busy" (click)="changeStatus(5)">
            <i class="fa-solid fa-xmark" aria-hidden="true"></i> {{ incident.ambulanceId ? 'Olayı ve görevi iptal et' : 'Kaydı iptal et' }}
          </button>
        }
        @if (auth.session()?.role === 'Admin' && incident.status === 2 && incident.ambulanceId) {
          <button type="button" [disabled]="busy" (click)="cancelAssignment()">
            <i class="fa-solid fa-truck-medical" aria-hidden="true"></i> Yalnızca ambulans görevini iptal et
          </button>
        }
        @if (auth.session()?.role !== 'Patient' && incident.status === 2) {
          <button type="button" [disabled]="busy" (click)="changeStatus(3)">
            <i class="fa-solid fa-flag-checkered" aria-hidden="true"></i> Varışı kaydet
          </button>
        }
        @if (auth.session()?.role !== 'Patient' && incident.status === 3) {
          <button type="button" [disabled]="busy" (click)="changeStatus(4)">
            <i class="fa-solid fa-check" aria-hidden="true"></i> Kaydı tamamla
          </button>
        }
      </div>
      @if (auth.session()?.role === 'Patient' && incident.status < 4) {
        <app-emergency-capsule-issue [incidentId]="incident.id" [incidentOpen]="incident.status < 4" />
        <form class="form-card" #locationForm="ngForm" (ngSubmit)="locationForm.valid && updateLocation()">
          <h4>Konumu güncelle</h4>
          <label>Enlem<input type="number" step="any" name="latitude" [(ngModel)]="latitude" min="-90" max="90" required></label>
          <label>Boylam<input type="number" step="any" name="longitude" [(ngModel)]="longitude" min="-180" max="180" required></label>
          <label>Hassasiyet (metre, isteğe bağlı)<input type="number" step="any" name="accuracy" [(ngModel)]="accuracy" min="0"></label>
          <button type="submit" [disabled]="busy || locationForm.invalid">Konumu kaydet</button>
        </form>
      }
      @if (auth.session()?.role === 'Doctor' || auth.session()?.role === 'Admin') {
        <div class="toolbar">
          <button type="button" [disabled]="busy" (click)="loadProfile()">Paylaşıma açık acil profili getir</button>
          @if (incident.status < 4) {
            <button type="button" [disabled]="busy" (click)="acknowledge()">Görevi aldığımı kaydet</button>
            <button type="button" [disabled]="busy" (click)="escalate()">Eskalasyon kaydet</button>
          }
        </div>
        @if (profile; as item) {
          <div class="profile-box">
            <div><small class="muted">Hasta</small><div><strong>{{ item.firstName }} {{ item.lastName }}</strong></div></div>
            <div><small class="muted">Alerjiler</small><div>{{ item.allergies || 'Belirtilmemiş' }}</div></div>
            <div><small class="muted">İlaçlar</small><div>{{ item.medications || 'Belirtilmemiş' }}</div></div>
            <div><small class="muted">Sağlık durumu</small><div>{{ item.conditions || 'Belirtilmemiş' }}</div></div>
            <div><small class="muted">Acil durum yakını</small><div>{{ item.emergencyContactName || 'Belirtilmemiş' }} · {{ item.emergencyContactPhone || 'Belirtilmemiş' }}</div></div>
          </div>
        }
      }
      @if (loading) { <p class="muted">Geçmiş yükleniyor…</p> }
      @if (historyFailed) { <p role="alert">Geçmiş yüklenemedi. Tekrar deneyin.</p> }
      @if (historyLoaded) {
        <div class="history-grid">
          <section class="history-panel">
            <h4><i class="fa-solid fa-location-dot" aria-hidden="true"></i> Konum geçmişi</h4>
            <app-search-box label="Konum geçmişinde ara" [(query)]="locationQuery" [(page)]="locationPage" [paginate]="true" [pageSize]="historyPageSize"
              [count]="(locations | search:locationQuery:['latitude', 'longitude', 'createdAt']).length" />
            @if (locations.length === 0) { <p class="muted">Konum kaydı yok.</p> }
            @for (item of (locations | search:locationQuery:['latitude', 'longitude', 'createdAt'] | paginate:locationPage:true:historyPageSize); track item.id) {
              <article class="timeline-item">
                <div class="timeline-top">
                  <span class="source-tag">{{ item.source === 0 ? 'Hasta' : 'Ambulans' }}</span>
                  <time class="muted">{{ item.createdAt | date:'dd.MM.yyyy HH:mm:ss' }}</time>
                </div>
                <div class="timeline-body">{{ item.latitude }}, {{ item.longitude }}</div>
              </article>
            }
          </section>

          <section class="history-panel">
            <h4><i class="fa-solid fa-list-ul" aria-hidden="true"></i> İşlem geçmişi</h4>
            <app-search-box label="İşlem geçmişinde ara" [(query)]="eventQuery" [(page)]="eventPage" [paginate]="true" [pageSize]="historyPageSize"
              [count]="(events | search:eventQuery:['displayDetails', 'createdAt']).length" />
            @if (events.length === 0) { <p class="muted">İşlem kaydı yok.</p> }
            @for (item of (events | search:eventQuery:['displayDetails', 'createdAt'] | paginate:eventPage:true:historyPageSize); track item.id) {
              <article class="timeline-item">
                <div class="timeline-top">
                  <span class="source-tag">Olay</span>
                  <time class="muted">{{ item.createdAt | date:'dd.MM.yyyy HH:mm:ss' }}</time>
                </div>
                <div class="timeline-body">{{ item.displayDetails }}</div>
              </article>
            }
          </section>
        </div>
      }
    </section>
  `
})
export class EmergencyIncidentDetailsComponent implements OnChanges {
  @Input({ required: true }) incident!: EmergencyIncident;
  @Output() changed = new EventEmitter<void>();
  readonly historyPageSize = 5;
  latitude: number | null = null;
  longitude: number | null = null;
  accuracy: number | null = null;
  locations: EmergencyLocationHistory[] = [];
  events: (EmergencyEvent & { displayDetails: string })[] = [];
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
        if (this.revision === revision) {
          this.locations = value.locations;
          this.events = value.events.map(event => ({ ...event, displayDetails: this.eventDetails(event) }));
          this.historyLoaded = true;
        }
        this.changeDetector.markForCheck();
      },
      error: () => { this.loading = false; if (this.revision === revision) this.historyFailed = true; this.changeDetector.markForCheck(); }
    });
  }
  private eventDetails(event: EmergencyEvent): string {
    const details = event.details;
    if (!details) {
      return [
        'Acil kayıt oluşturuldu.', 'Kayıt operatör tarafından üstlenildi.', 'Ambulans atandı.',
        'Hasta konumu güncellendi.', 'Ambulans konumu güncellendi.', 'Ambulans durumu değiştirildi.',
        'Kayıt durumu değiştirildi.', 'Operatör görevi aldığını bildirdi.', 'Ambulans görevi aldığını bildirdi.',
        'Eskalasyon kaydedildi.', 'Acil durum profiline erişildi.', 'Uygulama içi devir bilgileri paylaşıldı.',
        'Tek kullanımlık acil durum devir bağlantısı oluşturuldu.', 'Tek kullanımlık acil durum devir bağlantısı kullanıldı.',
        'Ambulans görevi iptal edildi.'
      ][event.type] ?? `Bilinmeyen olay türü: ${event.type}`;
    }
    if (event.type === 9) return details;

    const fixed: Record<string, string> = {
      'Administrator created an incident for their own patient profile.': 'Yönetici kendi hasta profili için acil kayıt oluşturdu.',
      'Patient pressed the panic button.': 'Hasta acil durum butonuna bastı.',
      'Operator claimed the emergency incident.': 'Operatör acil kaydı üstlendi.',
      'Patient location updated.': 'Hasta konumu güncellendi.',
      'Ambulance device location updated.': 'Ambulans cihazının konumu güncellendi.',
      'Ambulance location updated.': 'Ambulans konumu güncellendi.',
      'Incident assignment acknowledged.': 'Görevin alındığı bildirildi.',
      'Operator accessed the consented emergency profile.': 'Operatör, paylaşım izni verilen acil durum profiline erişti.',
      'Operator accessed the consented emergency profile through the handoff report.': 'Operatör, devir raporunda paylaşım izni verilen acil durum profiline erişti.',
      'Assigned operator explicitly confirmed sharing a minimal emergency handoff with authenticated in-app incident participants.': 'Atanan operatör, gerekli acil durum devir bilgilerinin uygulamadaki yetkili katılımcılarla paylaşılmasını onayladı.',
      'A single-use emergency handoff capsule was redeemed; no token or profile values were recorded.': 'Tek kullanımlık acil durum devir bağlantısı kullanıldı; anahtar veya profil bilgileri kaydedilmedi.'
    };
    if (Object.prototype.hasOwnProperty.call(fixed, details)) return fixed[details];

    const dispatch = /^Ambulance (.+) dispatched; route: (.+)$/.exec(details);
    if (dispatch) return `${dispatch[1]} plakalı ambulans atandı; rota: ${dispatch[2]}`;
    const cancellation = /^Ambulance assignment cancelled: (.+)\. Incident remains open\.$/.exec(details);
    if (cancellation) return `Ambulans görevi iptal edildi: ${cancellation[1]}. Kayıt açık kalıyor.`;
    const capsule = /^Patient explicitly issued a one-time emergency handoff capsule expiring at (.+)\.$/.exec(details);
    if (capsule) return `Hasta, geçerlilik süresi ${capsule[1]} tarihinde dolan tek kullanımlık acil durum devir bağlantısı oluşturdu.`;

    const incidentStates: Record<string, string> = {
      Requested: 'bekliyor', OperatorAssigned: 'operatör üstlendi', Dispatched: 'ambulans atandı',
      Arrived: 'varış kaydedildi', Completed: 'tamamlandı', Cancelled: 'iptal edildi'
    };
    const status = /^Incident status changed from (\w+) to (\w+)\.$/.exec(details);
    if (status && Object.prototype.hasOwnProperty.call(incidentStates, status[1]) &&
        Object.prototype.hasOwnProperty.call(incidentStates, status[2])) {
      return `Kayıt durumu "${incidentStates[status[1]]}" durumundan "${incidentStates[status[2]]}" durumuna değiştirildi.`;
    }
    const ambulanceStates: Record<string, string> = {
      Available: 'müsait', Dispatched: 'görevde', OnScene: 'olay yerinde', Returning: 'dönüşte', Offline: 'çevrim dışı'
    };
    const ambulanceStatus = /^Ambulance status changed to (\w+)\.$/.exec(details);
    if (ambulanceStatus && Object.prototype.hasOwnProperty.call(ambulanceStates, ambulanceStatus[1])) {
      return `Ambulans durumu "${ambulanceStates[ambulanceStatus[1]]}" olarak değiştirildi.`;
    }
    return details;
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
    const text = status === 5 && this.incident.ambulanceId
      ? 'Olay kapatılır ve ambulans dönüşte işaretlenir. Gerçek ekiple ayrıca iletişim kurun; bu işlem 112 bildirimi değildir.'
      : 'Bu işlem yalnızca uygulama içindeki durumu değiştirir.';
    const result = await Swal.fire({ title: `${label}?`, text,
      icon: 'warning', showCancelButton: true, confirmButtonText: label, cancelButtonText: 'Vazgeç' });
    if (!result.isConfirmed || this.busy || this.revision !== revision) return;
    this.busy = true;
    this.api.updateIncidentStatus(id, status).subscribe({
      next: () => { this.busy = false; this.toastr.success('Uygulama içi durum güncellendi.'); this.changed.emit(); this.changeDetector.markForCheck(); },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }
  async cancelAssignment(): Promise<void> {
    const id = this.incident.id;
    const revision = this.revision;
    const result = await Swal.fire({
      title: 'Yalnızca ambulans görevi iptal edilsin mi?',
      text: 'Olay açık kalır, ambulans dönüşte işaretlenir. Gerçek ekiple ayrıca iletişim kurun; bu işlem 112 bildirimi değildir.',
      icon: 'warning', showCancelButton: true, confirmButtonText: 'Görevi iptal et', cancelButtonText: 'Vazgeç'
    });
    if (!result.isConfirmed || this.busy || this.revision !== revision) return;
    this.busy = true;
    this.api.cancelAmbulanceAssignment(id).subscribe({
      next: () => { this.busy = false; this.toastr.success('Ambulans görevi iptal edildi; olay açık kaldı.'); this.changed.emit(); this.changeDetector.markForCheck(); },
      error: () => { this.busy = false; this.toastr.error('Görev durumu doğrulanamadı. Tekrar denemeden önce kayıtları kontrol edin.'); this.changed.emit(); this.changeDetector.markForCheck(); }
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
