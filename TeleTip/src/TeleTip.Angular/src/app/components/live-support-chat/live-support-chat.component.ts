import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ChangeDetectorRef, Component, ElementRef, EventEmitter, OnDestroy, Output, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { LanguageService } from '../../services/language.service';
import { TranslatePipe } from '../../pipe/translate.pipe';
import { LocalSpeechService } from '../../services/local-speech.service';
import { ProductsService } from '../../services/products.service';
import { VoiceProductFormService } from '../../services/voice-product-form.service';
import { environment } from '../../environments/environment';
import { Subscription } from 'rxjs';

interface SupportLink {
  label: string;
  route: string;
  icon: string;
  category: string;
  description: string;
  keywords: string[];
}

interface ChatEntry {
  id: number;
  sender: 'bot' | 'user';
  text: string;
  time: Date;
  links?: SupportLink[];
  quickReplies?: string[];
}

@Component({
  selector: 'app-live-support-chat',
  imports: [DatePipe, FormsModule, TranslatePipe],
  styles: [`
    .chat-panel {
      position: fixed;
      right: 1.25rem;
      bottom: 4.75rem;
      z-index: 1200;
      width: min(620px, calc(100vw - 2rem));
      height: min(560px, calc(100vh - 6rem));
      display: grid;
      grid-template-rows: auto auto 1fr auto auto;
      background: var(--surface);
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: 16px;
      box-shadow: 0 18px 48px #0004;
      overflow: hidden;
    }
    .chat-panel.expanded {
      width: min(920px, calc(100vw - 2rem));
      height: min(680px, calc(100vh - 6rem));
    }
    .chat-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: .75rem;
      padding: .8rem 1.1rem;
      background: var(--primary-bg);
      color: var(--primary-text);
      cursor: grab;
      user-select: none;
      touch-action: none;
    }
    .chat-header:active { cursor: grabbing; }
    .chat-brand { display: flex; align-items: center; gap: .65rem; }
    .chat-avatar {
      width: 36px; height: 36px; border-radius: 50%;
      display: grid; place-items: center;
      background: color-mix(in srgb, var(--primary-text) 18%, transparent);
      font-size: 1.05rem;
    }
    .chat-title { display: grid; gap: .1rem; }
    .chat-title strong { font-size: .98rem; }
    .chat-status { display: inline-flex; align-items: center; gap: .35rem; font-size: .78rem; opacity: .92; }
    .dot { width: 8px; height: 8px; border-radius: 50%; background: #22c55e; display: inline-block; }
    .header-actions { display: flex; gap: .35rem; }
    .icon-btn {
      width: 32px; height: 32px; border-radius: 8px; border: 0;
      display: grid; place-items: center;
      background: color-mix(in srgb, var(--primary-text) 16%, transparent);
      color: var(--primary-text);
    }
    .category-bar {
      display: flex; flex-wrap: wrap; gap: .4rem; padding: .55rem .85rem;
      background: var(--page-bg); border-bottom: 1px solid var(--border);
    }
    .cat-btn {
      white-space: nowrap; padding: .35rem .7rem; border-radius: 999px;
      border: 1px solid var(--border); background: var(--surface);
      color: var(--muted); font-size: .8rem; font-weight: 600;
    }
    .cat-btn.active { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 14%, var(--surface)); color: var(--accent); }
    .messages {
      overflow-y: auto; padding: .95rem; display: grid; gap: .85rem; align-content: start;
      background: var(--page-bg);
    }
    .msg { display: grid; gap: .4rem; max-width: 90%; }
    .msg.user { justify-self: end; }
    .msg.bot { justify-self: start; }
    .bubble {
      padding: .75rem .95rem; border-radius: 12px; font-size: .9rem; line-height: 1.45;
      white-space: pre-line; border: 1px solid var(--border); background: var(--surface);
    }
    .msg.user .bubble { background: var(--primary-bg); color: var(--primary-text); border-color: var(--primary-bg); }
    .msg-time { font-size: .72rem; color: var(--muted); }
    .msg.user .msg-time { text-align: right; }
    .link-grid { display: flex; flex-wrap: wrap; gap: .45rem; }
    .nav-chip {
      display: inline-flex; align-items: center; gap: .4rem;
      padding: .42rem .72rem; border-radius: 8px;
      border: 1px solid var(--accent); background: var(--surface);
      color: var(--accent); font-size: .82rem; font-weight: 700;
    }
    .nav-chip:hover { background: color-mix(in srgb, var(--accent) 12%, var(--surface)); }
    .quick-row {
      display: flex; flex-wrap: wrap; gap: .4rem; padding: .55rem .85rem;
      border-top: 1px solid var(--border); background: var(--surface);
    }
    .quick-chip {
      padding: .32rem .65rem; border-radius: 999px;
      border: 1px solid var(--input-border); background: var(--page-bg);
      color: var(--text); font-size: .78rem;
    }
    .chat-input {
      display: flex; flex-wrap: wrap; gap: .5rem;
      padding: .75rem .85rem; border-top: 1px solid var(--border); background: var(--surface);
    }
    .chat-input input { flex: 1 1 12rem; min-width: 0; padding: .6rem .8rem; border-radius: 8px; }
    .send-btn, .voice-btn {
      padding: .6rem 1rem; border: 0; border-radius: 8px;
      background: var(--primary-bg); color: var(--primary-text); font-weight: 700;
    }
    .voice-status { flex-basis: 100%; margin: 0; font-size: .82rem; color: var(--muted); }
    .voice-meter { display: flex; align-items: center; gap: .6rem; color: var(--text); font-weight: 600; }
    .voice-meter progress { flex: 1; min-width: 4rem; height: 1rem; accent-color: var(--accent); }
  `],
  template: `
    <section #panel class="chat-panel" [class.expanded]="expanded"
      [style.left.px]="posX" [style.top.px]="posY"
      [style.right]="posX === null ? null : 'auto'" [style.bottom]="posY === null ? null : 'auto'"
      role="dialog" [attr.aria-label]="'Teletıp Canlı Yardım' | t">
      <header class="chat-header" (pointerdown)="startDrag($event)">
        <div class="chat-brand">
          <span class="chat-avatar"><i class="fa-solid fa-headset" aria-hidden="true"></i></span>
          <div class="chat-title">
            <strong>{{ 'Teletıp Canlı Yardım' | t }}</strong>
            <span class="chat-status"><span class="dot"></span> {{ 'Çevrimiçi · Akıllı Yönlendirme' | t }}</span>
          </div>
        </div>
        <div class="header-actions">
          <button type="button" class="icon-btn" (click)="expanded = !expanded" [attr.aria-label]="(expanded ? 'Küçült' : 'Genişlet') | t" [title]="'Genişlet / Küçült' | t">
            <i class="fa-solid" [class.fa-compress]="expanded" [class.fa-expand]="!expanded" aria-hidden="true"></i>
          </button>
          <button type="button" class="icon-btn" (click)="resetChat()" [attr.aria-label]="'Sohbeti temizle' | t" [title]="'Sohbeti temizle' | t">
            <i class="fa-solid fa-trash-can" aria-hidden="true"></i>
          </button>
          <button type="button" class="icon-btn" (click)="stopVoice(); closed.emit()" [attr.aria-label]="'Kapat' | t" [title]="'Kapat' | t">
            <i class="fa-solid fa-xmark" aria-hidden="true"></i>
          </button>
        </div>
      </header>

      <div class="category-bar" role="tablist" [attr.aria-label]="'Yardım kategorileri' | t">
        @for (cat of categories; track cat) {
          <button type="button" class="cat-btn" [class.active]="selectedCategory === cat" (click)="showCategory(cat)">{{ cat | t }}</button>
        }
      </div>

      <div class="messages" aria-live="polite">
        @for (entry of entries; track entry.id) {
          <div class="msg" [class.user]="entry.sender === 'user'" [class.bot]="entry.sender === 'bot'">
            <div class="bubble">{{ entry.text }}</div>
            @if (entry.links?.length) {
              <div class="link-grid">
                @for (link of entry.links; track link.route) {
                  <button type="button" class="nav-chip" (click)="go(link.route)">
                    <i class="fa-solid" [class]="link.icon" aria-hidden="true"></i>
                    {{ link.label | t }}
                  </button>
                }
              </div>
            }
            <span class="msg-time">{{ entry.time | date:'HH:mm' }}</span>
          </div>
        }
        @if (typing) {
          <div class="msg bot"><div class="bubble">{{ 'Canlı destek yanıtlıyor…' | t }}</div></div>
        }
      </div>

      <div class="quick-row">
        @for (prompt of activeQuickReplies; track prompt) {
          <button type="button" class="quick-chip" (click)="ask(prompt)">{{ prompt | t }}</button>
        }
      </div>

      <form class="chat-input" (ngSubmit)="send()">
        <input name="chatDraft" [(ngModel)]="draft" [attr.aria-label]="'Nereye gitmek veya ne yapmak istiyorsunuz?' | t" [placeholder]="'Nereye gitmek veya ne yapmak istiyorsunuz?' | t" autocomplete="off">
        <button type="button" class="voice-btn" (click)="toggleListening()" [attr.aria-pressed]="listening" [attr.aria-label]="(listening || voiceBusy ? 'Dinlemeyi durdur' : 'Sesli komut ver') | t">
          <i class="fa-solid" [class.fa-stop]="listening" [class.fa-microphone]="!listening" aria-hidden="true"></i>
          {{ (listening || voiceBusy ? 'Durdur' : 'Konuş') | t }}
        </button>
        <button type="button" class="voice-btn" (click)="toggleContinuous()" [attr.aria-pressed]="continuous">
          {{ (continuous ? 'Sürekli konuşmayı bitir' : 'Sürekli konuşmayı başlat') | t }}
        </button>
        <button type="button" class="voice-btn" (click)="toggleSpokenReplies()" [attr.aria-pressed]="spokenReplies" [attr.aria-label]="(spokenReplies ? 'Sesli yanıtı kapat' : 'Sesli yanıtı aç') | t">
          <i class="fa-solid" [class.fa-volume-high]="spokenReplies" [class.fa-volume-xmark]="!spokenReplies" aria-hidden="true"></i>
          {{ (spokenReplies ? 'Ses açık' : 'Ses kapalı') | t }}
        </button>
        <button type="submit" class="send-btn" [disabled]="!draft.trim() || typing">{{ 'Gönder' | t }}</button>
        @if (voiceStatus) { <p class="voice-status" role="status">{{ voiceStatus | t }}</p> }
        @if (listening) {
          <label class="voice-status voice-meter">{{ 'Mikrofon seviyesi' | t }} <progress max="100" [value]="voiceLevel"></progress></label>
        }
        @if (voiceTranscript) { <p class="voice-status" aria-live="polite">{{ 'Duyulan:' | t }} {{ voiceTranscript }}</p> }
      </form>
    </section>
  `
})
export class LiveSupportChatComponent implements OnDestroy {
  @ViewChild('panel') private panelRef?: ElementRef<HTMLElement>;
  @Output() closed = new EventEmitter<void>();

