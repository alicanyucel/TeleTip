import { TranslatePipe } from '../../pipe/translate.pipe';
import { LanguageService } from '../../services/language.service';
import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectorRef, Component, inject, Input, OnChanges, OnDestroy } from '@angular/core';
import { HubConnection, HubConnectionBuilder } from '@microsoft/signalr';
import { catchError, forkJoin, of, Subscription } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { EmergencyAmbulance, EmergencyIncident, EmergencyRoute, EmergencyService } from '../../services/emergency.service';
import { getHubUrl } from '../../services/mobile-hub-url';

interface SvgPoint { x: number; y: number; }
interface AmbulanceLocationUpdate { ambulanceId?: string; latitude?: number; longitude?: number; updatedAt?: string; }

@Component({
  selector: 'app-emergency-route-map',
  imports: [TranslatePipe, DatePipe, DecimalPipe],
  styles: [`
    .track-card { display: grid; gap: .9rem; padding: 1.15rem; border: 1px solid var(--border); border-radius: 12px; background: var(--surface); margin: 1rem 0; }
    .track-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: .75rem; }
    .track-head h4 { margin: 0; display: flex; align-items: center; gap: .5rem; }
    .live-pill { display: inline-flex; align-items: center; gap: .4rem; padding: .25rem .65rem; border-radius: 999px; font-size: .8rem; font-weight: 700; background: color-mix(in srgb, #16a34a 14%, var(--surface)); color: #15803d; border: 1px solid #16a34a; }
    .badge-wait { display: inline-flex; align-items: center; gap: .4rem; padding: .25rem .65rem; border-radius: 999px; font-size: .8rem; font-weight: 600; background: var(--page-bg); color: var(--muted); border: 1px solid var(--border); }
    :host-context([data-theme='dark']) .live-pill { color: #86efac; }
    .live-dot { width: 8px; height: 8px; border-radius: 50%; background: #22c55e; }
    .eta-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(145px, 1fr)); gap: .75rem; }
    .eta-box { padding: .75rem .9rem; border-radius: 10px; background: var(--page-bg); border: 1px solid var(--border); display: grid; gap: .2rem; }
    .eta-box small { font-size: .78rem; color: var(--muted); }
    .eta-box strong { font-size: 1.25rem; color: var(--accent); }
    .map-wrap { position: relative; border-radius: 12px; overflow: hidden; border: 1px solid var(--border); background: #0f2533; }
    .route-svg { display: block; width: 100%; height: auto; }
    .amb-marker { transition: transform .85s ease-out; }
    .patient-pulse { animation: pulse 1.8s ease-out infinite; transform-origin: center; }
    @keyframes pulse { 0% { opacity: .85; r: 10; } 100% { opacity: 0; r: 26; } }
    .track-actions { display: flex; flex-wrap: wrap; gap: .6rem; align-items: center; }
    .track-actions button { padding: .45rem .85rem; border: 1px solid var(--input-border); border-radius: 8px; background: var(--button-bg); color: var(--text); font-weight: 600; font-size: .88rem; }
  `],
  template: `
    <section class="track-card" [attr.aria-label]="&quot;Canlı ambulans ve rota takibi&quot; | t">
      <div class="track-head">
        <h4><i class="fa-solid fa-route" aria-hidden="true"></i> {{ "Canlı Ambulans ve Rota Takibi" | t }}</h4>
        @if (ambulanceId && liveEnabled) {
          <span class="live-pill"><span class="live-dot"></span> {{ "Otomatik yenileme (5 sn)" | t }}</span>
        } @else if (!ambulanceId) {
          <span class="badge-wait"><i class="fa-regular fa-clock" aria-hidden="true"></i> {{ "Ambulans bekleniyor" | t }}</span>
        }
      </div>

      @if (trackingFailed) {
        <p role="alert">{{ "Ambulans konumu yüklenemedi. Gösterilen bilgilerin güncel olduğunu varsaymayın." | t }}</p>
      }
      @if (!ambulanceId) {
        <p class="muted">{{ "Bu olaya henüz ambulans atanmadığı için rota çizilemiyor." | t }}</p>
      } @else {
        @if (previewAmbulance) {
          <p>{{ "Yönettiğiniz olaylarda araç görevi bulunamadı. Son bilinen konum gösteriliyor; bu çizim bir yol haritası değildir." | t }}</p>
        }
        @if (ambulance?.locationIsStale) {
          <p role="alert">{{ "Araç konumu eski; canlı konum olarak değerlendirmeyin." | t }}</p>
        }
        <div class="eta-grid">
          @if (!previewAmbulance) {
          <div class="eta-box">
            <small>{{ "Tahmini Kalan Süre" | t }}</small>
            <strong>{{ etaMinutes !== null ? etaMinutes + (" dk" | t) : ("Kullanılamıyor" | t) }}</strong>
          </div>
          <div class="eta-box">
            <small>{{ "Kalan Mesafe" | t }}</small>
            <strong>{{ distanceKm !== null ? (distanceKm | number:'1.1-2') + ' km' : ("Kullanılamıyor" | t) }}</strong>
          </div>
          }
          <div class="eta-box">
            <small>{{ "Ambulans" | t }}</small>
            <strong>{{ ambulance ? ambulance.plateNumber : ("Yükleniyor…" | t) }}</strong>
          </div>
          <div class="eta-box">
            <small>{{ "Son Güncelleme" | t }}</small>
            <strong>{{ lastUpdatedAt ? (lastUpdatedAt | date:'HH:mm:ss') : '—' }}</strong>
          </div>
          @if (ambulance) {
            <div class="eta-box"><small>{{ "Son bilinen koordinatlar" | t }}</small><strong>{{ ambulance.latitude }}, {{ ambulance.longitude }}</strong></div>
          }
        </div>

        <div class="map-wrap">
          <svg class="route-svg" viewBox="0 0 640 320" role="img" [attr.aria-label]="&quot;Ambulans rota haritası&quot; | t">
            <defs>
              <pattern id="grid" width="32" height="32" patternUnits="userSpaceOnUse">
                <path d="M 32 0 L 0 0 0 32" fill="none" stroke="#1e3c4e" stroke-width="1"/>
              </pattern>
            </defs>
            <rect width="640" height="320" fill="#0f2533"/>
            <rect width="640" height="320" fill="url(#grid)"/>

            @if (fullRoutePolyline) {
              <polyline [attr.points]="fullRoutePolyline" fill="none" stroke="#64748b" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.45"/>
            }
            @if (routePolyline) {
              <polyline [attr.points]="routePolyline" fill="none" stroke="#38bdf8" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.35"/>
              <polyline [attr.points]="routePolyline" fill="none" stroke="#7dd3fc" stroke-width="3" stroke-dasharray="10 8" stroke-linecap="round"/>
            }

            @if (patientPoint; as pt) {
              <g [attr.transform]="'translate(' + pt.x + ',' + pt.y + ')'">
                <circle class="patient-pulse" cx="0" cy="0" r="12" fill="#f97316"/>
                <circle cx="0" cy="0" r="9" fill="#ea580c" stroke="#fff" stroke-width="2.5"/>
                <text x="0" y="-16" text-anchor="middle" fill="#fed7aa" font-size="11" font-weight="700">{{ "HASTA" | t }}</text>
              </g>
            }

            @if (ambulancePoint; as amb) {
              <g class="amb-marker" [style.transform]="'translate(' + amb.x + 'px, ' + amb.y + 'px)'">
                <circle cx="0" cy="0" r="22" fill="#ef4444" fill-opacity="0.2"/>
                <rect x="-18" y="-12" width="36" height="22" rx="5" fill="#ffffff" stroke="#dc2626" stroke-width="2"/>
                <rect x="6" y="-8" width="9" height="8" rx="1.5" fill="#38bdf8"/>
                <path d="M -8 -6 V 4 M -13 -1 H -3" stroke="#dc2626" stroke-width="3" stroke-linecap="round"/>
                <circle cx="-10" cy="11" r="4" fill="#1e293b" stroke="#fff" stroke-width="1.5"/>
                <circle cx="10" cy="11" r="4" fill="#1e293b" stroke="#fff" stroke-width="1.5"/>
                <rect x="-4" y="-16" width="8" height="4" rx="1.5" fill="#ef4444"/>
                <text x="0" y="29" text-anchor="middle" fill="#f8fafc" font-size="11" font-weight="700">
                  {{ ambulance?.plateNumber || ("AMBULANS" | t) }}
                </text>
              </g>
            }
          </svg>
        </div>

        <div class="track-actions">
          <button type="button" (click)="refresh()" [disabled]="refreshing">
            <i class="fa-solid fa-rotate-right" aria-hidden="true"></i> {{ refreshing ? ("Güncelleniyor…" | t) : ("Şimdi güncelle" | t) }}
          </button>
          <button type="button" (click)="toggleLive()">
            <i class="fa-solid" [class.fa-pause]="liveEnabled" [class.fa-play]="!liveEnabled" aria-hidden="true"></i>
            {{ liveEnabled ? ("Otomatik takibi duraklat" | t) : ("Otomatik takibi başlat" | t) }}
          </button>
          @if (demoMode && ambulance) {
            <button type="button" (click)="stepAmbulance()" [disabled]="refreshing">
              <i class="fa-solid fa-truck-medical" aria-hidden="true"></i> {{ "Ambulansı 1 adım ilerlet" | t }}
            </button>
          }
          @if (routeSourceNote) {
            <small class="muted">{{ routeSourceNote }}</small>
          }
        </div>
      }
    </section>
  `
})
export class EmergencyRouteMapComponent implements OnChanges, OnDestroy {
  private readonly language = inject(LanguageService);
  @Input() incident: EmergencyIncident | null = null;
  @Input() previewAmbulance: EmergencyAmbulance | null = null;
  @Input() demoMode = false;

