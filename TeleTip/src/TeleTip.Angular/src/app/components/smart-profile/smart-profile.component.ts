import { Component, ElementRef, OnDestroy, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { SmartProfileService, SmartProfileSnapshot } from '../../services/smart-profile.service';

type FaceLandmarker = import('@mediapipe/tasks-vision').FaceLandmarker;

@Component({
  selector: 'app-smart-profile',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <a routerLink="/profile">← Profili aç</a>
    <h1>Akıllı Profil ve Kimlik Yardımcısı</h1>
    <p class="muted">Akıllı Profil, kimlik alanlarını OCR ile doldurmanıza ve duygu tahminini cihazınızda yapmanıza yardımcı olur. Seçtiğiniz görselleri açık onayınızla şifreli olarak 90 gün saklayabilir, profilinizden istediğiniz zaman silebilirsiniz. Resmî kimlik doğrulaması için yetkili süreçleri kullanın.</p>

    <section class="card" [class.high-contrast]="highContrast" [class.large-text]="largeText">
      <h2>1. Kimlik belgesi OCR</h2>
      <label>
        Kimlik görseli
        <input type="file" accept="image/jpeg,image/png,image/webp" (change)="onIdFile($event)">
      </label>
      @if (ocrStatus) { <p role="status" aria-live="polite">{{ ocrStatus }}</p> }
      <div class="form-grid">
        <label>Ad <input [(ngModel)]="firstName" name="firstName"></label>
        <label>Soyad <input [(ngModel)]="lastName" name="lastName"></label>
        <label>Doğum tarihi <input type="date" [(ngModel)]="dateOfBirth" name="dateOfBirth"></label>
        <label>T.C. Kimlik No <input [(ngModel)]="nationalId" name="nationalId" inputmode="numeric" maxlength="11"></label>
      </div>
      <p class="field-warning">T.C. Kimlik No sunucuya gönderilmez. Kimlik görseli OCR için cihazda işlenir; ayrıca görsel saklama onayı verirseniz şifreli biçimde sunucuya aktarılır.</p>
    </section>

    <section class="card" [class.high-contrast]="highContrast" [class.large-text]="largeText">
      <h2>2. Duygu ve yüz algılama</h2>
      <label class="consent">
        <input type="checkbox" [(ngModel)]="biometricConsent" name="biometricConsent">
        Yüz algılama ve duygu tahmininin cihazda yapılmasına açıkça izin veriyorum.
      </label>
      <div class="camera-row">
        <div class="camera-preview">
          <video #camera autoplay muted playsinline></video>
          <canvas #faceOverlay class="face-overlay" aria-hidden="true"></canvas>
        </div>
        <div>
          @if (emotionLabel) { <strong role="status" aria-live="polite">{{ emotionLabel }} ({{ emotionScoreText }})</strong> }
          @else { <strong>{{ faceStatus }}</strong> }
          <div class="actions">
            <button type="button" class="primary" [disabled]="!biometricConsent" (click)="startCamera()">Kamerayı başlat</button>
            <button type="button" (click)="stopCamera()">Kamerayı durdur</button>
          </div>
        </div>
      </div>
      <div class="photo-grid">
        <label>
          Biyometrik fotoğraf yükle
          <input type="file" accept="image/jpeg,image/png,image/webp" (change)="onBiometricPhoto($event)">
        </label>
        <div>
          @if (biometricPhotoUrl) {
            <img class="biometric-preview" [src]="biometricPhotoUrl" alt="Yüklenen biyometrik profil fotoğrafı önizlemesi">
          }
          <button type="button" class="primary" [disabled]="!biometricConsent || !stream" (click)="captureBiometricPhoto()">Kameradan fotoğraf yakala</button>
        </div>
      </div>
      @if (biometricPhotoStatus) { <p role="status" aria-live="polite">{{ biometricPhotoStatus }}</p> }
    </section>

    <section class="card" [class.high-contrast]="highContrast" [class.large-text]="largeText">
      <h2>3. Karbon ayak izi tahmini</h2>
      <div class="form-grid">
        <label>Aylık ulaşım (km) <input type="number" min="0" [(ngModel)]="transportKm"></label>
        <label>Aylık elektrik (kWh) <input type="number" min="0" [(ngModel)]="energyKwh"></label>
        <label>Haftalık etli öğün <input type="number" min="0" [(ngModel)]="meatMeals"></label>
      </div>
      <p><strong>Aylık tahmini emisyon:</strong> {{ carbonKg | number:'1.2-2' }} kg CO₂e</p>
    </section>

    <section class="card" [class.high-contrast]="highContrast" [class.large-text]="largeText">
      <h2>4. Erişilebilirlik</h2>
      <div class="actions">
        <button type="button" [attr.aria-pressed]="largeText" (click)="largeText = !largeText">Büyük metin</button>
        <button type="button" [attr.aria-pressed]="highContrast" (click)="highContrast = !highContrast">Yüksek kontrast</button>
      </div>
    </section>

    <section class="card">
      <h2>5. Görsel saklama onayı</h2>
      <label class="consent">
        <input type="checkbox" [(ngModel)]="imageStorageConsent" name="imageStorageConsent">
        Seçtiğim kimlik görselinin ve biyometrik fotoğrafın hesabımla ilişkilendirilerek şifreli biçimde sunucuda en fazla 90 gün saklanmasına açıkça izin veriyorum. Profil kaydını silerek görselleri daha önce de silebilirim.
      </label>
    </section>

    <div class="actions">
      <button type="button" class="primary" [disabled]="saving || !biometricConsent || ((identityImageFile || biometricImageFile) && !imageStorageConsent)" (click)="save()">
        {{ saving ? 'Kaydediliyor…' : 'Özet profili kaydet' }}
      </button>
    </div>

    @if (snapshots.length) {
      <section class="card">
        <h2>Son kayıtlar</h2>
        @for (item of snapshots; track item.id) {
          <article class="snapshot">
            <div>
              <span>{{ item.createdAt | date:'short' }} — {{ item.emotionLabel || 'Duygu yok' }} — {{ item.carbonFootprintKg }} kg CO₂e</span>
              @if (item.imagesExpireAtUtc) { <small>Görsellerin silinme tarihi: {{ item.imagesExpireAtUtc | date:'short' }}</small> }
              <div class="actions">
                @if (item.hasIdentityImage) { <button type="button" (click)="showStoredImage(item, 'identity')">Kimlik görselini görüntüle</button> }
                @if (item.hasBiometricImage) { <button type="button" (click)="showStoredImage(item, 'biometric')">Biyometrik fotoğrafı görüntüle</button> }
              </div>
              @if (storedImage?.snapshotId === item.id) {
                <img class="stored-image-preview" [src]="storedImage.url" alt="Sunucuda saklanan profil görseli">
              }
            </div>
            <button type="button" (click)="remove(item)">Sil</button>
          </article>
        }
      </section>
    }
  `,
  styles: [`
    :host { display: grid; gap: 1rem; max-width: 860px; }
    .card { padding: 1rem; border: 1px solid var(--border); border-radius: 12px; }
    .large-text { font-size: 1.12rem; }
    .high-contrast { border: 3px solid currentColor; background: #fff; color: #111; }
    .form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .75rem; }
    .form-grid label { display: grid; gap: .35rem; }
    .camera-row { display: grid; grid-template-columns: minmax(180px, 320px) 1fr; gap: 1rem; align-items: center; }
    .camera-preview { position: relative; width: 100%; }
    video { display:block; width: 100%; min-height: 180px; border-radius: 10px; background: #111; object-fit:contain; }
    .face-overlay { position:absolute; inset:0; width:100%; height:100%; pointer-events:none; }
    .actions { display: flex; flex-wrap: wrap; gap: .5rem; margin-top: .75rem; }
    .consent { display: flex; gap: .6rem; align-items: flex-start; margin-bottom: .75rem; }
    .consent input { width: auto; }
    .field-warning { color: var(--muted); font-size: .85rem; }
    .snapshot { display:flex; justify-content:space-between; gap:.5rem; padding:.55rem 0; border-bottom:1px solid var(--border); }
    .photo-grid { display:grid; grid-template-columns:minmax(0,1fr) minmax(180px,240px); gap:.75rem; margin-top:.75rem; align-items:end; }
    .biometric-preview { width:100%; max-height:220px; object-fit:cover; border-radius:10px; border:1px solid var(--border); }
    .stored-image-preview { display:block; max-width:min(100%, 320px); max-height:320px; margin-top:.75rem; object-fit:contain; border-radius:10px; border:1px solid var(--border); }
    @media (max-width: 620px) { .form-grid, .camera-row, .photo-grid { grid-template-columns: 1fr; } }
  `]
})
export class SmartProfileComponent implements OnDestroy {
  @ViewChild('camera') camera?: ElementRef<HTMLVideoElement>;
  @ViewChild('faceOverlay') faceOverlay?: ElementRef<HTMLCanvasElement>;

  firstName = '';
  lastName = '';
  dateOfBirth = '';
  nationalId = '';
  ocrStatus = '';
  biometricConsent = false;
  imageStorageConsent = false;
  faceStatus = 'Kamera kapalı';
  emotionLabel: string | null = null;
  emotionScore: number | null = null;
  transportKm = 0;
  energyKwh = 0;
  meatMeals = 0;
  largeText = false;
  highContrast = false;
  saving = false;
  snapshots: SmartProfileSnapshot[] = [];
  biometricPhotoUrl: string | null = null;
  biometricPhotoStatus = '';
  identityImageFile?: File;
  biometricImageFile?: File;
  storedImage: { snapshotId: string; url: string } | null = null;

  private stream?: MediaStream;
  private landmarker?: FaceLandmarker;
  private frameId?: number;
  private startAttempt = 0;
  private biometricPhotoObjectUrl: string | null = null;

  constructor(
    private readonly api: SmartProfileService,
    private readonly toastr: ToastrService
  ) {
    if (this.api) this.loadSnapshots();
  }

  ngOnDestroy(): void {
    this.stopCamera();
    if (this.biometricPhotoObjectUrl) URL.revokeObjectURL(this.biometricPhotoObjectUrl);
    if (this.storedImage) URL.revokeObjectURL(this.storedImage.url);
  }

  onBiometricPhoto(event: Event): void {
    if (!this.biometricConsent) {
      this.biometricPhotoStatus = 'Fotoğraf yüklemeden önce biyometrik işlem onayını seçin.';
      return;
    }
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) {
      this.biometricImageFile = undefined;
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      this.biometricImageFile = undefined;
      input.value = '';
      this.biometricPhotoStatus = 'Lütfen JPEG, PNG veya WebP biçiminde bir fotoğraf seçin.';
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      this.biometricImageFile = undefined;
      input.value = '';
      this.biometricPhotoStatus = 'Fotoğraf 10 MB sınırını aşamaz.';
      return;
    }
    this.biometricImageFile = file;
    if (this.biometricPhotoObjectUrl) URL.revokeObjectURL(this.biometricPhotoObjectUrl);
    this.biometricPhotoObjectUrl = URL.createObjectURL(file);
    this.biometricPhotoUrl = this.biometricPhotoObjectUrl;
    this.biometricPhotoStatus = 'Fotoğraf cihazda önizleniyor; seçilen dosya sunucuya yalnızca görsel saklama onayıyla aktarılır.';
  }

  captureBiometricPhoto(): void {
    const video = this.camera?.nativeElement;
    if (!video || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
      this.biometricPhotoStatus = 'Fotoğraf yakalamadan önce kamerayı başlatın.';
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext('2d');
    if (!context) {
      this.biometricPhotoStatus = 'Fotoğraf oluşturulamadı.';
      return;
    }
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(blob => {
      if (!blob) return;
      if (this.biometricPhotoObjectUrl) URL.revokeObjectURL(this.biometricPhotoObjectUrl);
      this.biometricPhotoObjectUrl = URL.createObjectURL(blob);
      this.biometricPhotoUrl = this.biometricPhotoObjectUrl;
      this.biometricImageFile = new File([blob], 'biometric-photo.jpg', { type: 'image/jpeg' });
      this.biometricPhotoStatus = 'Kameradan fotoğraf yakalandı; sunucuya yalnızca görsel saklama onayıyla aktarılır.';
    }, 'image/jpeg', 0.92);
  }

  get carbonKg(): number {
    return this.transportKm * 0.21 + this.energyKwh * 0.42 + this.meatMeals * 7.0;
  }

  get emotionScoreText(): string {
    return this.emotionScore === null ? '' : `${Math.round(this.emotionScore * 100)}%`;
  }

  async onIdFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) {
      this.identityImageFile = undefined;
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      this.identityImageFile = undefined;
      input.value = '';
      this.ocrStatus = 'Lütfen JPEG, PNG veya WebP biçiminde bir kimlik görseli seçin.';
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      this.identityImageFile = undefined;
      input.value = '';
      this.ocrStatus = 'Kimlik görseli 10 MB sınırını aşamaz.';
      return;
    }
    this.identityImageFile = file;
    this.ocrStatus = 'Kimlik alanları okunuyor…';
    try {
      const { createWorker } = await import('tesseract.js');
      const worker = await createWorker('tur+eng');
      const result = await worker.recognize(file);
      await worker.terminate();
      const text = result.data.text;
      this.extractFields(text);
      this.ocrStatus = 'OCR tamamlandı. Lütfen çıkarılan alanları kontrol edin.';
    } catch {
      this.ocrStatus = 'OCR başlatılamadı. Alanları elle doldurabilirsiniz.';
    }
  }

  async startCamera(): Promise<void> {
    if (!this.biometricConsent) return;
    const attempt = ++this.startAttempt;
    this.faceStatus = 'Kamera açılıyor…';
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
      const video = this.camera?.nativeElement;
      if (!video) return;
      video.srcObject = this.stream;
      await video.play();

      const { FilesetResolver, FaceLandmarker } = await import('@mediapipe/tasks-vision');
      if (attempt !== this.startAttempt) return;
      const vision = await FilesetResolver.forVisionTasks('/assets/mediapipe/wasm');
      this.landmarker = await FaceLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
          delegate: 'CPU'
        },
        runningMode: 'VIDEO',
        numFaces: 1,
        outputFaceBlendshapes: true
      });
      this.faceStatus = 'Yüz algılanıyor';
      this.frameId = requestAnimationFrame(this.detectFrame);
    } catch {
      this.faceStatus = 'Kamera veya yüz algılama başlatılamadı.';
      this.stopCamera();
    }
  }

  stopCamera(): void {
    this.startAttempt++;
    if (this.frameId !== undefined) cancelAnimationFrame(this.frameId);
    this.frameId = undefined;
    this.landmarker?.close();
    this.landmarker = undefined;
    this.stream?.getTracks().forEach(track => track.stop());
    this.stream = undefined;
    if (this.camera) this.camera.nativeElement.srcObject = null;
    this.clearFaceBox();
    this.faceStatus = 'Kamera kapalı';
  }

  private readonly detectFrame = (): void => {
    const video = this.camera?.nativeElement;
    if (!video || !this.landmarker || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
      this.frameId = requestAnimationFrame(this.detectFrame);
      return;
    }
    const result = this.landmarker.detectForVideo(video, performance.now());
    const faceLandmarks = result.faceLandmarks?.[0];
    if (!result.faceBlendshapes?.length || !faceLandmarks?.length) {
      this.faceStatus = 'Yüz bulunamadı';
      this.emotionLabel = null;
      this.emotionScore = null;
      this.clearFaceBox();
    } else {
      this.drawFaceBox(faceLandmarks);
      const categories = new Map(result.faceBlendshapes[0].categories.map(item => [item.categoryName, item.score]));
      const smile = Math.max(categories.get('mouthSmileLeft') || 0, categories.get('mouthSmileRight') || 0);
      const frown = Math.max(categories.get('mouthFrownLeft') || 0, categories.get('mouthFrownRight') || 0);
      const browDown = Math.max(categories.get('browDownLeft') || 0, categories.get('browDownRight') || 0);
      if (smile > 0.55) { this.emotionLabel = 'Mutlu'; this.emotionScore = smile; }
      else if (browDown > 0.55) { this.emotionLabel = 'Uyarılmış / ciddi'; this.emotionScore = browDown; }
      else if (frown > 0.45) { this.emotionLabel = 'Üzgün'; this.emotionScore = frown; }
      else { this.emotionLabel = 'Nötr'; this.emotionScore = 0.5; }
    }
    this.frameId = requestAnimationFrame(this.detectFrame);
  };

  private drawFaceBox(landmarks: ReadonlyArray<{ x: number; y: number }>): void {
    const video = this.camera?.nativeElement;
    const canvas = this.faceOverlay?.nativeElement;
    if (!video || !canvas || video.clientWidth === 0 || video.clientHeight === 0) return;

    const width = video.clientWidth;
    const height = video.clientHeight;
    const pixelRatio = window.devicePixelRatio || 1;
    const canvasWidth = Math.round(width * pixelRatio);
    const canvasHeight = Math.round(height * pixelRatio);
    if (canvas.width !== canvasWidth || canvas.height !== canvasHeight) {
      canvas.width = canvasWidth;
      canvas.height = canvasHeight;
    }

    const context = canvas.getContext('2d');
    if (!context) return;
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    context.clearRect(0, 0, width, height);

    const frameWidth = video.videoWidth;
    const frameHeight = video.videoHeight;
    if (frameWidth === 0 || frameHeight === 0 || landmarks.length === 0) return;
    const scale = Math.min(width / frameWidth, height / frameHeight);
    const offsetX = (width - frameWidth * scale) / 2;
    const offsetY = (height - frameHeight * scale) / 2;
    const points = landmarks.map(point => ({
      x: offsetX + point.x * frameWidth * scale,
      y: offsetY + point.y * frameHeight * scale
    }));
    const left = Math.max(0, Math.min(...points.map(point => point.x)));
    const top = Math.max(0, Math.min(...points.map(point => point.y)));
    const right = Math.min(width, Math.max(...points.map(point => point.x)));
    const bottom = Math.min(height, Math.max(...points.map(point => point.y)));

    context.strokeStyle = '#22d3b6';
    context.lineWidth = 3;
    context.strokeRect(left, top, right - left, bottom - top);
  }

  private clearFaceBox(): void {
    const canvas = this.faceOverlay?.nativeElement;
    const context = canvas?.getContext('2d');
    if (canvas && context) {
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  save(): void {
    const hasImages = !!this.identityImageFile || !!this.biometricImageFile;
    if (!this.biometricConsent || this.saving || (hasImages && !this.imageStorageConsent)) return;
    this.saving = true;
    this.api.save({
      ocrFields: {
        firstName: this.firstName,
        lastName: this.lastName,
        dateOfBirth: this.dateOfBirth
      },
      emotionLabel: this.emotionLabel,
      emotionScore: this.emotionScore,
      carbonFootprintKg: this.carbonKg,
      biometricsConsentGranted: true,
      imageStorageConsentGranted: this.imageStorageConsent
    }).subscribe({
      next: snapshot => {
        if (!hasImages) {
          this.finishSave('Akıllı profil özeti kaydedildi.');
          return;
        }
        this.api.storeImages(snapshot.id, this.identityImageFile, this.biometricImageFile).subscribe({
          next: () => this.finishSave('Akıllı profil özeti ve onaylanan görseller kaydedildi.'),
          error: () => this.finishSave('Özet kaydedildi ancak görseller yüklenemedi. Lütfen yeniden deneyin.', true)
        });
      },
      error: () => this.finishSave('Kayıt sunucuya gönderilemedi.', true)
    });
  }

  showStoredImage(item: SmartProfileSnapshot, kind: 'identity' | 'biometric'): void {
    this.api.getImage(item.id, kind).subscribe({
      next: blob => {
        if (this.storedImage) URL.revokeObjectURL(this.storedImage.url);
        this.storedImage = { snapshotId: item.id, url: URL.createObjectURL(blob) };
      },
      error: () => this.toastr.error('Saklanan görsel alınamadı.')
    });
  }

  remove(item: SmartProfileSnapshot): void {
    this.api.delete(item.id).subscribe({
      next: () => {
        this.snapshots = this.snapshots.filter(value => value.id !== item.id);
        if (this.storedImage?.snapshotId === item.id) {
          URL.revokeObjectURL(this.storedImage.url);
          this.storedImage = null;
        }
      },
      error: () => this.toastr.error('Kayıt silinemedi.')
    });
  }

  private finishSave(message: string, failed = false): void {
    this.saving = false;
    if (failed) this.toastr.error(message);
    else this.toastr.success(message);
    this.loadSnapshots();
  }

  private loadSnapshots(): void {
    this.api.list().subscribe({
      next: value => this.snapshots = value,
      error: () => this.snapshots = []
    });
  }

  private extractFields(text: string): void {
    const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    const name = lines.find(line => /^[A-ZÇĞİÖŞÜa-zçğıöşü]+\s+[A-ZÇĞİÖŞÜa-zçğıöşü]+$/.test(line));
    if (name) {
      const parts = name.split(/\s+/);
      this.firstName ||= parts[0];
      this.lastName ||= parts.slice(1).join(' ');
    }
    const date = text.match(/(19|20)\d{2}[.\-/](0?[1-9]|1[0-2])[.\-/](0?[1-9]|[12]\d|3[01])/)
      || text.match(/(0?[1-9]|[12]\d|3[01])[.\-/](0?[1-9]|1[0-2])[.\-/](19|20)\d{2}/);
    if (date) {
      const parts = date[0].split(/[.\-/]/).map(Number);
      if (parts[0] > 31) this.dateOfBirth = `${parts[0]}-${String(parts[1]).padStart(2, '0')}-${String(parts[2]).padStart(2, '0')}`;
      else this.dateOfBirth = `${parts[2]}-${String(parts[1]).padStart(2, '0')}-${String(parts[0]).padStart(2, '0')}`;
    }
    const id = text.replace(/\D/g, '').match(/\d{11}/);
    if (id) this.nationalId = id[0];
  }
}