  expanded = false;
  typing = false;
  draft = '';
  listening = false;
  spokenReplies = false;
  voiceBusy = false;
  voiceStatus = '';
  voiceTranscript = '';
  voiceLevel = 0;
  continuous = false;
  private voicePreferenceSet = false;
  private voiceOperation = 0;
  private speechOperation = 0;
  private chatGeneration = 0;
  private chatRequest?: Subscription;
  private readonly cancelProductSubscription: Subscription;
  private conversation: { role: 'user' | 'assistant'; content: string }[] = [];
  private productStep: 'name' | 'price' | 'stock' | 'description' | 'confirm' | 'saving' | null = null;
  private productDraft = { name: '', description: '', price: 0, stock: 0 };
  private productUserId = '';
  private destroyed = false;
  selectedCategory = 'Tümü';
  posX: number | null = null;
  posY: number | null = null;
  private nextId = 1;
  private dragOffsetX = 0;
  private dragOffsetY = 0;
  private readonly onPointerMove = (event: PointerEvent) => {
    const el = this.panelRef?.nativeElement;
    if (!el) return;
    const maxX = Math.max(8, window.innerWidth - el.offsetWidth - 8);
    const maxY = Math.max(8, window.innerHeight - el.offsetHeight - 8);
    this.posX = Math.min(maxX, Math.max(8, event.clientX - this.dragOffsetX));
    this.posY = Math.min(maxY, Math.max(8, event.clientY - this.dragOffsetY));
    this.changeDetector.markForCheck();
  };
  private readonly onPointerUp = () => {
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
  };