  ambulance: EmergencyAmbulance | null = null;
  routeData: EmergencyRoute | null = null;
  etaMinutes: number | null = null;
  distanceKm: number | null = null;
  lastUpdatedAt: Date | null = null;
  fullRoutePolyline = '';
  routePolyline = '';
  patientPoint: SvgPoint | null = null;
  ambulancePoint: SvgPoint | null = null;
  private routeSourceKey = '';
  get routeSourceNote(): string {
    if (this.routeSourceKey === 'provider' && this.routeData) {
      const provider = this.demoMode ? this.language.translate('Canlı Demo Simülasyonu') : this.routeData.mapProvider;
      return `${this.language.translate('Rota kaynağı:')} ${provider}`;
    }
    return this.language.translate(this.routeSourceKey);
  }
  set routeSourceNote(value: string) { this.routeSourceKey = value; }
  liveEnabled = true;
  refreshing = false;
  trackingFailed = false;

  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private demoTimer: ReturnType<typeof setInterval> | null = null;
  private demoCoords: number[][] = [];
  private demoIndex = 0;
  private fixedBounds: { minLon: number; maxLon: number; minLat: number; maxLat: number } | null = null;
  private hub: HubConnection | null = null;
  private refreshSubscription: Subscription | null = null;
  private currentAmbLat: number | null = null;
  private currentAmbLon: number | null = null;

