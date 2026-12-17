import { TranslatePipe } from '../../pipe/translate.pipe';
import { LanguageService } from '../../services/language.service';
import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, inject, EventEmitter, OnInit, Output } from '@angular/core';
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
import { EmergencyLocationShareComponent } from '../emergency-location-share/emergency-location-share.component';

@Component({
  selector: 'app-emergency-fleet',
  imports: [TranslatePipe, DatePipe, FormsModule, SearchPipe, PaginatePipe, SearchBoxComponent, EmergencyRouteMapComponent, EmergencyLocationShareComponent],
  styles: [`
    .fleet-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 290px), 1fr)); gap: .75rem; margin: 1rem 0; }
    .fleet-card { display: grid; gap: .35rem; align-content: start; border-radius: 12px; padding: .8rem; }
    .fleet-card.expanded { grid-column: 1 / -1; }
    .fleet-head { display: flex; justify-content: space-between; align-items: center; gap: .5rem; }
    .fleet-badge { padding: .2rem .6rem; border-radius: 999px; font-size: .78rem; font-weight: 700; background: color-mix(in srgb, var(--accent) 12%, var(--surface)); color: var(--accent); }
    .fleet-badge.offline { background: var(--page-bg); color: var(--muted); border: 1px solid var(--border); }
    .fleet-card p { margin: 0; font-size: .9rem; color: var(--muted); }
    .card-actions { display: flex; flex-wrap: wrap; gap: .5rem; margin-top: .35rem; }
  `],
  template: `
    <section>
      <h2><i class="fa-solid fa-truck-medical" aria-hidden="true"></i> {{ "Ambulans filosu" | t }}</h2>
      <p>{{ "Bu liste elle yenilenir; çevrimiçi ve çevrimdışı tüm araçları gösterir." | t }}</p>
      <div class="toolbar">
        <button type="button" [disabled]="loading || busy" (click)="load()">
          <i class="fa-solid fa-rotate-right" aria-hidden="true"></i> {{ "Filoyu yenile" | t }}
        </button>
      </div>
      <app-search-box [label]="&quot;Filoda ara&quot; | t" [(query)]="query" [(page)]="searchPage" [paginate]="true"
        [count]="(items | search:query:['name', 'plateNumber']).length" />
      @if (loading) { <p>{{ "Filo yükleniyor…" | t }}</p> }
      @if (failed) { <p role="alert">{{ "Filo yüklenemedi; önceki bilgileri güncel varsaymayın." | t }}</p> }
      @if (!loading && !failed && items.length === 0) { <p>{{ "Çevrimiçi araç bulunamadı." | t }}</p> }
      <div class="fleet-grid">
        @for (item of (items | search:query:['name', 'plateNumber'] | paginate:searchPage); track item.id) {
          <article class="card fleet-card" [class.expanded]="selected?.id === item.id || trackedAmbulance?.id === item.id">
            <div class="fleet-head">
              <strong>{{ item.name }} · {{ item.plateNumber }}</strong>
              <span class="fleet-badge" [class.offline]="item.status === 4">{{ labels[item.status] ? (labels[item.status] | t) : item.status }}</span>
            </div>
            <p>{{ item.locationIsStale ? ("Konum eski" | t) : ("Konum güncel" | t) }} · {{ "Son sinyal:" | t }} {{ item.lastHeartbeatAt ? (item.lastHeartbeatAt | date:'dd.MM.yyyy HH:mm:ss') : ("Yok" | t) }}</p>
            <p>{{ "Telefon:" | t }} {{ item.phoneNumber || ("Belirtilmemiş" | t) }}</p>
            <div class="card-actions">
              @if (item.status === 0) {
                <button type="button" class="primary" [disabled]="busy" (click)="assignToIncident(item)">
                  <i class="fa-solid fa-paper-plane" aria-hidden="true"></i> {{ "Olaya ata" | t }}
                </button>
              }
              @if (item.status === 1 && auth.session()?.role === 'Admin') {
                <button type="button" [disabled]="busy" (click)="cancelAssignment(item)">
                  <i class="fa-solid fa-xmark" aria-hidden="true"></i> {{ "Görevi bırak" | t }}
                </button>
              }
              <button type="button" [disabled]="busy" (click)="track(item)">
                <i class="fa-solid fa-route" aria-hidden="true"></i> {{ "Takip et" | t }}
              </button>
              <button type="button" [disabled]="busy" [attr.aria-expanded]="selected?.id === item.id" (click)="select(item)">
                <i class="fa-solid fa-sliders" aria-hidden="true"></i> {{ "Yönet" | t }}
              </button>
            </div>
            @if (trackedAmbulance?.id === item.id) {
              <section class="form-card" [attr.aria-label]="&quot;Seçili araç takibi&quot; | t">
                <div class="fleet-head">
                  <h3>{{ "Seçili araç takibi:" | t }} {{ item.name }}</h3>
                  <button type="button" (click)="trackedAmbulance = null; trackedIncident = null">{{ "Kapat" | t }}</button>
                </div>
                <app-emergency-route-map [incident]="trackedIncident" [previewAmbulance]="trackedIncident ? null : trackedAmbulance" />
              </section>
            }
            @if (selected?.id === item.id) {
              <section class="form-card">
                <div class="fleet-head">
                  <h3>{{ item.name }} {{ "yönetimi" | t }}</h3>
                  <button type="button" (click)="selected = null">{{ "Kapat" | t }}</button>
                </div>
                <form #locationForm="ngForm" (ngSubmit)="locationForm.valid && updateLocation()">
                  <label>{{ "Enlem" | t }}<input type="number" step="any" name="lat" [(ngModel)]="selectedLatitude" min="-90" max="90" required></label>
                  <label>{{ "Boylam" | t }}<input type="number" step="any" name="lon" [(ngModel)]="selectedLongitude" min="-180" max="180" required></label>
                  <button type="submit" class="primary" [disabled]="busy || locationForm.invalid">
                    <i class="fa-solid fa-location-dot" aria-hidden="true"></i> {{ "Konumu elle güncelle" | t }}
                  </button>
                </form>
                <div class="toolbar">
                  @if (item.status === 0) {
                    <button type="button" class="primary" [disabled]="busy" (click)="assignToIncident(item)">
                      <i class="fa-solid fa-paper-plane" aria-hidden="true"></i> {{ "Olaya ata" | t }}
                    </button>
                  }
                  <button type="button" [disabled]="busy" (click)="track(item)">
                    <i class="fa-solid fa-route" aria-hidden="true"></i> {{ "Haritada takip et" | t }}
                  </button>
                  <button type="button" [disabled]="busy || item.status === 1 || item.status === 2" (click)="setStatus(0)">
                    <i class="fa-solid fa-check" aria-hidden="true"></i> {{ item.status === 3 || item.status === 4 ? ("Yeniden aktif et" | t) : ("Müsait yap" | t) }}
                  </button>
                  <button type="button" [disabled]="busy || item.status === 1 || item.status === 2" (click)="setStatus(4)">
                    <i class="fa-solid fa-power-off" aria-hidden="true"></i> {{ "Çevrimdışı yap" | t }}
                  </button>
                </div>
                @if (item.status === 1 || item.status === 2) {
                  <p role="status">{{ "Aktif göreve atanmış aracın müsaitliği değiştirilemez." | t }}</p>
                }
                @if (item.status === 3 || item.status === 4) {
                  <p>{{ "Araç yeniden aktif edildiğinde müsait olur; iptal edilen görev yeniden başlamaz." | t }}</p>
                }
                <app-emergency-location-share [ambulance]="item" />
                @if (auth.session()?.role === 'Doctor' || auth.session()?.role === 'Admin') {
                  <form (ngSubmit)="saveAvailability()">
                    <label>{{ "Yetenekler (virgülle ayırın)" | t }}<input name="capabilities" [(ngModel)]="capabilities"></label>
                    <label class="checkbox"><input type="checkbox" name="available" [(ngModel)]="available"> {{ "Müsait" | t }}</label>
                    <button type="submit" class="primary" [disabled]="busy || item.status === 1 || item.status === 2">{{ "Müsaitlik ve yetenekleri kaydet" | t }}</button>
                  </form>
                }
              </section>
            }
          </article>
        }
      </div>

      <form class="form-card" #createForm="ngForm" (ngSubmit)="createForm.valid && create()">
        <h3>{{ "Araç kaydet" | t }}</h3>
        <label>{{ "Araç adı" | t }}<input name="name" [(ngModel)]="name" required></label>
        <label>{{ "Plaka" | t }}<input name="plate" [(ngModel)]="plateNumber" required></label>
        <label>{{ "Telefon" | t }}<input type="tel" name="phoneNumber" [(ngModel)]="phoneNumber" maxlength="30" autocomplete="tel" required></label>
        <label>{{ "Enlem" | t }}<input type="number" step="any" name="latitude" [(ngModel)]="latitude" min="-90" max="90" required></label>
        <label>{{ "Boylam" | t }}<input type="number" step="any" name="longitude" [(ngModel)]="longitude" min="-180" max="180" required></label>
        <button type="submit" class="primary" [disabled]="busy || createForm.invalid">
          <i class="fa-solid fa-plus" aria-hidden="true"></i> {{ "Kaydet" | t }}
        </button>
      </form>
    </section>
  `
})
export class EmergencyFleetComponent implements OnInit {
  private readonly language = inject(LanguageService);
  readonly labels = ['Müsait', 'Görevlendirildi', 'Olay yerinde', 'Dönüyor', 'Çevrimdışı'];
  items: EmergencyAmbulance[] = [];
  query = '';
  searchPage = 1;
  selected: EmergencyAmbulance | null = null;
  name = '';
  plateNumber = '';
  phoneNumber = '';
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
  trackedAmbulance: EmergencyAmbulance | null = null;
  @Output() assigned = new EventEmitter<EmergencyIncident>();
  @Output() assignmentCancelled = new EventEmitter<void>();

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
          this.toastr.info(this.language.translate('Atanabilecek bekleyen veya üstlenilmiş bir acil olay bulunamadı.'));
          this.changeDetector.markForCheck();
          return;
        }
        let target = candidates[0];
        if (candidates.length > 1) {
          const inputOptions: Record<string, string> = {};
          for (const inc of candidates) {
            inputOptions[inc.id] = `${inc.id.slice(0, 8)}… · ${inc.addressHint || `${inc.latitude}, ${inc.longitude}`} (${inc.status === 0 ? this.language.translate('Bekliyor') : this.language.translate('Üstlenildi')})`;
          }
          const pick = await Swal.fire({
            title: this.language.translate('{0} hangi olaya atansın?').replace('{0}', item.plateNumber),
            input: 'select',
            inputOptions,
            showCancelButton: true,
            confirmButtonText: this.language.translate('Ata'),
            cancelButtonText: this.language.translate('Vazgeç')
          });
          if (!pick.isConfirmed || !pick.value) return;
          target = candidates.find(c => c.id === pick.value) ?? target;
        } else {
          const confirm = await Swal.fire({
            title: this.language.translate('{0} olaya atansın mı?').replace('{0}', item.plateNumber),
            text: `${this.language.translate('Olay:')} ${target.addressHint || `${target.latitude}, ${target.longitude}`}`,
            icon: 'question',
            showCancelButton: true,
            confirmButtonText: this.language.translate('Ata'),
            cancelButtonText: this.language.translate('Vazgeç')
          });
          if (!confirm.isConfirmed) return;
        }

        this.busy = true;
        const claim$ = target.status === 0 ? this.api.claim(target.id) : of(target);
        claim$.pipe(switchMap(() => this.api.dispatch(target.id, item.id))).subscribe({
          next: res => {
            this.busy = false;
            this.toastr.success(this.language.translate('{0} ({1}) olaya atandı.').replace('{0}', () => item.name).replace('{1}', () => item.plateNumber));
            this.trackedAmbulance = item;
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
  cancelAssignment(item: EmergencyAmbulance): void {
    if (this.busy) return;
    this.busy = true;
    this.api.myIncidents().subscribe({
      next: async incidents => {
        const matches = incidents.filter(incident => incident.ambulanceId === item.id && incident.status === 2);
        if (matches.length !== 1) {
          this.busy = false;
          this.toastr.error(this.language.translate('Yönettiğiniz tek bir aktif görev bulunamadı. Kayıtları yenileyip kontrol edin.'));
          this.assignmentCancelled.emit();
          this.load();
          return;
        }
        const incident = matches[0];
        const result = await Swal.fire({
          title: this.language.translate('{0} görevden ayrılsın mı?').replace('{0}', item.plateNumber),
          text: this.language.translate('Kayıt {0} açık kalacak, ambulans dönüşte görünecek. Gerçek ekiple ayrıca iletişim kurun; bu işlem 112 bildirimi değildir.').replace('{0}', incident.id),
          icon: 'warning', showCancelButton: true, confirmButtonText: this.language.translate('Görevi bırak'), cancelButtonText: this.language.translate('Vazgeç')
        });
        if (!result.isConfirmed) {
          this.busy = false;
          this.changeDetector.markForCheck();
          return;
        }
        this.api.cancelAmbulanceAssignment(incident.id).subscribe({
          next: () => {
            this.busy = false;
            if (this.trackedIncident?.id === incident.id) this.trackedIncident = null;
            this.toastr.success(this.language.translate('Ambulans görevi bırakıldı; olay açık kaldı.'));
            this.assignmentCancelled.emit();
            this.load();
          },
          error: () => {
            this.busy = false;
            this.toastr.error(this.language.translate('Görev durumu doğrulanamadı. Tekrar denemeden önce kayıtları kontrol edin.'));
            this.assignmentCancelled.emit();
            this.load();
          }
        });
      },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }
  track(item: EmergencyAmbulance): void {
    if (this.busy) return;
    this.busy = true;
    this.api.myIncidents().subscribe({
      next: incidents => {
        this.busy = false;
        this.trackedAmbulance = item;
        this.trackedIncident = incidents.find(inc => inc.ambulanceId === item.id && inc.status < 4) ?? null;
        this.changeDetector.markForCheck();
      },
      error: () => {
        this.busy = false;
        this.trackedAmbulance = null;
        this.trackedIncident = null;
        this.changeDetector.markForCheck();
      }
    });
  }
  load(): void {
    this.loading = true; this.failed = false; this.items = [];
    this.api.ambulances().subscribe({
      next: items => {
        this.items = items;
        if (this.selected) {
          const selected = items.find(item => item.id === this.selected?.id);
          if (selected) this.select(selected);
          else this.selected = null;
        }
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
      this.toastr.error(this.language.translate('Araç adı, plaka ve geçerli konum girin.')); return;
    }
    if (latitude === null || longitude === null) return;
    const phoneNumber = this.phoneNumber.trim();
    const digitCount = (phoneNumber.match(/[0-9]/g) ?? []).length;
    if (phoneNumber.length > 30 || digitCount < 7 || digitCount > 15 || !/^\+?[0-9 ()-]+$/.test(phoneNumber)) {
      this.toastr.error(this.language.translate('7 ila 15 rakam içeren geçerli bir telefon numarası girin.'));
      return;
    }
    this.run(this.api.createAmbulance({ name: this.name.trim(), plateNumber: this.plateNumber.trim(), phoneNumber, latitude, longitude }), this.language.translate('Araç kaydedildi.'));
  }
  updateLocation(): void {
    const latitude = this.selectedLatitude, longitude = this.selectedLongitude;
    if (!this.selected || !this.validCoordinates(latitude, longitude) || latitude === null || longitude === null) {
      this.toastr.error(this.language.translate('Geçerli konum girin.')); return;
    }
    this.run(this.api.updateAmbulanceLocation(this.selected.id, { latitude, longitude, accuracyMeters: null }), this.language.translate('Konum güncellendi.'));
  }
  async setStatus(status: 0 | 4): Promise<void> {
    if (!this.selected) return;
    const id = this.selected.id;
    const result = await Swal.fire({ title: status === 0 ? this.language.translate('Araç müsait yapılsın mı?') : this.language.translate('Araç çevrimdışı yapılsın mı?'),
      text: status === 0 ? this.language.translate('Aracın yeni bir görev için hazır olduğundan emin olun. İptal edilen görev yeniden başlamaz.') : undefined,
      icon: 'warning', showCancelButton: true, confirmButtonText: this.language.translate('Onayla'), cancelButtonText: this.language.translate('Vazgeç') });
    if (result.isConfirmed && !this.busy) this.run(this.api.updateAmbulanceStatus(id, status), this.language.translate('Araç durumu güncellendi.'));
  }
  async saveAvailability(): Promise<void> {
    if (!this.selected || this.busy) return;
    const values = this.capabilities.split(',').map(value => value.trim()).filter(Boolean);
    if (values.length > 30 || values.some(value => value.length > 50)) {
      this.toastr.error(this.language.translate('En fazla 30 yetenek ve her biri için en fazla 50 karakter girin.'));
      return;
    }
    const id = this.selected.id;
    const available = this.available;
    const result = await Swal.fire({
      title: this.language.translate('Araç müsaitliği güncellensin mi?'),
      text: available ? this.language.translate('Araç müsait olarak işaretlenecek.') : this.language.translate('Araç çevrimdışı olarak işaretlenecek.'),
      icon: 'warning', showCancelButton: true, confirmButtonText: this.language.translate('Kaydet'), cancelButtonText: this.language.translate('Vazgeç')
    });
    if (result.isConfirmed && !this.busy) this.run(this.api.updateAvailability(id, available, values), this.language.translate('Müsaitlik ve yetenekler güncellendi.'));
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