  readonly categories = ['Tümü', 'Görüşme', 'Sağlık & Ölçüm', 'Görüntüleme', 'Acil & Destek', 'Hesap & Plan'];

  readonly allLinks: SupportLink[] = [
    { label: 'Genel Bakış', route: '/dashboard', icon: 'fa-house', category: 'Tümü', description: 'Ana özet ekranı', keywords: ['ana sayfa', 'özet', 'dashboard', 'genel'] },
    { label: 'Görüşmelerim', route: '/consultations', icon: 'fa-calendar', category: 'Görüşme', description: 'Planlı ve geçmiş görüntülü görüşmeler', keywords: ['görüşme', 'randevu', 'video', 'toplantı', 'canlı'] },
    { label: 'Yeni Görüşme Planla', route: '/consultations/new', icon: 'fa-calendar-plus', category: 'Görüşme', description: 'Yeni doktor görüşmesi oluştur', keywords: ['yeni görüşme', 'randevu al', 'planla', 'oluştur'] },
    { label: 'Bekleme Listesi', route: '/waitlist', icon: 'fa-clock', category: 'Görüşme', description: 'Uygun slotlar için bekleme listesi', keywords: ['bekleme', 'slot', 'sıra', 'waitlist'] },
    { label: 'Doktorlar', route: '/doctors', icon: 'fa-user-doctor', category: 'Görüşme', description: 'Sistemdeki doktorları görüntüle', keywords: ['doktor', 'hekim', 'uzman'] },
    { label: 'Hastalarım', route: '/patients', icon: 'fa-users', category: 'Görüşme', description: 'Hasta kayıtları listesi', keywords: ['hasta', 'hastalar'] },
    { label: 'Bakım Toplantıları', route: '/care-conferences', icon: 'fa-people-group', category: 'Görüşme', description: 'Çoklu doktor bakım konferansları', keywords: ['konferans', 'bakım toplantısı', 'heyet'] },
    { label: 'Takip Görevleri', route: '/care-tasks', icon: 'fa-list-check', category: 'Sağlık & Ölçüm', description: 'Toplantılardan doğan takip görevleri', keywords: ['görev', 'takip', 'aksiyon'] },
    { label: 'Bakım Planları', route: '/care-plans', icon: 'fa-notes-medical', category: 'Sağlık & Ölçüm', description: 'Hedef ve bakım planı takibi', keywords: ['bakım planı', 'hedef', 'plan'] },
    { label: 'Ölçümler', route: '/measurements', icon: 'fa-heart-pulse', category: 'Sağlık & Ölçüm', description: 'Nabız, tansiyon, şeker ölçümleri', keywords: ['ölçüm', 'nabız', 'tansiyon', 'şeker', 'ateş'] },
    { label: 'Ölçüm Analizi', route: '/measurement-insights', icon: 'fa-chart-line', category: 'Sağlık & Ölçüm', description: 'Günlük/haftalık trend ve kapsam analizi', keywords: ['analiz', 'trend', 'grafik', 'istatistik', 'insight'] },
    { label: 'Cihazlar', route: '/iot-devices', icon: 'fa-microchip', category: 'Sağlık & Ölçüm', description: 'Cihaz kaydı, ölçümler ve canlı veri akışı', keywords: ['cihaz', 'alet', 'sensör', 'iot', 'akıllı cihaz', 'telemetri'] },
    { label: 'Belirtilerim', route: '/symptoms', icon: 'fa-clipboard-list', category: 'Sağlık & Ölçüm', description: 'Günlük belirti ve şiddet kaydı', keywords: ['belirti', 'semptom', 'ağrı', 'şikayet'] },
    { label: 'Reçeteler', route: '/prescriptions', icon: 'fa-prescription-bottle-medical', category: 'Görüntüleme', description: 'İlaç ve reçete kayıtları', keywords: ['reçete', 'ilaç', 'doz'] },
    { label: 'Tıbbi Raporlar', route: '/reports', icon: 'fa-file-medical', category: 'Görüntüleme', description: 'Doktor raporları ve imzalar', keywords: ['rapor', 'epikriz', 'sonuç'] },
    { label: 'Yapay Zekâ Analizleri', route: '/analyses', icon: 'fa-microscope', category: 'Görüntüleme', description: 'AI destekli özet ve risk analizleri', keywords: ['yapay zeka', 'ai', 'analiz', 'risk'] },
    { label: 'DICOM Kayıtları', route: '/dicom', icon: 'fa-x-ray', category: 'Görüntüleme', description: 'MR, BT ve röntgen DICOM dosyaları', keywords: ['dicom', 'mr', 'tomografi', 'röntgen', 'görüntü'] },
    { label: 'Radyoloji İş Akışı', route: '/radiology', icon: 'fa-laptop-medical', category: 'Görüntüleme', description: 'Radyoloji istemleri ve rapor onayı', keywords: ['radyoloji', 'tetkik', 'istek'] },
    { label: 'Acil Durum & Ambulans', route: '/emergency', icon: 'fa-truck-medical', category: 'Acil & Destek', description: 'Acil çağrı, canlı konum ve filo takibi', keywords: ['acil', 'ambulans', '112', 'kaza', 'yardım'] },
    { label: 'Bildirimler', route: '/notifications', icon: 'fa-bell', category: 'Acil & Destek', description: 'Okunmamış uyarılar ve tercihler', keywords: ['bildirim', 'uyarı', 'mesaj', 'tercih'] },
    { label: 'Kişisel Veriler (KVKK)', route: '/privacy', icon: 'fa-shield-halved', category: 'Hesap & Plan', description: 'Veri dışa aktarma ve silme talepleri', keywords: ['gizlilik', 'kvkk', 'veri', 'silme', 'export'] },
    { label: 'Abonelik & Planlar', route: '/subscriptions', icon: 'fa-credit-card', category: 'Hesap & Plan', description: 'Aylık/yıllık planlar ve Iyzico ödeme', keywords: ['abonelik', 'plan', 'ödeme', 'fiyat', 'iyzico', 'yıllık', 'aylık'] },
    { label: 'Ürünler', route: '/products', icon: 'fa-box', category: 'Hesap & Plan', description: 'Sağlık ürünleri kataloğu', keywords: ['ürün', 'mağaza', 'paket'] },
    { label: 'Profilim', route: '/profile', icon: 'fa-user', category: 'Hesap & Plan', description: 'Hesap ve profil ayarları', keywords: ['profil', 'hesap', 'bilgilerim'] },
    { label: 'Akıllı Profil', route: '/profile', icon: 'fa-face-smile', category: 'Hesap & Plan', description: 'OCR, yüz duygu analizi, biyometrik fotoğraf ve karbon ayak izi', keywords: ['akıllı profil', 'ocr', 'kimlik', 'duygu', 'yüz', 'biyometrik', 'fotoğraf', 'karbon'] },
    { label: 'Giriş / QR ile Giriş', route: '/login', icon: 'fa-qrcode', category: 'Hesap & Plan', description: 'E-posta veya QR kod ile oturum açma', keywords: ['giriş', 'login', 'qr', 'oturum'] },
    { label: 'QR Girişi Onayla', route: '/qr-approve', icon: 'fa-check-double', category: 'Hesap & Plan', description: 'Başka cihazdaki QR oturumunu onayla', keywords: ['qr onayla', 'onay', 'cihaz bağla'] },
    { label: 'Kişilik eğilimleri testi', route: '/personality-assessment', icon: 'fa-compass', category: 'Sağlık & Ölçüm', description: 'Kişilik eğilimlerini keşfetmek için öz değerlendirme', keywords: ['kişilik', 'kisilik', 'envanter', 'neo pr', 'neo-pr', 'neo pi', 'neo-pi', 'personality'] }
  ];

