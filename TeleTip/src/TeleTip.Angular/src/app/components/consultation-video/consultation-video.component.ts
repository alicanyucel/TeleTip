import { LanguageService } from '../../services/language.service';
import { TranslatePipe } from '../../pipe/translate.pipe';
import { ChangeDetectorRef, Component, ElementRef, Input, OnDestroy, OnInit, ViewChild, inject } from '@angular/core';
import { AuthService } from '../../services/auth.service';
import { ConsultationRealtimeService } from '../../services/consultation-realtime.service';

const iceServers: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }];

@Component({
  selector: 'app-consultation-video',
  imports: [TranslatePipe],
  template: `
    <section class="card" aria-labelledby="video-heading">
      <h2 id="video-heading">{{ 'Görüntülü görüşme' | t }}</h2>
      @if (mediaError) { <p role="alert">{{ mediaError | t }}</p> }
      <div class="video-grid">
        <figure><video #localVideo autoplay playsinline muted [attr.aria-label]="('Sizin görüntünüz' | t)"></video><figcaption>{{ 'Siz' | t }}</figcaption></figure>
        <figure><video #remoteVideo autoplay playsinline [attr.aria-label]="('Diğer katılımcının görüntüsü' | t)"></video><figcaption>{{ 'Diğer katılımcı' | t }}</figcaption></figure>
      </div>
      <p role="status">{{ statusText }}</p>
      <div class="toolbar">
        <button type="button" (click)="toggleMicrophone()">{{ micEnabled ? ('Mikrofonu kapat' | t) : ('Mikrofonu aç' | t) }}</button>
        <button type="button" (click)="toggleCamera()">{{ cameraEnabled ? ('Kamerayı kapat' | t) : ('Kamerayı aç' | t) }}</button>
      </div>
    </section>
  `,
  styles: [`
    .video-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 1rem; }
    video { width: 100%; background: #000; border-radius: 8px; }
  `]
})
export class ConsultationVideoComponent implements OnInit, OnDestroy {
  private readonly language = inject(LanguageService);
  @Input({ required: true }) consultationId!: string;
  @ViewChild('localVideo', { static: true }) private localVideo!: ElementRef<HTMLVideoElement>;
  @ViewChild('remoteVideo', { static: true }) private remoteVideo!: ElementRef<HTMLVideoElement>;

  private readonly realtime = inject(ConsultationRealtimeService);
  private readonly auth = inject(AuthService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private localStream: MediaStream | null = null;
  private peer: RTCPeerConnection | null = null;
  private pendingIce: RTCIceCandidateInit[] = [];
  private pendingOffer: string | null = null;
  private remotePresent = false;
  private destroyed = false;
  mediaError = '';
  private statusKey = 'Kamera ve mikrofon hazırlanıyor…';
  get statusText(): string { return this.language.translate(this.statusKey); }
  micEnabled = true;
  cameraEnabled = true;

  async ngOnInit(): Promise<void> {
    this.realtime.listenForSignals({
      joined: participantCount => {
        if (participantCount > 1) this.remotePresent = true;
        else this.resetRemote();
        this.offerIfReady();
      },
      participantJoined: role => {
        if (!this.isRemoteRole(role)) return;
        this.remotePresent = true;
        this.offerIfReady();
      },
      participantLeft: role => {
        if (!this.isRemoteRole(role)) return;
        this.resetRemote();
        this.setStatus('Diğer katılımcı görüşmeden ayrıldı.');
      },
      offer: sdp => { this.pendingOffer = sdp; void this.answerPendingOffer(); },
      answer: sdp => void this.applyAnswer(sdp),
      iceCandidate: candidate => void this.addRemoteCandidate(candidate)
    });

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
      if (this.destroyed) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      this.localStream = stream;
      this.localVideo.nativeElement.srcObject = stream;
      this.setStatus('Diğer katılımcı bekleniyor…');
    } catch {
      this.mediaError = 'Kamera veya mikrofona erişilemedi. Tarayıcı izinlerini kontrol edin.';
      this.setStatus('Görüntülü görüşme başlatılamadı.');
      return;
    }
    await this.answerPendingOffer();
    this.offerIfReady();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.realtime.listenForSignals(null);
    this.closePeer();
    this.localStream?.getTracks().forEach(track => track.stop());
    this.localStream = null;
    this.localVideo.nativeElement.srcObject = null;
  }

  toggleMicrophone(): void {
    this.micEnabled = !this.micEnabled;
    this.setTrackEnabled('audio', this.micEnabled);
  }

