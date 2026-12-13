import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import { Observable } from 'rxjs';
import Swal from 'sweetalert2';
import { AuthService } from '../../services/auth.service';
import { EmergencyAmbulance, EmergencyService } from '../../services/emergency.service';
import { SearchPipe } from '../../pipe/search.pipe';
import { PaginatePipe } from '../../pipe/paginate.pipe';
import { SearchBoxComponent } from '../search-box/search-box.component';

@Component({
  selector: 'app-emergency-fleet',
  imports: [DatePipe, FormsModule, SearchPipe, PaginatePipe, SearchBoxComponent],
  template: `
    <section>
      <h2>Ambulans filosu</h2>
      <p>Bu liste elle yenilenir ve yalnızca çevrimdışı olmayan araçları gösterir. Konum ve durum güncel olmayabilir.</p>
      <app-search-box label="Filoda ara" [(query)]="query" [(page)]="searchPage" [paginate]="true"
        [count]="(items | search:query:['name', 'plateNumber']).length" />
      <button type="button" [disabled]="loading || busy" (click)="load()">Filoyu yenile</button>
      @if (loading) { <p>Filo yükleniyor…</p> }
      @if (failed) { <p role="alert">Filo yüklenemedi; önceki bilgileri güncel varsaymayın.</p> }
      @if (!loading && !failed && items.length === 0) { <p>Çevrimiçi araç bulunamadı.</p> }
      @for (item of (items | search:query:['name', 'plateNumber'] | paginate:searchPage); track item.id) {
        <article class="card">
          <strong>{{ item.name }} · {{ item.plateNumber }}</strong>
          <p>Durum: {{ labels[item.status] ?? item.status }}</p>
          <p>Konum: {{ item.latitude }}, {{ item.longitude }} · {{ item.locationIsStale ? 'Konum eski' : 'Konum güncel olarak işaretli' }}</p>
          <p>Son cihaz sinyali: {{ item.lastHeartbeatAt ? (item.lastHeartbeatAt | date:'dd.MM.yyyy HH:mm:ss') : 'Yok' }}</p>
          <p>Yetenekler: {{ item.capabilities.join(', ') || 'Belirtilmemiş' }}</p>
          <button type="button" [disabled]="busy" (click)="select(item)">Yönet</button>
        </article>
      }
      <form class="form-card" #createForm="ngForm" (ngSubmit)="createForm.valid && create()">
        <h3>Araç kaydet</h3>
        <label>Araç adı<input name="name" [(ngModel)]="name" required></label>
        <label>Plaka<input name="plate" [(ngModel)]="plateNumber" required></label>
        <label>Enlem<input type="number" step="any" name="latitude" [(ngModel)]="latitude" min="-90" max="90" required></label>
        <label>Boylam<input type="number" step="any" name="longitude" [(ngModel)]="longitude" min="-180" max="180" required></label>
        <button type="submit" [disabled]="busy || createForm.invalid">Kaydet</button>
      </form>
      @if (selected; as item) {
        <section class="form-card">
          <h3>{{ item.name }} yönetimi</h3>
          <form #locationForm="ngForm" (ngSubmit)="locationForm.valid && updateLocation()">
            <label>Enlem<input type="number" step="any" name="lat" [(ngModel)]="selectedLatitude" min="-90" max="90" required></label>
            <label>Boylam<input type="number" step="any" name="lon" [(ngModel)]="selectedLongitude" min="-180" max="180" required></label>
            <button type="submit" [disabled]="busy || locationForm.invalid">Konumu elle güncelle</button>
          </form>
          <div class="toolbar">
            <button type="button" [disabled]="busy" (click)="setStatus(0)">Müsait yap</button>
            <button type="button" [disabled]="busy" (click)="setStatus(4)">Çevrimdışı yap</button>
          </div>
          @if (auth.session()?.role === 'Doctor') {
            <form (ngSubmit)="saveAvailability()">
              <label>Yetenekler (virgülle ayırın)<input name="capabilities" [(ngModel)]="capabilities"></label>
              <label><input type="checkbox" name="available" [(ngModel)]="available"> Müsait</label>
              <button type="submit" [disabled]="busy">Müsaitlik ve yetenekleri kaydet</button>
            </form>
          }
        </section>
      }
      <section class="form-card">
        <h3>Çevrimdışı aracı müsait yap</h3>
        <p>Çevrimdışı araçlar listede görünmez; bilinen araç numarasını girin.</p>
        <label>Araç numarası<input name="offlineId" [(ngModel)]="offlineId"></label>
        <button type="button" [disabled]="busy || !offlineId.trim()" (click)="enableOffline()">Müsait yap</button>
      </section>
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
  offlineId = '';
  loading = false;
  failed = false;
  busy = false;

  constructor(
    public readonly auth: AuthService,
    private readonly api: EmergencyService,
    private readonly toastr: ToastrService,
    private readonly changeDetector: ChangeDetectorRef,
  ) {}
  ngOnInit(): void { this.load(); }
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
  async enableOffline(): Promise<void> {
    const id = this.offlineId.trim();
    if (!id || this.busy) return;
    const result = await Swal.fire({ title: 'Araç müsait yapılsın mı?', text: 'Araç numarasını doğrulayın.',
      icon: 'warning', showCancelButton: true, confirmButtonText: 'Onayla', cancelButtonText: 'Vazgeç' });
    if (result.isConfirmed && !this.busy) this.run(this.api.updateAmbulanceStatus(id, 0), 'Araç durumu güncellendi.');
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