  activeQuickReplies = [
    'Yeni görüşme nasıl planlarım?',
    'Abonelik fiyatları nedir?',
    'Ölçüm ve cihazlarım nerede?',
    'Kişilik testini nasıl açarım?',
    'Acil durum bildirmek istiyorum',
    'Tüm sayfaları göster'
  ];

  entries: ChatEntry[] = [];

  constructor(
    private readonly auth: AuthService,
    private readonly router: Router,
    private readonly changeDetector: ChangeDetectorRef,
    private readonly language: LanguageService,
    private readonly localSpeech: LocalSpeechService,
    private readonly http: HttpClient,
    private readonly products: ProductsService,
    private readonly voiceProductForm: VoiceProductFormService
  ) {
    this.cancelProductSubscription = this.voiceProductForm.cancelRequested$.subscribe(() => {
      if (this.productStep) this.handleProductCommand('iptal');
    });
    this.resetChat();
  }

  ngOnDestroy(): void {
    if (this.productStep && this.productStep !== 'saving') this.voiceProductForm.finish(false);
    this.destroyed = true;
    this.stopVoice();
    this.chatGeneration++;
    this.chatRequest?.unsubscribe();
    this.cancelProductSubscription.unsubscribe();
    this.onPointerUp();
  }

  private get voiceLocale(): string { return this.language.language() === 'en' ? 'en-US' : 'tr-TR'; }

