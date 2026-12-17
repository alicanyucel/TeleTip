import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, Input, OnChanges } from '@angular/core';
import { ToastrService } from 'ngx-toastr';
import Swal from 'sweetalert2';
import { BlockchainNotarization, BlockchainRecordType, BlockchainRegistration, BlockchainService } from '../../services/blockchain.service';
import { LanguageService } from '../../services/language.service';
import { TranslatePipe } from '../../pipe/translate.pipe';

@Component({
  selector: 'app-blockchain-record',
  imports: [DatePipe, TranslatePipe],
  template: `
    <div class="toolbar">
      <button type="button" [disabled]="busy" (click)="load()">{{ 'Zincir kaydını getir' | t }}</button>
      <button type="button" [disabled]="busy" (click)="notarize()">{{ 'Özeti zincire kaydet' | t }}</button>
      <button type="button" [disabled]="busy" (click)="revoke()">{{ 'Zincir kaydını iptal et' | t }}</button>
    </div>
    <p class="muted">{{ 'Zincir kaydını görüntülemek, mevcut verinin bütünlüğünün doğrulandığı anlamına gelmez.' | t }}</p>
    @if (registration; as record) {
      <p>{{ 'Durum' | t }}: {{ (record.isRevoked ? 'İptal edilmiş' : 'Kayıtlı') | t }} · {{ 'Blok' | t }}: {{ record.blockNumber }}</p>
      <p>{{ 'Özet' | t }}: {{ record.recordHash }}</p>
      <p>{{ 'Kayıt zamanı' | t }}: {{ record.registeredAtUtc | date:'dd.MM.yyyy HH:mm' }}</p>
    }
    @if (notarization; as result) {
      <p>{{ (result.alreadyRegistered ? 'Özet zaten kayıtlı.' : 'Özet kaydedildi.') | t }} {{ 'Blok' | t }}: {{ result.blockNumber }}</p>
      <p>{{ 'İşlem' | t }}: {{ result.transactionHash }}</p>
    }
  `
})
export class BlockchainRecordComponent implements OnChanges {
  @Input({ required: true }) recordType!: BlockchainRecordType;
  @Input({ required: true }) recordId!: string;
  @Input() revision = 0;
  registration: BlockchainRegistration | null = null;
  notarization: BlockchainNotarization | null = null;
  busy = false;

  constructor(private readonly api: BlockchainService, private readonly toastr: ToastrService, private readonly changeDetector: ChangeDetectorRef, private readonly language: LanguageService) {}

  ngOnChanges(): void { this.registration = null; this.notarization = null; }

  load(): void {
    if (this.busy) return;
    this.busy = true;
    this.registration = null;
    this.notarization = null;
    const revision = this.revision;
    this.api.registration(this.recordType, this.recordId).subscribe({
      next: value => { if (revision === this.revision) this.registration = value; this.busy = false; this.changeDetector.markForCheck(); },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }

  async notarize(): Promise<void> {
    const result = await Swal.fire({ title: this.language.translate('Kayıt özeti zincire eklensin mi?'), text: this.language.translate('Zincir işlemi geri alınamaz.'), icon: 'warning', showCancelButton: true, confirmButtonText: this.language.translate('Kaydet'), cancelButtonText: this.language.translate('Vazgeç') });
    if (!result.isConfirmed || this.busy) return;
    this.busy = true;
    this.registration = null;
    this.notarization = null;
    const revision = this.revision;
    this.api.notarize(this.recordType, this.recordId).subscribe({
      next: value => { if (revision === this.revision) this.notarization = value; this.busy = false; this.toastr.success(this.language.translate('Zincir işlemi tamamlandı.')); this.changeDetector.markForCheck(); },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }

  async revoke(): Promise<void> {
    const result = await Swal.fire({ title: this.language.translate('Zincir kaydı iptal edilsin mi?'), text: this.language.translate('Kayıt zincirden silinmez; iptal işlemi geçmişte kalır.'), icon: 'warning', showCancelButton: true, confirmButtonText: this.language.translate('İptal et'), cancelButtonText: this.language.translate('Vazgeç') });
    if (!result.isConfirmed || this.busy) return;
    this.busy = true;
    this.registration = null;
    this.notarization = null;
    const revision = this.revision;
    this.api.revoke(this.recordType, this.recordId).subscribe({
      next: value => { if (revision === this.revision) this.registration = value; this.busy = false; this.toastr.success(this.language.translate('Zincir kaydı iptal edildi.')); this.changeDetector.markForCheck(); },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }
}
