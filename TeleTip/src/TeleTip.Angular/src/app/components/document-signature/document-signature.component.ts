import { LanguageService } from '../../services/language.service';
import { TranslatePipe } from '../../pipe/translate.pipe';
import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, Input, OnChanges, inject } from '@angular/core';
import Swal from 'sweetalert2';
import { AuthService } from '../../services/auth.service';
import { DocumentSignature, DocumentSignatureVerification, SignableDocument, TelecareMutationsService } from '../../services/telecare-mutations.service';

@Component({
  selector: 'app-document-signature',
  imports: [TranslatePipe, DatePipe],
  template: `
    <div class="toolbar">
      <button type="button" [disabled]="busy" (click)="verify()">{{ 'Bütünlük imzasını kontrol et' | t }}</button>
      @if (auth.session()?.role === 'Doctor' || auth.session()?.role === 'Admin') {
        <button type="button" [disabled]="busy" (click)="sign()">{{ 'Bütünlük imzası oluştur' | t }}</button>
      }
    </div>
    <p class="muted">{{ 'Bu işlem sunucu bütünlük imzasıdır; resmi e-imza veya e-reçete değildir.' | t }}</p>
    @if (verification; as result) {
      <p role="status">{{ result.isValid ? ('İmza geçerli ve kayıtla eşleşiyor.' | t) : ('İmza bulunmuyor veya kayıtla eşleşmiyor.' | t) }}</p>
      @if (result.signedAtUtc) { <p>{{ 'İmza zamanı:' | t }} {{ result.signedAtUtc | date:'dd.MM.yyyy HH:mm' }}</p> }
    }
    @if (signature; as result) {
      <p role="status">{{ 'Bütünlük imzası oluşturuldu.' | t }} {{ result.scopeWarning }}</p>
    }
  `
})
export class DocumentSignatureComponent implements OnChanges {
  private readonly language = inject(LanguageService);
  @Input({ required: true }) resource!: SignableDocument;
  @Input({ required: true }) recordId!: string;
  @Input() revision = 0;
  busy = false;
  verification: DocumentSignatureVerification | null = null;
  signature: DocumentSignature | null = null;

  constructor(
    public readonly auth: AuthService,
    private readonly api: TelecareMutationsService,
    private readonly changeDetector: ChangeDetectorRef,
  ) {}

  ngOnChanges(): void { this.signature = null; this.verification = null; }

  verify(): void {
    if (this.busy) return;
    this.busy = true; this.signature = null; this.verification = null;
    const revision = this.revision;
    this.api.verifySignature(this.resource, this.recordId).subscribe({
      next: result => { this.busy = false; if (revision === this.revision) this.verification = result; this.changeDetector.markForCheck(); },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }

  async sign(): Promise<void> {
    const result = await Swal.fire({
      title: this.language.translate('Bütünlük imzası oluşturulsun mu?'),
      text: this.language.translate('Bu işlem resmi e-imza veya e-reçete yerine geçmez.'),
      icon: 'warning', showCancelButton: true, confirmButtonText: this.language.translate('Oluştur'), cancelButtonText: this.language.translate('Vazgeç')
    });
    if (!result.isConfirmed || this.busy) return;
    this.busy = true; this.signature = null; this.verification = null;
    const revision = this.revision;
    this.api.sign(this.resource, this.recordId).subscribe({
      next: value => { this.busy = false; if (revision === this.revision) this.signature = value; this.changeDetector.markForCheck(); },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }
}