  async toggleListening(): Promise<void> {
    if (this.voiceBusy) {
      this.stopVoice();
      this.voiceStatus = 'Dinleme durduruldu.';
      return;
    }
    if (this.listening) {
      this.localSpeech.finish();
      return;
    }
    const operation = ++this.voiceOperation;
    this.voiceBusy = true;
    this.voiceTranscript = '';
    this.voiceLevel = 0;
    this.voiceStatus = 'Sesli komut hazırlanıyor…';
    if (!this.voicePreferenceSet) this.spokenReplies = true;
    window.speechSynthesis?.cancel();
    const started = await this.localSpeech.start(this.language.language() === 'en' ? 'en' : 'tr',
      transcript => {
        if (this.destroyed || operation !== this.voiceOperation) return;
        this.listening = false;
        this.voiceBusy = false;
        this.voiceTranscript = '';
        this.handleVoiceCommand(transcript);
        this.changeDetector.markForCheck();
      },
      message => {
        if (this.destroyed || operation !== this.voiceOperation) return;
        this.listening = false;
        this.voiceBusy = false;
        const wasContinuous = this.continuous;
        this.continuous = false;
        if (wasContinuous) this.speak(this.language.translate(message));
        this.voiceStatus = message;
        this.changeDetector.markForCheck();
      },
      text => {
        if (this.destroyed || operation !== this.voiceOperation) return;
        this.voiceTranscript = text;
        this.changeDetector.markForCheck();
      },
      () => {
        if (this.destroyed || operation !== this.voiceOperation) return;
        this.listening = false;
        this.voiceBusy = true;
        this.voiceStatus = 'Sesiniz işleniyor…';
        this.changeDetector.markForCheck();
      },
      level => {
        if (this.destroyed || operation !== this.voiceOperation) return;
        this.voiceLevel = level;
        this.changeDetector.markForCheck();
      }, ...(this.continuous ? [true] as const : [] as const));
    if (!this.destroyed && operation === this.voiceOperation) {
      this.voiceBusy = false;
      this.voiceTranscript = '';
      this.voiceLevel = 0;
      this.listening = started;
      if (started) this.voiceStatus = this.continuous
        ? 'Dinleniyor. Bitirmek için konuşmayı bitir deyin.'
        : 'Dinleniyor. Konuşmanız bitince Durdur’a basın.';
      this.changeDetector.markForCheck();
    }
  }

  stopVoice(): void {
    this.continuous = false;
    this.voiceOperation++;
    this.speechOperation++;
    this.localSpeech.cancel();
    this.listening = false;
    this.voiceBusy = false;
    this.voiceStatus = '';
    this.voiceTranscript = '';
    this.voiceLevel = 0;
    window.speechSynthesis?.cancel();
    if (!this.destroyed) this.changeDetector.markForCheck();
  }

  async toggleContinuous(): Promise<void> {
    if (this.continuous) {
      this.stopVoice();
      return;
    }
    this.stopVoice();
    this.continuous = true;
    this.voicePreferenceSet = true;
    this.spokenReplies = true;
    await this.toggleListening();
  }

  toggleSpokenReplies(): void {
    this.voicePreferenceSet = true;
    if (this.spokenReplies) {
      if (this.continuous) this.stopVoice();
      this.spokenReplies = false;
      this.speechOperation++;
      window.speechSynthesis?.cancel();
      this.voiceStatus = 'Sesli yanıt kapatıldı.';
      return;
    }
    this.spokenReplies = true;
    this.voiceStatus = 'Sesli yanıt açıldı.';
    this.speak(this.language.translate(this.voiceStatus));
  }

  private localVoice(): SpeechSynthesisVoice | undefined {
    const language = this.voiceLocale.split('-')[0];
    return window.speechSynthesis?.getVoices().find(voice =>
      voice.localService && (voice.lang.toLowerCase() === language || voice.lang.toLowerCase().startsWith(language + '-')));
  }

  private speak(text: string): void {
    if (!this.spokenReplies) return;
    if (this.continuous && (this.listening || this.voiceBusy)) {
      this.voiceOperation++;
      this.localSpeech.cancel();
      this.listening = false;
      this.voiceBusy = false;
    }
    const synth = window.speechSynthesis;
    if (!synth || typeof SpeechSynthesisUtterance === 'undefined') {
      this.continuous = false;
      this.voiceStatus = 'Bu dil için cihazda sesli yanıt kullanılamıyor.';
      return;
    }
    const operation = ++this.speechOperation;
    const say = (): boolean => {
      if (operation !== this.speechOperation || !this.spokenReplies) return true;
      const voice = this.localVoice();
      if (!voice) return false;
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = this.voiceLocale;
      utterance.voice = voice;
      utterance.onerror = () => {
        if (operation !== this.speechOperation) return;
        this.continuous = false;
        this.voiceStatus = 'Sesli yanıt çalınamadı.';
        this.changeDetector.markForCheck();
      };
      utterance.onend = () => {
        if (this.continuous && operation === this.speechOperation && !this.destroyed) void this.toggleListening();
      };
      synth.cancel();
      synth.speak(utterance);
      return true;
    };
    if (say()) return;
    const onVoices = (): void => {
      if (say()) {
        clearTimeout(timeout);
        synth.removeEventListener('voiceschanged', onVoices);
      }
    };
    const timeout = setTimeout(() => {
      synth.removeEventListener('voiceschanged', onVoices);
      if (operation !== this.speechOperation) return;
      if (say()) return;
      this.continuous = false;
      this.voiceStatus = 'Bu dil için cihazda sesli yanıt kullanılamıyor.';
      this.changeDetector.markForCheck();
    }, 3000);
    synth.addEventListener('voiceschanged', onVoices);
  }

