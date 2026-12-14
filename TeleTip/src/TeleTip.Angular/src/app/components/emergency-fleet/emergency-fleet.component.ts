import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, EventEmitter, OnInit, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import { forkJoin, Observable, of, switchMap } from 'rxjs';
import Swal from 'sweetalert2';
import { AuthService } from '../../services/auth.service';
import { EmergencyAmbulance, EmergencyService } from '../../services/emergency.service';
import { SearchPipe } from '../../pipe/search.pipe';
import { PaginatePipe } from '../../pipe/paginate.pipe';
import { SearchBoxComponent } from '../search-box/search-box.component';
import { EmergencyIncident } from '../../services/emergency.service';
import { EmergencyRouteMapComponent } from '../emergency-route-map/emergency-route-map.component';

@Component({
  selector: 'app-emergency-fleet',
  imports: [DatePipe, FormsModule, SearchPipe, PaginatePipe, SearchBoxComponent, EmergencyRouteMapComponent],
  styles: [`
    .fleet-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(290px, 1fr)); gap: 1rem; margin: 1rem 0; }
    .fleet-card { display: grid; gap: .55rem; align-content: start; border-radius: 12px; }
    .fleet-head { display: flex; justify-content: space-between; align-items: center; gap: .5rem; }
    .fleet-badge { padding: .2rem .6rem; border-radius: 999px; font-size: .78rem; font-weight: 700; background: color-mix(in srgb, var(--accent) 12%, var(--surface)); color: var(--accent); }
    .fleet-badge.offline { background: var(--page-bg); color: var(--muted); border: 1px solid var(--border); }
    .fleet-card p { margin: 0; font-size: .9rem; color: var(--muted); }
    .card-actions { display: flex; flex-wrap: wrap; gap: .5rem; margin-top: .35rem; }
  `],
  template: `
    <section>
      <h2><i class="fa-solid fa-truck-medical" aria-hidden="true"></i> Ambulans filosu</h2>
      <p>Bu liste elle yenilenir; çevrimiçi ve çevrimdışı tüm araçları gösterir.</p>
      <div class="toolbar">
        <button type="button" [disabled]="loading || busy" (click)="load()">
          <i class="fa-solid fa-rotate-right" aria-hidden="true"></i> Filoyu yenile
        </button>
      </div>
      <app-search-box label="Filoda ara" [(query)]="query" [(page)]="searchPage" [paginate]="true"
        [count]="(items | search:query:['name', 'plateNumber']).length" />
      @if (loading) { <p>Filo yükleniyor…</p> }
      @if (failed) { <p role="alert">Filo yüklenemedi; önceki bilgileri güncel varsaymayın.</p> }
      @if (!loading && !failed && items.length === 0) { <p>Çevrimiçi araç bulunamadı.</p> }
      <div class="fleet-grid">
        @for (item of (items | search:query:['name', 'plateNumber'] | paginate:searchPage); track item.id) {
          <article class="card fleet-card">
            <div class="fleet-head">
              <strong>{{ item.name }} · {{ item.plateNumber }}</strong>
              <span class="fleet-badge" [class.offline]="item.status === 4">{{ labels[item.status] ?? item.status }}</span>
            </div>
            <p>Konum: {{ item.latitude }}, {{ item.longitude }} · {{ item.locationIsStale ? 'Konum eski' : 'Konum güncel' }}</p>
            <p>Son sinyal: {{ item.lastHeartbeatAt ? (item.lastHeartbeatAt | date:'dd.MM.yyyy HH:mm:ss') : 'Yok' }}</p>
            <p>Yetenekler: {{ item.capabilities.join(', ') || 'Belirtilmemiş' }}</p>
            <div class="card-actions">
              @if (item.status === 0) {
                <button type="button" class="primary" [disabled]="busy" (click)="assignToIncident(item)">
                  <i class="fa-solid fa-paper-plane" aria-hidden="true"></i> Olaya ata
                </button>
              }
              <button type="button" [disabled]="busy" (click)="track(item)">
                <i class="fa-solid fa-route" aria-hidden="true"></i> Takip et
              </button>
              <button type="button" [disabled]="busy" (click)="select(item)">
                <i class="fa-solid fa-sliders" aria-hidden="true"></i> Yönet
              </button>
            </div>
          </article>
        }
      </div>

      @if (trackedIncident; as inc) {
        <section class="card" style="margin: 1rem 0;">
          <div class="fleet-head">
            <h3><i class="fa-solid fa-location-crosshairs" aria-hidden="true"></i> Seçili Araç Takibi: {{ trackedName }}</h3>
            <button type="button" (click)="trackedIncident = null">Kapat</button>
          </div>
          <app-emergency-route-map [incident]="inc" />
        </section>
      }

      @if (selected; as item) {
        <section class="form-card">
          <div class="fleet-head">
            <h3>{{ item.name }} yönetimi</h3>
            <button type="button" (click)="selected = null">Kapat</button>
          </div>
          <form #locationForm="ngForm" (ngSubmit)="locationForm.valid && updateLocation()">
            <label>Enlem<input type="number" step="any" name="lat" [(ngModel)]="selectedLatitude" min="-90" max="90" required></label>
            <label>Boylam<input type="number" step="any" name="lon" [(ngModel)]="selectedLongitude" min="-180" max="180" required></label>
            <button type="submit" class="primary" [disabled]="busy || locationForm.invalid">
              <i class="fa-solid fa-location-dot" aria-hidden="true"></i> Konumu elle güncelle
            </button>
          </form>
          <div class="toolbar">
            @if (item.status === 0) {
              <button type="button" class="primary" [disabled]="busy" (click)="assignToIncident(item)">
                <i class="fa-solid fa-paper-plane" aria-hidden="true"></i> Olaya ata
              </button>
            }
            <button type="button" [disabled]="busy" (click)="track(item)">
              <i class="fa-solid fa-route" aria-hidden="true"></i> Haritada takip et
            </button>
            <button type="button" [disabled]="busy" (click)="setStatus(0)">
              <i class="fa-solid fa-check" aria-hidden="true"></i> Müsait yap
            </button>
            <button type="button" [disabled]="busy" (click)="setStatus(4)">
              <i class="fa-solid fa-power-off" aria-hidden="true"></i> Çevrimdışı yap
            </button>
          </div>
          @if (auth.session()?.role === 'Doctor' || auth.session()?.role === 'Admin') {
            <form (ngSubmit)="saveAvailability()">
              <label>Yetenekler (virgülle ayırın)<input name="capabilities" [(ngModel)]="capabilities"></label>
              <label class="checkbox"><input type="checkbox" name="available" [(ngModel)]="available"> Müsait</label>
              <button type="submit" class="primary" [disabled]="busy">Müsaitlik ve yetenekleri kaydet</button>
            </form>
          }
        </section>
      }

      <form class="form-card" #createForm="ngForm" (ngSubmit)="createForm.valid && create()">
        <h3>Araç kaydet</h3>
        <label>Araç adı<input name="name" [(ngModel)]="name" required></label>
        <label>Plaka<input name="plate" [(ngModel)]="plateNumber" required></label>
        <label>Enlem<input type="number" step="any" name="latitude" [(ngModel)]="latitude" min="-90" max="90" required></label>
        <label>Boylam<input type="number" step="any" name="longitude" [(ngModel)]="longitude" min="-180" max="180" required></label>
        <button type="submit" class="primary" [disabled]="busy || createForm.invalid">
          <i class="fa-solid fa-plus" aria-hidden="true"></i> Kaydet
        </button>
      </form>
    </section>
  `
})
export class EmergencyFleetComponent implements OnInit {
  readonly labels = ['Müsait', 'Görevlendirildi', 'Olay yerinde', 'Dönüyor', 'Çevrimdışı'];
  items: EmergencyAmbulance[] = [];
  query = '';
  searchPage = 1;
  selected: EmergencyAmbulance | null = null;
  name = '';
  plateNumber = '';
  latitude: number | null = null;
  longitude: number | null = null;
  selectedLatitude: number | null = null;
  selectedLongitude: number | null = null;
  capabilities = '';
  available = false;
  loading = false;
  failed = false;
  busy = false;
  trackedIncident: EmergencyIncident | null = null;
  trackedName = '';
  @Output() assigned = new EventEmitter<EmergencyIncident>();

