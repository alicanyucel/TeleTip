import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges } from '@angular/core';

@Component({
  selector: 'app-dicom-viewer',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="dicom-viewer-title">
      <article class="viewer-card">
        <header>
          <div>
            <p class="eyebrow">DICOM görüntüleyici</p>
            <h2 id="dicom-viewer-title">{{ title }}</h2>
          </div>
          <button type="button" class="close-button" (click)="closed.emit()" aria-label="Görüntüleyiciyi kapat">
            <i class="fa-solid fa-xmark" aria-hidden="true"></i>
          </button>
        </header>
        <div class="toolbar">
          <button type="button" (click)="reset()">Görünümü sıfırla</button>
          <span>{{ status }}</span>
        </div>
        <div #viewer id="dicom-view-layer" class="dicom-view-layer"></div>
        <p class="viewer-warning">Bu görüntüleyici klinik karar veya tanı aracı değildir. Resmî değerlendirme için yetkili tıbbi görüntüleme sistemi kullanılmalıdır.</p>
      </article>
    </section>
  `,
  styles: [`
    .viewer-card { width:min(1100px, 96vw); max-height:92vh; display:grid; grid-template-rows:auto auto minmax(420px,65vh) auto; gap:.75rem; padding:1rem; border-radius:14px; background:var(--surface); box-shadow:0 20px 50px #0005; }
    header { display:flex; align-items:flex-start; justify-content:space-between; gap:1rem; }
    header h2, header p { margin:0; }
    .eyebrow { color:var(--accent); font-size:.78rem; font-weight:750; }
    .close-button { width:38px; height:38px; display:grid; place-items:center; border:1px solid var(--input-border); border-radius:8px; background:var(--button-bg); }
    .dicom-view-layer { width:100%; height:100%; min-height:420px; border:1px solid var(--border); border-radius:10px; background:#050505; overflow:hidden; }
    .viewer-warning { margin:0; color:var(--muted); font-size:.82rem; }
  `]
})
export class DicomViewerComponent implements OnChanges, OnDestroy {
  @Input() url: string | null = null;
  @Input() title = 'DICOM çalışma';
  @Output() closed = new EventEmitter<void>();
  status = 'Görüntü yükleniyor…';
  private app: import('dwv').App | null = null;

  async ngOnChanges(changes: SimpleChanges): Promise<void> {
    if (changes['url']?.currentValue) await this.openViewer(changes['url'].currentValue);
  }

  ngOnDestroy(): void {
    this.app?.reset();
  }

  reset(): void {
    this.app?.resetZoomPan();
  }

  private async openViewer(url: string): Promise<void> {
    this.status = 'Görüntü yükleniyor…';
    const dwv = await import('dwv');
    this.app?.reset();
    const viewConfig = new dwv.ViewConfig('dicom-view-layer');
    const appOptions = new dwv.AppOptions({ '*': [viewConfig] });
    appOptions.tools = {
      Scroll: { options: undefined },
      WindowLevel: { options: undefined }
    };
    this.app = new dwv.App();
    this.app.init(appOptions);
    this.app.addEventListener('load', () => { this.status = 'Görüntü hazır'; });
    this.app.addEventListener('error', () => { this.status = 'Görüntü yüklenemedi veya biçim desteklenmiyor.'; });
    this.app.loadURLs([url]);
  }
}