  constructor(
    public readonly auth: AuthService,
    private readonly api: EmergencyService,
    private readonly changeDetector: ChangeDetectorRef
  ) {}

  get ambulanceId(): string | null {
    return this.incident?.ambulanceId ?? this.previewAmbulance?.id ?? null;
  }

  ngOnChanges(): void {
    this.stopAll();
    this.refreshing = false;
    this.fixedBounds = null;
    this.fullRoutePolyline = '';
    this.ambulance = null;
    this.currentAmbLat = null;
    this.currentAmbLon = null;
    this.lastUpdatedAt = null;
    this.trackingFailed = false;
    if (this.demoMode) {
      this.startDemoSimulation();
      return;
    }
    if (!this.ambulanceId) return;
    this.refresh();
    if (this.liveEnabled && (!this.incident || this.incident.status < 4)) {
      this.startPolling();
      void this.connectHub();
    }
  }

  ngOnDestroy(): void {
    this.stopAll();
  }

  toggleLive(): void {
    this.liveEnabled = !this.liveEnabled;
    if (this.demoMode) {
      if (this.liveEnabled) this.startDemoTimer();
      else this.stopAll();
      return;
    }
    if (this.liveEnabled) {
      this.refresh();
      this.startPolling();
      void this.connectHub();
    } else {
      this.stopAll();
    }
  }

