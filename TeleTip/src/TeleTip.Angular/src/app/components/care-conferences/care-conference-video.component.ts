import { ChangeDetectorRef, Component, ElementRef, Input, OnDestroy, ViewChild, inject } from '@angular/core';
import { HubConnection, HubConnectionBuilder } from '@microsoft/signalr';
import { AuthService } from '../../services/auth.service';
import { LanguageService } from '../../services/language.service';
import { getHubUrl } from '../../services/mobile-hub-url';
import { TranslatePipe } from '../../pipe/translate.pipe';

interface RemotePeer { id: string; role: string; stream: MediaStream | null; }

const iceServers: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }];

@Component({
  selector: 'app-care-conference-video',
  imports: [TranslatePipe],
  template: `
    <section class="card" aria-labelledby="conf-video-heading">
      <h3 id="conf-video-heading">{{ 'Görüntülü görüşme' | t }}</h3>
      @if (!joined) {
        <p>{{ 'Toplantıya katılmak için kamera ve mikrofon izni gerekir. Yalnızca hasta ve kabul eden doktorlar katılabilir.' | t }}</p>
        <button type="button" (click)="join()" [disabled]="busy">{{ 'Görüntülü toplantıya katıl' | t }}</button>
      } @else {
        <div class="video-grid">
          <figure><video #localVideo autoplay playsinline muted [attr.aria-label]="('Sizin görüntünüz' | t)"></video><figcaption>{{ 'Siz' | t }}</figcaption></figure>
          @for (peer of peers; track peer.id) {
            <figure><video autoplay playsinline [srcObject]="peer.stream" [attr.aria-label]="('Diğer katılımcının görüntüsü' | t)"></video><figcaption>{{ peer.role | t }}</figcaption></figure>
          }
        </div>
        <div class="toolbar">
          <button type="button" (click)="toggle('audio')">{{ micEnabled ? ('Mikrofonu kapat' | t) : ('Mikrofonu aç' | t) }}</button>
          <button type="button" (click)="toggle('video')">{{ cameraEnabled ? ('Kamerayı kapat' | t) : ('Kamerayı aç' | t) }}</button>
          <button type="button" (click)="leave()">{{ 'Toplantıdan ayrıl' | t }}</button>
        </div>
      }
      @if (statusKey) { <p role="status">{{ statusKey | t }}</p> }
    </section>
  `,
  styles: [`
    .video-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 1rem; }
    video { width: 100%; background: #000; border-radius: 8px; }
  `]
})
export class CareConferenceVideoComponent implements OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly language = inject(LanguageService);
  @Input({ required: true }) conferenceId!: string;
  @ViewChild('localVideo') private set localVideoRef(ref: ElementRef<HTMLVideoElement> | undefined) {
    if (ref && this.localStream) ref.nativeElement.srcObject = this.localStream;
  }

  joined = false;
  busy = false;
  micEnabled = true;
  cameraEnabled = true;
  statusKey = '';
  peers: RemotePeer[] = [];
  private hub: HubConnection | null = null;
  private localStream: MediaStream | null = null;
  private connections = new Map<string, RTCPeerConnection>();
  private pendingIce = new Map<string, RTCIceCandidateInit[]>();

  async join(): Promise<void> {
    if (this.auth.isDemo()) { this.statusKey = 'Demo modunda canlı bağlantı kullanılamaz.'; return; }
    this.busy = true;
    this.statusKey = 'Kamera ve mikrofon hazırlanıyor…';
    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
    } catch {
      this.statusKey = 'Kamera veya mikrofona erişilemedi. Tarayıcı izinlerini kontrol edin.';
      this.busy = false;
      return;
    }
    const hub = new HubConnectionBuilder()
      .withUrl(getHubUrl('care-conference'), { accessTokenFactory: () => this.auth.getToken() ?? '' })
      .build();
    this.hub = hub;
    hub.on('ConferenceJoined', (m: { peers: { connectionId: string; role: string }[] }) => {
      m.peers.forEach(p => { this.addPeer(p.connectionId, p.role); void this.createOffer(p.connectionId); });
    });
    hub.on('PeerJoined', (m: { connectionId: string; role: string }) => this.addPeer(m.connectionId, m.role));
    hub.on('PeerLeft', (id: string) => this.removePeer(id));
    hub.on('SignalReceived', (m: { from: string; kind: string; payload: string }) => void this.onSignal(m.from, m.kind, m.payload));
    hub.onclose(() => { if (this.joined) { this.statusKey = 'Canlı bağlantı kesildi.'; this.teardown(); this.cdr.markForCheck(); } });
    try {
      await hub.start();
      this.joined = true;
      this.cdr.detectChanges();
      await hub.invoke('JoinConference', this.conferenceId);
      this.statusKey = 'Diğer katılımcılar bekleniyor…';
    } catch {
      this.statusKey = 'Toplantıya katılınamadı. Yetkinizi ve toplantı durumunu kontrol edin.';
      this.teardown();
    }
    this.busy = false;
    this.cdr.markForCheck();
  }

  leave(): void {
    this.teardown();
    this.statusKey = 'Toplantıdan ayrıldınız.';
  }

  toggle(kind: 'audio' | 'video'): void {
    if (kind === 'audio') this.micEnabled = !this.micEnabled; else this.cameraEnabled = !this.cameraEnabled;
    const enabled = kind === 'audio' ? this.micEnabled : this.cameraEnabled;
    this.localStream?.getTracks().filter(t => t.kind === kind).forEach(t => { t.enabled = enabled; });
  }

  ngOnDestroy(): void { this.teardown(); }

  private addPeer(id: string, role: string): void {
    if (this.peers.some(p => p.id === id)) return;
    this.peers = [...this.peers, { id, role: role === 'Patient' ? 'Hasta' : 'Doktor', stream: null }];
    this.statusKey = '';
    this.cdr.markForCheck();
  }

  private removePeer(id: string): void {
    this.connections.get(id)?.close();
    this.connections.delete(id);
    this.pendingIce.delete(id);
    this.peers = this.peers.filter(p => p.id !== id);
    this.cdr.markForCheck();
  }

  private createPeer(id: string): RTCPeerConnection {
    const existing = this.connections.get(id);
    if (existing) return existing;
    const peer = new RTCPeerConnection({ iceServers });
    const stream = this.localStream;
    stream?.getTracks().forEach(t => peer.addTrack(t, stream));
    peer.onicecandidate = e => {
      if (e.candidate) void this.signal(id, 'ice', JSON.stringify(e.candidate.toJSON()));
    };
    peer.ontrack = e => {
      const remote = e.streams[0] ?? new MediaStream([e.track]);
      this.peers = this.peers.map(p => p.id === id ? { ...p, stream: remote } : p);
      this.cdr.markForCheck();
    };
    peer.onconnectionstatechange = () => {
      if (peer.connectionState === 'failed') { this.statusKey = 'Görüntülü bağlantı kurulamadı.'; this.cdr.markForCheck(); }
    };
    this.connections.set(id, peer);
    return peer;
  }

  // The newcomer offers to every existing peer, so each pair negotiates exactly once.
  private async createOffer(id: string): Promise<void> {
    try {
      const peer = this.createPeer(id);
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      await this.signal(id, 'offer', offer.sdp ?? '');
    } catch { this.statusKey = 'Görüntülü bağlantı kurulamadı.'; this.cdr.markForCheck(); }
  }

  private async onSignal(from: string, kind: string, payload: string): Promise<void> {
    try {
      const peer = this.createPeer(from);
      if (kind === 'offer') {
        await peer.setRemoteDescription({ type: 'offer', sdp: payload });
        await this.flushIce(from, peer);
        const answer = await peer.createAnswer();
        await peer.setLocalDescription(answer);
        await this.signal(from, 'answer', answer.sdp ?? '');
      } else if (kind === 'answer') {
        await peer.setRemoteDescription({ type: 'answer', sdp: payload });
        await this.flushIce(from, peer);
      } else if (kind === 'ice') {
        const candidate = JSON.parse(payload) as RTCIceCandidateInit;
        if (peer.remoteDescription) await peer.addIceCandidate(candidate).catch((): void => undefined);
        else this.pendingIce.set(from, [...(this.pendingIce.get(from) ?? []), candidate]);
      }
    } catch { this.statusKey = 'Görüntülü bağlantı kurulamadı.'; this.cdr.markForCheck(); }
  }

  private async flushIce(id: string, peer: RTCPeerConnection): Promise<void> {
    for (const c of this.pendingIce.get(id) ?? []) await peer.addIceCandidate(c).catch((): void => undefined);
    this.pendingIce.delete(id);
  }

  private signal(target: string, kind: string, payload: string): Promise<void> {
    return this.hub?.invoke('SendSignal', this.conferenceId, target, kind, payload) ?? Promise.resolve();
  }

  private teardown(): void {
    this.joined = false;
    this.connections.forEach(c => c.close());
    this.connections.clear();
    this.pendingIce.clear();
    this.peers = [];
    this.localStream?.getTracks().forEach(t => t.stop());
    this.localStream = null;
    const hub = this.hub;
    this.hub = null;
    void hub?.stop();
  }
}