  private handleVoiceCommand(query: string): void {
    if (this.continuous && /^(?:konuşmayı bitir|konusmayi bitir|stop conversation)$/iu.test(query.trim())) {
      if (this.productStep !== 'saving') {
        if (this.productStep) this.voiceProductForm.finish(false);
        this.productStep = null;
        this.productDraft = { name: '', description: '', price: 0, stock: 0 };
        this.productUserId = '';
      }
      this.stopVoice();
      this.productReply('Sürekli konuşma durduruldu.');
      return;
    }
    if (this.productStep || this.isProductCreateCommand(query)) {
      this.voiceStatus = '';
      this.send(query);
      return;
    }
    const normalized = query.toLocaleLowerCase(this.voiceLocale);
    const isOpenCommand = /(?:^|[^\p{L}])(?:aç|açar|açabilir|open|go to)(?=$|[^\p{L}])/u.test(normalized);
    const isQuestion = /[?？]|(?:^|[^\p{L}])(?:ne|nedir|nasıl|neden|niçin|nerede|kim|misin|mısın|musun|müsün|how|what|why|where|when|who)(?=$|[^\p{L}])/u.test(normalized);
    const implicitLinks = !isOpenCommand && !isQuestion ? this.buildReply(query)?.links : undefined;
    if (!isOpenCommand && implicitLinks?.length !== 1) {
      this.voiceStatus = '';
      this.send(query);
      return;
    }
    this.entries.push({ id: this.nextId++, sender: 'user', text: query, time: new Date() });

    const scores = this.allLinks.map(link => {
      const terms = [link.label, this.language.translate(link.label), ...link.keywords];
      const score = Math.max(0, ...terms.map(term => {
        const words = term.toLocaleLowerCase(this.voiceLocale).split(/\s+/);
        const pattern = words.map(word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+');
        return new RegExp(`(?:^|[^\\p{L}\\p{N}])${pattern}`, 'u').test(normalized) ? term.length : 0;
      }));
      return { link, score };
    });
    const best = Math.max(0, ...scores.map(item => item.score));
    const matches = isOpenCommand
      ? scores.filter(item => item.score === best && best > 0).map(item => item.link)
      : implicitLinks ?? [];
    if (matches.length !== 1) {
      const text = this.language.translate(matches.length
        ? 'Birden fazla sayfa eşleşti. Lütfen sayfanın adını daha açık söyleyin.'
        : 'Sayfa bulunamadı. Lütfen sayfanın adını tekrar söyleyin.');
      this.entries.push({ id: this.nextId++, sender: 'bot', text, time: new Date(), links: matches });
      this.voiceStatus = matches.length ? 'Birden fazla sayfa eşleşti. Lütfen sayfanın adını daha açık söyleyin.' : 'Sayfa bulunamadı. Lütfen sayfanın adını tekrar söyleyin.';
      this.speak(text + (matches.length ? ' ' + matches.map(link => this.language.translate(link.label)).join(', ') : ''));
      return;
    }

    const link = matches[0];
    const alreadyOnPage = this.router.url.split(/[?#]/, 1)[0] === link.route;
    void this.router.navigateByUrl(link.route).then(success => {
      if (this.destroyed) return;
      const onRequestedPage = this.router.url.split(/[?#]/, 1)[0] === link.route;
      if ((!success && !alreadyOnPage) || !onRequestedPage) {
        this.voiceStatus = 'Sayfa açılamadı. Yetkinizi ve bağlantınızı kontrol edin.';
        this.speak(this.language.translate(this.voiceStatus));
      } else {
        const text = this.language.translate('{page} açılıyor.').replace('{page}', this.language.translate(link.label));
        this.entries.push({ id: this.nextId++, sender: 'bot', text, time: new Date() });
        this.voiceStatus = '';
        this.speak(text);
        if (!this.continuous) this.closed.emit();
      }
      this.changeDetector.markForCheck();
    }).catch(() => {
      if (!this.destroyed) {
        this.voiceStatus = 'Sayfa açılamadı. Yetkinizi ve bağlantınızı kontrol edin.';
        this.speak(this.language.translate(this.voiceStatus));
        this.changeDetector.markForCheck();
      }
    });
  }

  startDrag(event: PointerEvent): void {
    if ((event.target as HTMLElement).closest('button')) return;
    const el = this.panelRef?.nativeElement;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    this.posX = rect.left;
    this.posY = rect.top;
    this.dragOffsetX = event.clientX - rect.left;
    this.dragOffsetY = event.clientY - rect.top;
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
  }

  resetChat(): void {
    if (this.productStep === 'saving') {
      this.productReply('Kayıt işlemi sürüyor; lütfen sonucu bekleyin.');
      return;
    }
    if (this.productStep) this.voiceProductForm.finish(false);
    this.productStep = null;
    this.productDraft = { name: '', description: '', price: 0, stock: 0 };
    this.productUserId = '';
    this.chatGeneration++;
    this.chatRequest?.unsubscribe();
    this.conversation = [];
    this.typing = false;
    const user = this.auth.session();
    const greeting = user
      ? this.language.translate('Merhaba {name}! Teletıp Canlı Yardım’a hoş geldiniz ({role} oturumu). Gitmek istediğiniz sayfayı yazabilir veya aşağıdaki kategorilerden seçebilirsiniz.')
        .replace('{name}', user.firstName)
        .replace('{role}', user.role)
      : this.language.translate('Merhaba! Teletıp Canlı Yardım’a hoş geldiniz. Size uygun sayfaya anında geçmek için sorunuzu yazın veya bir kategori seçin.');
    this.entries = [{
      id: this.nextId++,
      sender: 'bot',
      text: greeting,
      time: new Date(),
      links: this.allLinks.slice(0, 6)
    }];
  }

  showCategory(category: string): void {
    this.selectedCategory = category;
    const links = category === 'Tümü'
      ? this.allLinks
      : this.allLinks.filter(link => link.category === category);
    const text = `${this.language.translate(category)} ${this.language.translate('kategorisindeki sayfalar:')}`;
    this.entries.push({
      id: this.nextId++,
      sender: 'bot',
      text,
      time: new Date(),
      links
    });
    this.speak(`${text} ${links.map(link => this.language.translate(link.label)).join(', ')}`);
  }

  ask(prompt: string): void {
    this.send(prompt, true);
  }

  send(prompt = this.draft, localizePrompt = false): void {
    const query = prompt.trim();
    if (!query || this.typing) return;
    this.draft = '';
    this.entries.push({ id: this.nextId++, sender: 'user', text: localizePrompt ? this.language.translate(query) : query, time: new Date() });
    if (this.productStep || this.isProductCreateCommand(query)) {
      this.handleProductCommand(query);
      return;
    }
    this.typing = true;
    this.changeDetector.markForCheck();

    const localReply = this.buildReply(query);
    if (localReply) {
      const generation = this.chatGeneration;
      setTimeout(() => {
        if (generation !== this.chatGeneration) return;
        this.typing = false;
        this.entries.push(localReply);
        this.speak(localReply.text);
        this.changeDetector.markForCheck();
      }, 180);
      return;
    }
    if (query.length > 1000) {
      this.typing = false;
      this.voiceStatus = 'Mesaj en fazla 1000 karakter olabilir.';
      this.changeDetector.markForCheck();
      return;
    }
    const messages = [...this.conversation, { role: 'user' as const, content: query }].slice(-10);
    this.chatRequest = this.http.post<{ text: string }>(`${environment.apiUrl}/support-chat/reply`, {
      language: this.language.language() === 'en' ? 'en' : 'tr',
      messages
    }).subscribe({
      next: response => {
        this.typing = false;
        this.conversation = [...messages, { role: 'assistant' as const, content: response.text }].slice(-9);
        this.entries.push({ id: this.nextId++, sender: 'bot', text: response.text, time: new Date() });
        this.speak(response.text);
        this.changeDetector.markForCheck();
      },
      error: () => {
        this.typing = false;
        const text = this.language.translate('Yerel sohbet şu anda kullanılamıyor. Lütfen daha sonra tekrar deneyin.');
        this.entries.push({ id: this.nextId++, sender: 'bot', text, time: new Date() });
        this.speak(text);
        this.changeDetector.markForCheck();
      }
    });
  }

  go(route: string): void {
    void this.router.navigateByUrl(route);
  }

  private isProductCreateCommand(query: string): boolean {
    return /^(?:(?:yeni )?ürün (?:oluştur|ekle|kaydet|oluşturmak istiyorum|eklemek istiyorum)|ürün formunu doldur|create (?:a |new )?product)$/iu.test(query.trim());
  }

  private productReply(message: string): void {
    const text = this.language.translate(message);
    this.entries.push({ id: this.nextId++, sender: 'bot', text, time: new Date() });
    this.speak(text);
    this.changeDetector.markForCheck();
  }

  private handleProductCommand(query: string): void {
    const value = query.trim();
    const normalized = value.toLocaleLowerCase(this.voiceLocale);
    if (this.productStep === 'saving') {
      this.productReply('Kayıt işlemi sürüyor; lütfen sonucu bekleyin.');
      return;
    }
    if (this.productStep && /^(?:iptal|vazgeç|cancel)$/u.test(normalized)) {
      this.voiceProductForm.finish(false);
      this.productStep = null;
      this.productDraft = { name: '', description: '', price: 0, stock: 0 };
      this.productUserId = '';
      this.productReply('Ürün oluşturma iptal edildi; kayıt yapılmadı.');
      return;
    }
    if (!this.productStep) {
      const session = this.auth.session();
      if (!session) {
        this.productReply('Ürün oluşturmak için önce giriş yapın.');
        return;
      }
      if (!this.voiceProductForm.start()) {
        this.productReply('Ürün formunda kaydedilmemiş değişiklikler var. Önce formu kaydedin veya temizleyin.');
        return;
      }
      this.productUserId = session.userId;
      this.productDraft = { name: '', description: '', price: 0, stock: 0 };
      this.productStep = 'name';
      this.productReply('Yeni ürünün adını söyleyin. İptal etmek için iptal deyin.');
      return;
    }
    if (this.productStep === 'name') {
      const name = value.replace(/^(?:ürün adı|ürünün adı|adı|ismi)\s*[:：]?\s+/iu, '').trim();
      if (!name || name.length > 200) {
        this.productReply('Ürün adı en fazla 200 karakter olmalı. Tekrar söyleyin.');
        return;
      }
      this.productDraft.name = name;
      this.voiceProductForm.update({ ...this.productDraft, price: null, stock: null });
      this.productStep = 'price';
      this.productReply('Ürünün fiyatını söyleyin veya yazın.');
      return;
    }
    if (this.productStep === 'price') {
      const price = this.productNumber(value.replace(/^(?:fiyatı|fiyat|ücret)\s*[:：]?\s+/iu, '').replace(/\s+(?:lira|tl|türk lirası)$/iu, ''));
      if (price === null || price <= 0) {
        this.productReply('Geçerli, sıfırdan büyük bir fiyat girin.');
        return;
      }
      this.productDraft.price = price;
      this.voiceProductForm.update({ ...this.productDraft, stock: null });
      this.productStep = 'stock';
      this.productReply('Stok miktarını söyleyin veya yazın.');
      return;
    }
    if (this.productStep === 'stock') {
      const stock = this.productNumber(value.replace(/^(?:stok miktarı|stok|miktarı)\s*[:：]?\s+/iu, '').replace(/\s+(?:adet|tane)$/iu, ''));
      if (stock === null || !Number.isSafeInteger(stock) || stock > 2147483647) {
        this.productReply('Geçerli, sıfır veya daha büyük tam sayı stok girin.');
        return;
      }

      this.productDraft.stock = stock;
      this.voiceProductForm.update(this.productDraft);
      this.productStep = 'description';
      this.productReply('Ürün açıklamasını söyleyin; boş bırakmak için geç deyin.');
      return;
    }
    if (this.productStep === 'description') {
      this.productDraft.description = /^(?:geç|boş|skip)$/u.test(normalized) ? '' : value.replace(/^(?:açıklaması|açıklama)\s*[:：]?\s+/iu, '').trim();
      this.voiceProductForm.update(this.productDraft);
      this.productStep = 'confirm';
      const summary = this.language.translate('Ürün: {name}. Fiyat: {price}. Stok: {stock}. Açıklama: {description}. Kaydetmek için onayla, vazgeçmek için iptal deyin.')
        .replace('{name}', this.productDraft.name).replace('{price}', String(this.productDraft.price))
        .replace('{stock}', String(this.productDraft.stock))
        .replace('{description}', this.productDraft.description || this.language.translate('boş'));
      this.entries.push({ id: this.nextId++, sender: 'bot', text: summary, time: new Date() });
      this.speak(summary);
      this.changeDetector.markForCheck();
      return;
    }
    if (!/^(?:onayla|confirm)$/u.test(normalized)) {
      this.productReply('Kaydetmek için onayla, vazgeçmek için iptal deyin.');
      return;
    }
    if (this.auth.session()?.userId !== this.productUserId) {
      this.productStep = null;
      this.voiceProductForm.finish(false);
      this.productReply('Oturum değişti. Ürün oluşturmayı yeniden başlatın.');
      return;
    }
    this.productStep = 'saving';
    this.productReply('Ürün kaydediliyor; lütfen sonucu bekleyin.');
    this.products.create({ ...this.productDraft }).subscribe({
      next: () => {
        this.voiceProductForm.finish(true);
        this.productStep = null;
        this.productDraft = { name: '', description: '', price: 0, stock: 0 };
        this.productUserId = '';
        this.productReply('Ürün kaydedildi.');
      },
      error: () => {
        this.voiceProductForm.finish(false);
        this.productStep = null;
        this.productReply('Kayıt sonucu doğrulanamadı. Yeniden denemeden önce ürün listesini kontrol edin.');
      }
    });
  }

  private productNumber(input: string): number | null {
    const text = input.trim().toLocaleLowerCase('tr-TR');
    const numeric = text.replace(',', '.');
    if (/^\d+(?:\.\d+)?$/.test(numeric)) {
      const result = Number(numeric);
      return Number.isFinite(result) ? result : null;
    }
    const parts = text.split(/\s+virgül\s+/);
    if (parts.length > 2) return null;
    const integer = this.turkishInteger(parts[0]);
    if (integer === null) return null;
    if (parts.length === 1) return integer;
    const leadingZeros = parts[1].match(/^(?:sıfır\s+)+/u)?.[0].trim().split(/\s+/).length ?? 0;
    const fractionText = leadingZeros ? parts[1].replace(/^(?:sıfır\s+)+/u, '') : parts[1];
    const fraction = this.turkishInteger(fractionText);
    if (fraction === null) return null;
    return Number(`${integer}.${'0'.repeat(leadingZeros)}${fraction}`);
  }

  private turkishInteger(text: string): number | null {
    const numbers: Record<string, number> = {
      sıfır: 0, bir: 1, iki: 2, üç: 3, dört: 4, beş: 5, altı: 6, yedi: 7, sekiz: 8, dokuz: 9,
      on: 10, yirmi: 20, otuz: 30, kırk: 40, elli: 50, altmış: 60, yetmiş: 70, seksen: 80, doksan: 90
    };
    if (text === 'sıfır') return 0;
    let total = 0;
    let group = 0;
    let previous = 1000;
    let thousands = false;
    for (const word of text.split(/\s+/)) {
      if (word === 'bin' && !thousands && previous <= 1000) {
        total = (group || 1) * 1000;
        group = 0;
        previous = 1000;
        thousands = true;
      } else if (word === 'yüz' && previous > 100 && group < 10) {
        group = (group || 1) * 100;
        previous = 100;
      } else {
        const n = numbers[word];
        const magnitude = n >= 10 ? 10 : 1;
        if (n === undefined || n === 0 || magnitude >= previous) return null;
        group += n;
        previous = magnitude;
      }
    }
    return total + group;
  }

  private buildReply(query: string): ChatEntry | null {
    const q = query.toLocaleLowerCase('tr-TR');
    if (q.includes('tüm sayfa') || q.includes('hepsi') || q.includes('menü') || q.includes('liste')) {
      return {
        id: this.nextId++,
        sender: 'bot',
        text: this.language.translate('Uygulamadaki tüm sayfalara aşağıdan tek tıkla gidebilirsiniz:'),
        time: new Date(),
        links: this.allLinks
      };
    }

    const matches = this.allLinks.filter(link =>
      link.label.toLocaleLowerCase('tr-TR').includes(q) ||
      link.description.toLocaleLowerCase('tr-TR').includes(q) ||
      link.keywords.some(keyword => {
        const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const end = keyword.length <= 3 ? '(?=$|[^\\p{L}\\p{N}])' : '';
        return new RegExp(`(?:^|[^\\p{L}\\p{N}])${escaped}${end}`, 'u').test(q)
          || (q.length >= 4 && keyword.includes(q));
      })
    );

    if (matches.length > 0) {
      const summary = matches.slice(0, 4).map(item => `• ${this.language.translate(item.label)}: ${this.language.translate(item.description)}`).join('\n');
      return {
        id: this.nextId++,
        sender: 'bot',
        text: `${this.language.translate('İsteğinizle eşleşen bölümleri buldum:')}\n${summary}`,
        time: new Date(),
        links: matches.slice(0, 6)
      };
    }

    return null;
  }
}