  refresh(): void {
    if (this.demoMode) {
      this.advanceDemoStep();
      return;
    }
    const ambulanceId = this.ambulanceId;
    if (!ambulanceId || this.refreshing) return;
    this.refreshing = true;

    const incident = this.incident;
    this.refreshSubscription = forkJoin({
      ambulances: this.api.ambulances(),
      route: incident ? this.api.route(incident.id, ambulanceId).pipe(catchError(() => of(null))) : of(null)
    }).subscribe({
      next: ({ ambulances, route }) => {
        const found = ambulances.find(a => a.id === ambulanceId);
        this.trackingFailed = !found;
        if (found) {
          const foundTime = found.lastHeartbeatAt ? new Date(found.lastHeartbeatAt) : null;
          if (this.lastUpdatedAt && (!foundTime || foundTime < this.lastUpdatedAt) &&
              this.currentAmbLat !== null && this.currentAmbLon !== null) {
            this.ambulance = { ...found, latitude: this.currentAmbLat, longitude: this.currentAmbLon,
              lastHeartbeatAt: this.lastUpdatedAt.toISOString(), locationIsStale: Date.now() - this.lastUpdatedAt.getTime() > 120000 };
          } else {
            this.ambulance = found;
            this.currentAmbLat = found.latitude;
            this.currentAmbLon = found.longitude;
            this.lastUpdatedAt = foundTime;
          }
        }
        this.routeData = route;
        this.recalculateMap();
        this.refreshing = false;
        this.changeDetector.markForCheck();
      },
      error: () => {
        this.trackingFailed = true;
        this.refreshing = false;
        this.changeDetector.markForCheck();
      }
    });
  }

  stepAmbulance(): void {
    if (this.demoMode) {
      this.advanceDemoStep();
      return;
    }
    if (!this.ambulance || !this.incident || this.currentAmbLat === null || this.currentAmbLon === null || this.refreshing) return;
    const nextLat = this.currentAmbLat + (this.incident.latitude - this.currentAmbLat) * 0.25;
    const nextLon = this.currentAmbLon + (this.incident.longitude - this.currentAmbLon) * 0.25;
    this.refreshing = true;
    this.api.updateAmbulanceLocation(this.ambulance.id, {
      latitude: Number(nextLat.toFixed(6)),
      longitude: Number(nextLon.toFixed(6)),
      accuracyMeters: 10
    }).subscribe({
      next: res => {
        this.currentAmbLat = res.latitude;
        this.currentAmbLon = res.longitude;
        this.lastUpdatedAt = new Date(res.updatedAt);
        this.refreshing = false;
        this.refresh();
      },
      error: () => {
        this.refreshing = false;
        this.changeDetector.markForCheck();
      }
    });
  }

