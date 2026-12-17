import { TranslatePipe } from '../../pipe/translate.pipe';
import { LanguageService } from '../../services/language.service';
import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, inject, inject, Input, OnDestroy, OnInit } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Subscription } from 'rxjs';
import Swal from 'sweetalert2';
import { environment } from '../../environments/environment';
import { EmergencyDeviceService } from '../../services/emergency-device.service';
import { EMERGENCY_GPS } from '../../services/emergency-gps-native';
import { EmergencyAmbulance } from '../../services/emergency.service';

@Component({
  selector: 'app-emergency-location-share',
  imports: [TranslatePipe, DatePipe],
  template: `
    <section class="form-card" [attr.aria-label]="&quot;Telefon GPS paylaşımı&quot; | t">
      <h4>{{ "Bu telefonun GPS konumunu paylaş" | t }}</h4>
      <p>{{ "Bu işlemi seçili ambulansın içindeki telefondan başlatın." | t }}
        @if (isAndroid) {
          {{ "Android'de paylaşım sürerken bildirim gösterilir; işletim sistemi, GPS veya bağlantı kesintiye neden olabilir." | t }}
        } @else {
          {{ "Tarayıcıda sayfa açık kalmalıdır; bağlantı veya GPS kesilebilir." | t }}
        }
        {{ "Bu özellik 112 bağlantısı değildir." | t }}</p>
      @if (message) { <p role="status">{{ message }}</p> }
      @if (lastSentAt) { <p>{{ "Son başarılı gönderim:" | t }} {{ lastSentAt | date:'HH:mm:ss' }}</p> }
      @if (!active) {
        <button type="button" [disabled]="starting || nativeBusyOther || !nativeStatusReady" (click)="start()">{{ "GPS paylaşımını başlat" | t }}</button>
      } @else {
        <button type="button" (click)="stop()">{{ "GPS paylaşımını durdur" | t }}</button>
      }
    </section>
  `
})
export class EmergencyLocationShareComponent implements OnInit, OnDestroy {
  private readonly language = inject(LanguageService);
  @Input({ required: true }) ambulance!: EmergencyAmbulance;
  starting = false;
  active = false;
  nativeBusyOther = false;
  message = '';
  lastSentAt: Date | null = null;
  readonly isAndroid = Capacitor.getPlatform() === 'android';
  nativeStatusReady = !this.isAndroid;
  private token: string | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private request: Subscription | null = null;
  private positionPending = false;
  private generation = 0;
  private destroyed = false;
  private readonly nativeGps = inject(EMERGENCY_GPS);

  constructor(private readonly devices: EmergencyDeviceService, private readonly changeDetector: ChangeDetectorRef) {}

  ngOnInit(): void {
    if (this.isAndroid) {
      void this.refreshNativeStatus();
      this.timer = setInterval((): void => { void this.refreshNativeStatus(); }, 5000);
    }
  }

  async start(): Promise<void> {
    if (this.starting || this.active || this.nativeBusyOther || !this.nativeStatusReady) return;
    if (!this.isAndroid && (!window.isSecureContext || !navigator.geolocation)) {
      this.message = this.language.translate('GPS için güvenli HTTPS bağlantısı ve konum destekli bir cihaz gereklidir.');
      return;
    }
    this.starting = true;
    this.message = this.language.translate('Konum izni ve GPS sinyali bekleniyor.');
    const generation = ++this.generation;
    if (this.isAndroid) {
      let url: URL;
      try {
        url = new URL(environment.apiUrl);
      } catch {
        this.starting = false;
        this.message = this.language.translate('Android için telefondan erişilebilen HTTPS API adresi yapılandırılmalıdır.');
        return;
      }
      if (url.protocol !== 'https:' || ['localhost', '127.0.0.1', '[::1]', '0.0.0.0'].includes(url.hostname)) {
        this.starting = false;
        this.message = this.language.translate('Android için localhost yerine telefondan erişilebilen HTTPS API adresi yapılandırılmalıdır.');
        return;
      }
      try {
        const permission = await this.nativeGps.requestTrackingPermissions();
        if (generation !== this.generation) return;
        if (!permission.granted) {
          this.starting = false;
          this.message = this.language.translate('Kesin konum ve bildirim izinleri gereklidir.');
          return;
        }
        await this.authorize(generation);
      } catch {
        if (generation !== this.generation) return;
        this.starting = false;
        this.message = this.language.translate('Android GPS izinleri alınamadı.');
      }
      this.changeDetector.markForCheck();
      return;
    }
    navigator.geolocation.getCurrentPosition(() => {
      void this.authorize(generation);
    }, () => {
      if (generation !== this.generation) return;
      this.starting = false;
      this.message = this.language.translate('GPS konumu alınamadı. Konum iznini ve cihazın GPS ayarını kontrol edin.');
      this.changeDetector.markForCheck();
    }, { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 });
  }