  toggleCamera(): void {
    this.cameraEnabled = !this.cameraEnabled;
    this.setTrackEnabled('video', this.cameraEnabled);
  }

  private get isDoctor(): boolean {
    return this.auth.session()?.role === 'Doctor';
  }

  private isRemoteRole(role: string): boolean {
    return role !== this.auth.session()?.role;
  }

  // Only the doctor creates offers, so the peer connection is never negotiated from both sides at once.
  private offerIfReady(): void {
    if (!this.isDoctor || !this.localStream || !this.remotePresent) return;
    void this.createOffer();
  }

  private async createOffer(): Promise<void> {
    const peer = this.createPeer();
    try {
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      await this.realtime.sendOffer(this.consultationId, offer.sdp ?? '');
      this.setStatus('Bağlantı kuruluyor…');
    } catch {
      this.setStatus('Görüntülü bağlantı kurulamadı.');
    }
  }

  private async answerPendingOffer(): Promise<void> {
    const sdp = this.pendingOffer;
    if (!sdp || !this.localStream) return;
    this.pendingOffer = null;
    const peer = this.createPeer();
    try {
      await peer.setRemoteDescription({ type: 'offer', sdp });
      await this.flushPendingIce(peer);
      const answer = await peer.createAnswer();
      await peer.setLocalDescription(answer);
      await this.realtime.sendAnswer(this.consultationId, answer.sdp ?? '');
      this.setStatus('Bağlantı kuruluyor…');
    } catch {
      this.setStatus('Görüntülü bağlantı kurulamadı.');
    }
  }

  private async applyAnswer(sdp: string): Promise<void> {
    const peer = this.peer;
    if (!peer || peer.signalingState !== 'have-local-offer') return;
    try {
      await peer.setRemoteDescription({ type: 'answer', sdp });
      await this.flushPendingIce(peer);
    } catch {
      this.setStatus('Görüntülü bağlantı kurulamadı.');
    }
  }

  private async addRemoteCandidate(candidate: RTCIceCandidateInit): Promise<void> {
    const peer = this.peer;
    // Candidates can arrive before the matching description; they are buffered until it is applied.
    if (!peer || !peer.remoteDescription) {
      this.pendingIce.push(candidate);
      return;
    }
    await this.addCandidate(peer, candidate);
  }

  private async flushPendingIce(peer: RTCPeerConnection): Promise<void> {
    for (const candidate of this.pendingIce.splice(0)) await this.addCandidate(peer, candidate);
  }

  private async addCandidate(peer: RTCPeerConnection, candidate: RTCIceCandidateInit): Promise<void> {
    try {
      await peer.addIceCandidate(candidate);
    } catch {
      // A stale candidate from a replaced connection is expected and safe to ignore.
    }
  }

  private createPeer(): RTCPeerConnection {
    this.closePeer();
    const peer = new RTCPeerConnection({ iceServers });
    const stream = this.localStream;
    stream?.getTracks().forEach(track => peer.addTrack(track, stream));
    peer.onicecandidate = event => {
      if (!event.candidate) return;
      this.realtime.sendIceCandidate(this.consultationId, event.candidate.toJSON())
        .catch(() => this.setStatus('Bağlantı bilgisi gönderilemedi.'));
    };
    peer.ontrack = event => {
      this.remoteVideo.nativeElement.srcObject = event.streams[0] ?? new MediaStream([event.track]);
    };
    peer.onconnectionstatechange = () => {
      if (peer.connectionState === 'connected') this.setStatus('Görüntülü görüşme bağlı.');
      else if (peer.connectionState === 'failed') this.setStatus('Görüntülü bağlantı kurulamadı.');
    };
    this.peer = peer;
    return peer;
  }

  private closePeer(): void {
    const peer = this.peer;
    if (!peer) return;
    peer.onicecandidate = null;
    peer.ontrack = null;
    peer.onconnectionstatechange = null;
    peer.close();
    this.peer = null;
    this.remoteVideo.nativeElement.srcObject = null;
  }

  private resetRemote(): void {
    this.remotePresent = false;
    this.pendingOffer = null;
    this.pendingIce = [];
    this.closePeer();
  }

  private setTrackEnabled(kind: 'audio' | 'video', enabled: boolean): void {
    this.localStream?.getTracks()
      .filter(track => track.kind === kind)
      .forEach(track => { track.enabled = enabled; });
  }

  private setStatus(text: string): void {
    this.statusKey = text;
    this.changeDetector.markForCheck();
  }
}