  private recalculateMap(): void {
    const aLat = this.currentAmbLat;
    const aLon = this.currentAmbLon;
    const pLat = this.incident?.latitude ?? aLat;
    const pLon = this.incident?.longitude ?? aLon;
    if (pLat === null || pLon === null) return;

    const coords: number[][] = this.routeData?.geometry?.coordinates?.length
      ? this.routeData.geometry.coordinates
      : (aLat !== null && aLon !== null ? [[aLon, aLat], [pLon, pLat]] : [[pLon, pLat]]);

    if (this.routeData) {
      this.distanceKm = this.routeData.distanceKilometers;
      this.etaMinutes = Math.max(1, Math.round(this.routeData.estimatedArrivalMinutes));
      this.routeSourceNote = 'provider';
    } else {
      this.distanceKm = null;
      this.etaMinutes = null;
      this.routeSourceNote = this.incident ? 'Rota bilgisi alınamadı; çizim yalnızca şematiktir.' : 'Yalnızca son bilinen araç konumu gösteriliyor.';
    }

    const allLons = coords.map(c => c[0]).concat(pLon, ...(aLon !== null ? [aLon] : []));
    const allLats = coords.map(c => c[1]).concat(pLat, ...(aLat !== null ? [aLat] : []));
    const baseCoords = this.demoMode && this.demoCoords.length ? this.demoCoords : coords;
    if (!this.fixedBounds) {
      const bLons = baseCoords.map(c => c[0]).concat(pLon, ...(aLon !== null ? [aLon] : []));
      const bLats = baseCoords.map(c => c[1]).concat(pLat, ...(aLat !== null ? [aLat] : []));
      this.fixedBounds = {
        minLon: Math.min(...bLons),
        maxLon: Math.max(...bLons),
        minLat: Math.min(...bLats),
        maxLat: Math.max(...bLats)
      };
    }
    const { minLon, maxLon, minLat, maxLat } = this.fixedBounds;
    const spanLon = Math.max(0.004, maxLon - minLon);
    const spanLat = Math.max(0.004, maxLat - minLat);

    const project = (lon: number, lat: number): SvgPoint => ({
      x: Number((48 + ((lon - minLon) / spanLon) * 544).toFixed(1)),
      y: Number((272 - ((lat - minLat) / spanLat) * 224).toFixed(1))
    });

    this.fullRoutePolyline = baseCoords.map(c => {
      const p = project(c[0], c[1]);
      return `${p.x},${p.y}`;
    }).join(' ');
    this.routePolyline = coords.map(c => {
      const p = project(c[0], c[1]);
      return `${p.x},${p.y}`;
    }).join(' ');
    this.patientPoint = this.incident ? project(pLon, pLat) : null;
    this.ambulancePoint = aLat !== null && aLon !== null ? project(aLon, aLat) : null;
  }

  private haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const rad = Math.PI / 180;
    const dLat = (lat2 - lat1) * rad;
    const dLon = (lon2 - lon1) * rad;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  private startPolling(): void {
    if (this.pollTimer) return;
    this.pollTimer = setInterval(() => this.refresh(), 5000);
  }

  private async connectHub(): Promise<void> {
    if (this.auth.isDemo() || !this.ambulanceId) return;
    const token = this.auth.getToken();
    if (!token) return;
    try {
      this.hub = new HubConnectionBuilder()
        .withUrl(getHubUrl('emergency'), { accessTokenFactory: () => this.auth.getToken() ?? '' })
        .withAutomaticReconnect()
        .build();
      this.hub.on('AmbulanceLocationUpdated', (payload: AmbulanceLocationUpdate) => this.applyLocationUpdate(payload));
      this.hub.on('EmergencyAmbulanceAssignmentCancelled', (payload: { incident: EmergencyIncident }) => {
        if (payload.incident?.id !== this.incident?.id) return;
        this.incident = payload.incident;
        this.ngOnChanges();
        this.changeDetector.markForCheck();
      });
      this.hub.onreconnected(() => {
        const hub = this.hub;
        if (!hub || !this.ambulanceId) return;
        const join = this.incident ? hub.invoke('JoinEmergency', this.incident.id) : hub.invoke('JoinAmbulanceTracking');
        void join.catch(() => {
          this.trackingFailed = true;
          this.changeDetector.markForCheck();
        });
      });
      await this.hub.start();
      if (this.incident) await this.hub.invoke('JoinEmergency', this.incident.id);
      else await this.hub.invoke('JoinAmbulanceTracking');
    } catch {
      // Fallback to polling when SignalR is unavailable.
    }
  }