  private async authorize(generation: number): Promise<void> {
      if (generation !== this.generation) return;
      const confirmation = await Swal.fire({
        title: this.language.translate('{0} için GPS paylaşımı başlatılsın mı?').replace('{0}', this.ambulance.plateNumber),
        text: this.language.translate('Bu telefon seçili araç için konum gönderecek. Yeni cihaz anahtarı önceki cihazın anahtarını geçersiz kılar.'),
        icon: 'warning', showCancelButton: true, confirmButtonText: this.language.translate('Başlat'), cancelButtonText: this.language.translate('Vazgeç')
      });
      if (generation !== this.generation) return;
      if (!confirmation.isConfirmed) {
        this.starting = false;
        this.message = this.language.translate('GPS paylaşımı başlatılmadı.');
        this.changeDetector.markForCheck();
        return;
      }
      if (this.isAndroid) {
        try {
          const status = await this.nativeGps.status();
          if (generation !== this.generation) return;
          if (status.active) {
            this.starting = false;
            this.message = this.language.translate('Bu telefonda GPS paylaşımı zaten çalışıyor; önce mevcut paylaşımı durdurun.');
            this.changeDetector.markForCheck();
            return;
          }
        } catch {
          if (generation !== this.generation) return;
          this.starting = false;
          this.message = this.language.translate('Android GPS servisinin durumu okunamadı; yeni cihaz anahtarı oluşturulmadı.');
          this.changeDetector.markForCheck();
          return;
        }
      }
      this.request = this.devices.rotateToken(this.ambulance.id).subscribe({
        next: async result => {
          if (generation !== this.generation) return;
          if (this.isAndroid) {
            try {
              await this.nativeGps.start({ ambulanceId: this.ambulance.id, token: result.deviceToken, baseUrl: environment.apiUrl });
              if (generation !== this.generation) return;
              this.starting = false;
              this.active = true;
              this.message = this.language.translate('Android GPS servisi başlatılıyor; bildirimi kontrol edin.');
            } catch {
              if (generation !== this.generation) return;
              this.starting = false;
              this.message = this.language.translate('Android GPS servisi başlatılamadı; izinleri ve API adresini kontrol edin.');
            }
            this.changeDetector.markForCheck();
            return;
          }
          this.token = result.deviceToken;
          this.starting = false;
          this.active = true;
          this.message = this.language.translate('GPS paylaşımı başlatıldı; ilk konum bekleniyor.');
          this.sendPosition(generation);
          this.timer = setInterval(() => this.sendPosition(generation), 5000);
          this.changeDetector.markForCheck();
        },
        error: () => {
          if (generation !== this.generation) return;
          this.starting = false;
          this.message = this.language.translate('GPS cihazı yetkilendirilemedi; bağlantıyı ve yetkinizi kontrol edin.');
          this.changeDetector.markForCheck();
        }
      });
  }

  async stop(): Promise<void> {
    if (this.isAndroid) {
      try {
        await this.nativeGps.stop({ ambulanceId: this.ambulance.id });
      } catch {
        this.message = this.language.translate('Android GPS servisi durdurulamadı. Bildirimi ve cihazı kontrol edin.');
        this.changeDetector.markForCheck();
        return;
      }
    }
    this.clearLocalState();
    this.message = this.language.translate('GPS paylaşımı durduruldu.');
    this.changeDetector.markForCheck();
  }

  private clearLocalState(): void {
    this.generation++;
    if (this.timer && !this.isAndroid) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.request?.unsubscribe();
    this.request = null;
    this.token = null;
    this.starting = false;
    this.active = false;
    this.positionPending = false;
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.clearLocalState();
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private async refreshNativeStatus(): Promise<void> {
    try {
      const status = await this.nativeGps.status();
      if (this.destroyed) return;
      this.nativeStatusReady = true;
      this.nativeBusyOther = status.active && status.ambulanceId !== this.ambulance.id;
      if (status.active && status.ambulanceId !== this.ambulance.id) {
        this.message = this.language.translate('Bu telefonda başka bir ambulansın GPS paylaşımı çalışıyor.');
        this.active = false;
      } else {
        this.active = status.active;
        if (status.active || status.message !== 'GPS paylaşımı durduruldu.') this.message = status.message;
        this.lastSentAt = status.lastSentAt ? new Date(status.lastSentAt) : null;
      }
    } catch {
      if (this.destroyed) return;
      this.nativeStatusReady = false;
      this.message = this.language.translate('Android GPS servisinin durumu okunamadı.');
    }
    this.changeDetector.markForCheck();
  }

  private sendPosition(generation: number): void {
    if (!this.active || !this.token || this.positionPending || this.request && !this.request.closed) return;
    this.positionPending = true;
    navigator.geolocation.getCurrentPosition(position => {
      if (generation !== this.generation || !this.token) return;
      this.positionPending = false;
      if (Date.now() - position.timestamp > 10000) {
        this.message = this.language.translate('GPS sinyali eski; konum gönderilmedi.');
        this.changeDetector.markForCheck();
        return;
      }
      const { latitude, longitude, accuracy } = position.coords;
      this.request = this.devices.updateLocation(this.ambulance.id, this.token, { latitude, longitude, accuracyMeters: accuracy }).subscribe({
        next: response => {
          if (generation !== this.generation) return;
          this.lastSentAt = new Date(response.updatedAt);
          this.message = this.language.translate('GPS konumu gönderiliyor. Sayfayı açık tutun.');
          this.changeDetector.markForCheck();
        },
        error: () => {
          if (generation !== this.generation) return;
          this.message = this.language.translate('Konum gönderilemedi; internet bağlantısını ve cihaz yetkisini kontrol edin.');
          this.changeDetector.markForCheck();
        }
      });
    }, () => {
      if (generation !== this.generation) return;
      this.positionPending = false;
      this.message = this.language.translate('GPS sinyali alınamadı; konum iznini ve cihazı kontrol edin.');
      this.changeDetector.markForCheck();
    }, { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 });
  }
}
