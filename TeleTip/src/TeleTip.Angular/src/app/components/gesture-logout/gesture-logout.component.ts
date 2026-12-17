import { AfterViewInit, Component, ElementRef, OnDestroy, ViewChild, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { LanguageService } from '../../services/language.service';
import { isDownwardHandMovement, isThumbDownGesture, WristSample } from './gesture-logout-recognition';

type CameraStatus = 'starting' | 'active' | 'stopped' | 'error';

@Component({
  selector: 'app-gesture-logout',
  standalone: false,
  template: `
    <div class="gesture-logout" role="status" aria-live="polite">
      <i class="fa-solid fa-camera" aria-hidden="true"></i>
      <span class="gesture-logout__message">{{ language.translate(statusMessage()) }}</span>
      @if (status() === 'active') {
        <button type="button" class="gesture-logout__action" (click)="stopCamera()">
          {{ language.translate('Hareketle çıkış kamerasını durdur') }}
        </button>
      } @else if (status() !== 'starting') {
        <button type="button" class="gesture-logout__action" (click)="startCamera()">
          {{ language.translate('Hareketle çıkış kamerasını yeniden başlat') }}
        </button>
      }
    </div>
    <video #camera muted autoplay playsinline aria-hidden="true"></video>
  `,
  styleUrl: './gesture-logout.component.css'
})
export class GestureLogoutComponent implements AfterViewInit, OnDestroy {
  @ViewChild('camera') private readonly camera?: ElementRef<HTMLVideoElement>;

  readonly status = signal<CameraStatus>('starting');
  readonly statusMessage = signal('Hareketle çıkış kamerası başlatılıyor…');
  private stream?: MediaStream;
  private recognizer?: import('@mediapipe/tasks-vision').GestureRecognizer;
  private frameId?: number;
  private startAttempt = 0;
  private destroyed = false;
  private lastInferenceAt = 0;
  private thumbDownSince?: number;
  private readonly wristSamples: WristSample[] = [];

  constructor(
    public readonly language: LanguageService,
    private readonly auth: AuthService,
    private readonly router: Router
  ) {}

  ngAfterViewInit(): void {
    void this.startCamera();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.releaseCamera();
  }

  async startCamera(): Promise<void> {
    const attempt = ++this.startAttempt;
    this.status.set('starting');
    this.statusMessage.set('Hareketle çıkış kamerası başlatılıyor…');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('camera-unavailable');
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: 'user' }
      });
      if (this.destroyed || attempt !== this.startAttempt) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      this.stream = stream;
      const video = this.camera?.nativeElement;
      if (!video) throw new Error('camera-element-unavailable');
      video.srcObject = stream;
      await video.play();
      if (this.destroyed || attempt !== this.startAttempt) return;

      const { FilesetResolver, GestureRecognizer } = await import('@mediapipe/tasks-vision');
      if (this.destroyed || attempt !== this.startAttempt) return;
      const vision = await FilesetResolver.forVisionTasks('/assets/mediapipe/wasm');
      if (this.destroyed || attempt !== this.startAttempt) return;
      const recognizer = await GestureRecognizer.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task',
          delegate: 'CPU'
        },
        runningMode: 'VIDEO',
        numHands: 1,
        minHandDetectionConfidence: 0.6,
        minHandPresenceConfidence: 0.6,
        minTrackingConfidence: 0.6
      });
      if (this.destroyed || attempt !== this.startAttempt) {
        recognizer.close();
        return;
      }
      this.recognizer = recognizer;
      this.status.set('active');
      this.statusMessage.set('Hareketle çıkış için kamera açık. Görüntü bu cihazda işlenir.');
      this.frameId = requestAnimationFrame(this.detectFrame);
    } catch (error) {
      if (this.destroyed || attempt !== this.startAttempt) return;
      this.releaseCamera();
      this.status.set('error');
      this.statusMessage.set(this.cameraErrorMessage(error));
    }
  }

  stopCamera(): void {
    this.startAttempt++;
    this.releaseCamera();
    this.status.set('stopped');
    this.statusMessage.set('Hareketle çıkış kamerası kapalı.');
  }

  private readonly detectFrame = (): void => {
    const video = this.camera?.nativeElement;
    const recognizer = this.recognizer;
    if (!video || !recognizer || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
      this.frameId = requestAnimationFrame(this.detectFrame);
      return;
    }

    const now = performance.now();
    if (now - this.lastInferenceAt >= 100) {
      this.lastInferenceAt = now;
      try {
        const result = recognizer.recognizeForVideo(video, now);
        const gesture = result.gestures[0]?.[0];
        if (isThumbDownGesture(gesture?.categoryName, gesture?.score)) {
          this.thumbDownSince ??= now;
          if (now - this.thumbDownSince >= 700) {
            this.signOut();
            return;
          }
        } else {
          this.thumbDownSince = undefined;
        }

        const wrist = result.landmarks[0]?.[0];
        if (wrist) {
          this.wristSamples.push({ timestamp: now, y: wrist.y });
          while (this.wristSamples.length && now - this.wristSamples[0].timestamp > 1000) {
            this.wristSamples.shift();
          }
          if (isDownwardHandMovement(this.wristSamples, now)) {
            this.signOut();
            return;
          }
        }
      } catch (error) {
        this.releaseCamera();
        this.status.set('error');
        this.statusMessage.set(this.cameraErrorMessage(error));
        return;
      }
    }
    this.frameId = requestAnimationFrame(this.detectFrame);
  };

  private signOut(): void {
    this.auth.logout();
    void this.router.navigateByUrl('/login');
  }

  private releaseCamera(): void {
    if (this.frameId !== undefined) cancelAnimationFrame(this.frameId);
    this.frameId = undefined;
    this.recognizer?.close();
    this.recognizer = undefined;
    this.stream?.getTracks().forEach(track => track.stop());
    this.stream = undefined;
    if (this.camera) this.camera.nativeElement.srcObject = null;
    this.thumbDownSince = undefined;
    this.wristSamples.length = 0;
  }

  private cameraErrorMessage(error: unknown): string {
    if (error instanceof Error && error.message === 'camera-unavailable') {
      return 'Bu tarayıcı kamera erişimini desteklemiyor.';
    }
    if (error instanceof DOMException && error.name === 'NotAllowedError') {
      return 'Kamera erişimi reddedildi. Tarayıcı ayarlarından izin verip yeniden deneyin.';
    }
    if (error instanceof DOMException && ['NotFoundError', 'NotReadableError'].includes(error.name)) {
      return 'Kamera bulunamadı veya başka bir uygulama tarafından kullanılıyor.';
    }
    return 'Hareket tanıma başlatılamadı. Bağlantınızı kontrol edip yeniden deneyin.';
  }
}