  constructor(
    public readonly auth: AuthService,
    private readonly api: EmergencyService,
    private readonly toastr: ToastrService,
    private readonly changeDetector: ChangeDetectorRef,
  ) {}
  ngOnInit(): void { this.load(); }
  assignToIncident(item: EmergencyAmbulance): void {
    if (this.busy) return;
    this.busy = true;
    forkJoin({ mine: this.api.myIncidents(), open: this.api.openIncidents() }).subscribe({
      next: async ({ mine, open }) => {
        this.busy = false;
        const candidates = [...mine.filter(inc => inc.status === 1), ...open.filter(inc => inc.status === 0)];
        if (candidates.length === 0) {
          this.toastr.info('Atanabilecek bekleyen veya üstlenilmiş bir acil olay bulunamadı.');
          this.changeDetector.markForCheck();
          return;
        }
        let target = candidates[0];
        if (candidates.length > 1) {
          const inputOptions: Record<string, string> = {};
          for (const inc of candidates) {
            inputOptions[inc.id] = `${inc.id.slice(0, 8)}… · ${inc.addressHint || `${inc.latitude}, ${inc.longitude}`} (${inc.status === 0 ? 'Bekliyor' : 'Üstlenildi'})`;
          }
          const pick = await Swal.fire({
            title: `${item.plateNumber} hangi olaya atansın?`,
            input: 'select',
            inputOptions,
            showCancelButton: true,
            confirmButtonText: 'Ata',
            cancelButtonText: 'Vazgeç'
          });
          if (!pick.isConfirmed || !pick.value) return;
          target = candidates.find(c => c.id === pick.value) ?? target;
        } else {
          const confirm = await Swal.fire({
            title: `${item.plateNumber} olaya atansın mı?`,
            text: `Olay: ${target.addressHint || `${target.latitude}, ${target.longitude}`}`,
            icon: 'question',
            showCancelButton: true,
            confirmButtonText: 'Ata',
            cancelButtonText: 'Vazgeç'
          });
          if (!confirm.isConfirmed) return;
        }

        this.busy = true;
        const claim$ = target.status === 0 ? this.api.claim(target.id) : of(target);
        claim$.pipe(switchMap(() => this.api.dispatch(target.id, item.id))).subscribe({
          next: res => {
            this.busy = false;
            this.toastr.success(`${item.name} (${item.plateNumber}) olaya atandı.`);
            this.trackedName = `${item.name} (${item.plateNumber})`;
            this.trackedIncident = res.incident;
            this.assigned.emit(res.incident);
            this.load();
          },
          error: () => {
            this.busy = false;
            this.changeDetector.markForCheck();
          }
        });
      },
      error: () => {
        this.busy = false;
        this.changeDetector.markForCheck();
      }
    });
  }
  track(item: EmergencyAmbulance): void {
    this.trackedName = `${item.name} (${item.plateNumber})`;
    this.api.myIncidents().subscribe({
      next: incidents => {
        const assigned = incidents.find(inc => inc.ambulanceId === item.id && inc.status < 4)
          ?? incidents.find(inc => inc.status < 4);
        this.trackedIncident = assigned
          ? { ...assigned, ambulanceId: item.id }
          : {
              id: 'fleet-preview-' + item.id,
              patientId: '',
              operatorId: null,
              latitude: item.latitude,
              longitude: item.longitude,
              accuracyMeters: null,
              addressHint: 'Araç güncel konumu',
              status: 2,
              ambulanceId: item.id,
              createdAt: item.updatedAt
            };
        this.changeDetector.markForCheck();
      },
      error: () => {
        this.trackedIncident = {
          id: 'fleet-preview-' + item.id,
          patientId: '',
          operatorId: null,
          latitude: item.latitude,
          longitude: item.longitude,
          accuracyMeters: null,
          addressHint: 'Araç güncel konumu',
          status: 2,
          ambulanceId: item.id,
          createdAt: item.updatedAt
        };
        this.changeDetector.markForCheck();
      }
    });
  }
  load(): void {
    this.loading = true; this.failed = false; this.items = [];
    this.api.ambulances().subscribe({
      next: items => {
        this.items = items;
        if (this.selected) this.selected = items.find(item => item.id === this.selected?.id) ?? null;
        this.loading = false; this.changeDetector.markForCheck();
      },
      error: () => { this.selected = null; this.loading = false; this.failed = true; this.changeDetector.markForCheck(); }
    });
  }
  select(item: EmergencyAmbulance): void {
    this.selected = item; this.selectedLatitude = item.latitude; this.selectedLongitude = item.longitude;
    this.capabilities = item.capabilities.join(', '); this.available = item.status === 0;
    this.changeDetector.markForCheck();
  }
  create(): void {
    const latitude = this.latitude, longitude = this.longitude;
    if (!this.name.trim() || !this.plateNumber.trim() || !this.validCoordinates(latitude, longitude)) {
      this.toastr.error('Araç adı, plaka ve geçerli konum girin.'); return;
    }
    if (latitude === null || longitude === null) return;
    this.run(this.api.createAmbulance({ name: this.name.trim(), plateNumber: this.plateNumber.trim(), latitude, longitude }), 'Araç kaydedildi.');
  }
  updateLocation(): void {
    const latitude = this.selectedLatitude, longitude = this.selectedLongitude;
    if (!this.selected || !this.validCoordinates(latitude, longitude) || latitude === null || longitude === null) {
      this.toastr.error('Geçerli konum girin.'); return;
    }
    this.run(this.api.updateAmbulanceLocation(this.selected.id, { latitude, longitude, accuracyMeters: null }), 'Konum güncellendi.');
  }
  async setStatus(status: 0 | 4): Promise<void> {
    if (!this.selected) return;
    const id = this.selected.id;
    const result = await Swal.fire({ title: status === 0 ? 'Araç müsait yapılsın mı?' : 'Araç çevrimdışı yapılsın mı?',
      icon: 'warning', showCancelButton: true, confirmButtonText: 'Onayla', cancelButtonText: 'Vazgeç' });
    if (result.isConfirmed && !this.busy) this.run(this.api.updateAmbulanceStatus(id, status), 'Araç durumu güncellendi.');
  }
  async saveAvailability(): Promise<void> {
    if (!this.selected || this.busy) return;
    const values = this.capabilities.split(',').map(value => value.trim()).filter(Boolean);
    if (values.length > 30 || values.some(value => value.length > 50)) {
      this.toastr.error('En fazla 30 yetenek ve her biri için en fazla 50 karakter girin.');
      return;
    }
    const id = this.selected.id;
    const available = this.available;
    const result = await Swal.fire({
      title: 'Araç müsaitliği güncellensin mi?',
      text: available ? 'Araç müsait olarak işaretlenecek.' : 'Araç çevrimdışı olarak işaretlenecek.',
      icon: 'warning', showCancelButton: true, confirmButtonText: 'Kaydet', cancelButtonText: 'Vazgeç'
    });
    if (result.isConfirmed && !this.busy) this.run(this.api.updateAvailability(id, available, values), 'Müsaitlik ve yetenekler güncellendi.');
  }
  private validCoordinates(latitude: number | null, longitude: number | null): boolean {
    return latitude !== null && longitude !== null && Number.isFinite(latitude) && Number.isFinite(longitude) &&
      latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180;
  }
  private run(request: Observable<unknown>, message: string): void {
    if (this.busy) return;
    this.busy = true;
    request.subscribe({
      next: () => { this.busy = false; this.toastr.success(message); this.load(); },
      error: () => { this.busy = false; this.load(); }
    });
  }
}