  private applyLocationUpdate(payload: AmbulanceLocationUpdate): void {
    if (payload.ambulanceId !== this.ambulanceId || payload.latitude === undefined || payload.longitude === undefined) return;
    const updatedAt = payload.updatedAt ? new Date(payload.updatedAt) : new Date();
    if (!Number.isFinite(updatedAt.getTime()) || (this.lastUpdatedAt && updatedAt < this.lastUpdatedAt)) return;
    this.currentAmbLat = payload.latitude;
    this.currentAmbLon = payload.longitude;
    this.lastUpdatedAt = updatedAt;
    if (this.ambulance) {
      this.ambulance = { ...this.ambulance, latitude: payload.latitude, longitude: payload.longitude,
        lastHeartbeatAt: updatedAt.toISOString(), locationIsStale: false };
    }
    this.recalculateMap();
    this.changeDetector.markForCheck();
  }

  private startDemoSimulation(): void {
    this.demoCoords = [
      [28.9784, 41.0082],
      [28.9835, 41.0128],
      [28.9890, 41.0185],
      [28.9952, 41.0242],
      [29.0020, 41.0298],
      [29.0095, 41.0350],
      [29.0170, 41.0405],
      [29.0235, 41.0448],
      [29.0290, 41.0480]
    ];
    this.demoIndex = 0;
    this.ambulance = {
      id: 'demo-amb-1',
      name: 'Merkez Ambulans 1 (Demo)',
      plateNumber: '34 EMG 101',
      latitude: this.demoCoords[0][1],
      longitude: this.demoCoords[0][0],
      status: 2,
      locationIsStale: false,
      capabilities: ['ALS', 'Kardiyak'],
      lastHeartbeatAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    this.liveEnabled = true;
    this.updateDemoState();
    this.startDemoTimer();
  }

  private startDemoTimer(): void {
    if (this.demoTimer) return;
    this.demoTimer = setInterval(() => this.advanceDemoStep(), 2000);
  }

  private advanceDemoStep(): void {
    if (this.demoIndex < this.demoCoords.length - 1) {
      this.demoIndex++;
    } else {
      this.demoIndex = 0;
    }
    this.updateDemoState();
  }

  private updateDemoState(): void {
    const [lon, lat] = this.demoCoords[this.demoIndex];
    this.currentAmbLon = lon;
    this.currentAmbLat = lat;
    if (this.ambulance) {
      this.ambulance = { ...this.ambulance, latitude: lat, longitude: lon, updatedAt: new Date().toISOString() };
    }
    const remainingCoords = this.demoCoords.slice(this.demoIndex);
    let totalKm = 0;
    for (let i = 0; i < remainingCoords.length - 1; i++) {
      totalKm += this.haversineKm(remainingCoords[i][1], remainingCoords[i][0], remainingCoords[i + 1][1], remainingCoords[i + 1][0]);
    }
    const minutes = totalKm < 0.05 ? 0 : Math.max(1, Math.round((totalKm / 40) * 60));
    this.routeData = {
      incidentId: this.incident?.id ?? '',
      ambulanceId: 'demo-amb-1',
      distanceMeters: Math.round(totalKm * 1000),
      distanceKilometers: totalKm,
      durationSeconds: minutes * 60,
      estimatedArrivalMinutes: minutes,
      geometry: { type: 'LineString', coordinates: remainingCoords },
      mapProvider: 'Canlı Demo Simülasyonu',
      disclaimer: ''
    };
    this.lastUpdatedAt = new Date();
    this.recalculateMap();
    if (minutes === 0) {
      this.etaMinutes = 0;
      this.routeSourceNote = 'Ambulans hasta konumuna ulaştı! (Simülasyon başa saracak)';
    }
    this.changeDetector.markForCheck();
  }

  private stopAll(): void {
    this.refreshSubscription?.unsubscribe();
    this.refreshSubscription = null;
    this.refreshing = false;
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    if (this.demoTimer) {
      clearInterval(this.demoTimer);
      this.demoTimer = null;
    }
    if (this.hub) {
      void this.hub.stop();
      this.hub = null;
    }
  }
}
