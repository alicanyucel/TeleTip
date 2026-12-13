import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, Input } from '@angular/core';
import { ToastrService } from 'ngx-toastr';
import Swal from 'sweetalert2';
import { BlockchainNotarization, BlockchainRecordType, BlockchainRegistration, BlockchainService } from '../../services/blockchain.service';

@Component({
  selector: 'app-blockchain-record',
  imports: [DatePipe],
  template: `
    <div class="toolbar">
      <button type="button" [disabled]="busy" (click)="load()">Zincir kaydını getir</button>
      <button type="button" [disabled]="busy" (click)="notarize()">Özeti zincire kaydet</button>
      <button type="button" [disabled]="busy" (click)="revoke()">Zincir kaydını iptal et</button>
    </div>
    <p class="muted">Zincir kaydını görüntülemek, mevcut verinin bütünlüğünün doğrulandığı anlamına gelmez.</p>
    @if (registration; as record) {
      <p>Durum: {{ record.isRevoked ? 'İptal edilmiş' : 'Kayıtlı' }} · Blok: {{ record.blockNumber }}</p>
      <p>Özet: {{ record.recordHash }}</p>
      <p>Kayıt zamanı: {{ record.registeredAtUtc | date:'dd.MM.yyyy HH:mm' }}</p>
    }
    @if (notarization; as result) {
      <p>{{ result.alreadyRegistered ? 'Özet zaten kayıtlı.' : 'Özet kaydedildi.' }} Blok: {{ result.blockNumber }}</p>
      <p>İşlem: {{ result.transactionHash }}</p>
    }
  `
})
export class BlockchainRecordComponent {
  @Input({ required: true }) recordType!: BlockchainRecordType;
  @Input({ required: true }) recordId!: string;
  registration: BlockchainRegistration | null = null;
  notarization: BlockchainNotarization | null = null;
  busy = false;

  constructor(private readonly api: BlockchainService, private readonly toastr: ToastrService, private readonly changeDetector: ChangeDetectorRef) {}

  load(): void {
    if (this.busy) return;
    this.busy = true;
    this.registration = null;
    this.notarization = null;
    this.api.registration(this.recordType, this.recordId).subscribe({
      next: value => { this.registration = value; this.busy = false; this.changeDetector.markForCheck(); },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }

  async notarize(): Promise<void> {
    const result = await Swal.fire({ title: 'Kayıt özeti zincire eklensin mi?', text: 'Zincir işlemi geri alınamaz.', icon: 'warning', showCancelButton: true, confirmButtonText: 'Kaydet', cancelButtonText: 'Vazgeç' });
    if (!result.isConfirmed || this.busy) return;
    this.busy = true;
    this.registration = null;
    this.notarization = null;
    this.api.notarize(this.recordType, this.recordId).subscribe({
      next: value => { this.notarization = value; this.busy = false; this.toastr.success('Zincir işlemi tamamlandı.'); this.changeDetector.markForCheck(); },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }

  async revoke(): Promise<void> {
    const result = await Swal.fire({ title: 'Zincir kaydı iptal edilsin mi?', text: 'Kayıt zincirden silinmez; iptal işlemi geçmişte kalır.', icon: 'warning', showCancelButton: true, confirmButtonText: 'İptal et', cancelButtonText: 'Vazgeç' });
    if (!result.isConfirmed || this.busy) return;
    this.busy = true;
    this.registration = null;
    this.notarization = null;
    this.api.revoke(this.recordType, this.recordId).subscribe({
      next: value => { this.registration = value; this.busy = false; this.toastr.success('Zincir kaydı iptal edildi.'); this.changeDetector.markForCheck(); },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }
}
