import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import Swal from 'sweetalert2';
import { CurrentSubscription, SubscriptionPlan, SubscriptionService } from '../../services/subscription.service';
import { SearchPipe } from '../../pipe/search.pipe';
import { PaginatePipe } from '../../pipe/paginate.pipe';
import { SearchBoxComponent } from '../search-box/search-box.component';

@Component({
  selector: 'app-subscriptions',
  imports: [DatePipe, DecimalPipe, FormsModule, RouterLink, SearchPipe, PaginatePipe, SearchBoxComponent],
  template: `
    <a routerLink="/dashboard">← Genel bakış</a>
    <h1>Abonelik</h1>
    @if (route.snapshot.data['result'] === 'success') {
      <p class="notice">Ödeme sayfasından dönüldü. Kesin abonelik durumu aşağıda sunucudan gösterilir.</p>
    }
    @if (route.snapshot.data['result'] === 'failure') {
      <p class="notice" role="alert">Ödeme tamamlanamadı veya doğrulanamadı. Abonelik durumunuzu kontrol edin.</p>
    }
    <section class="card">
      <h2>Abonelik durumum</h2>
      @if (loadingCurrent) { <p>Durum yükleniyor…</p> }
      @if (currentFailed) { <p role="alert">Durum yüklenemedi. <button type="button" (click)="loadCurrent()">Tekrar dene</button></p> }
      @if (current; as state) {
        <p>{{ state.hasSubscription ? 'Aktif aboneliğiniz var.' : 'Aktif aboneliğiniz yok.' }}</p>
        @if (state.subscription; as subscription) {
          <p>{{ subscription.planName }} · {{ subscription.status }}</p>
          @if (subscription.endsAtUtc) { <p>Bitiş: {{ subscription.endsAtUtc | date:'dd.MM.yyyy HH:mm' }}</p> }
          @if (state.hasSubscription) {
            <button type="button" (click)="cancel(subscription.id)" [disabled]="busy">Aboneliği iptal et</button>
          }
        }
      }
    </section>
    <h2>Planlar</h2>
    <app-search-box [(query)]="query" [(page)]="searchPage" [paginate]="true" [count]="(plans | search:query:['name', 'description']).length" />
    @if (loadingPlans) { <p>Planlar yükleniyor…</p> }
    @if (plansFailed) { <p role="alert">Planlar yüklenemedi. <button type="button" (click)="loadPlans()">Tekrar dene</button></p> }
    @if (!loadingPlans && !plansFailed && plans.length === 0) { <p>Şu anda aktif plan bulunmuyor.</p> }
    <div class="stats">
      @for (plan of (plans | search:query:['name', 'description'] | paginate:searchPage); track plan.id) {
        <article class="card">
          <strong>{{ plan.name }}</strong>
          <span>{{ plan.description }}</span>
          <span>{{ plan.price | number:'1.2-2' }} {{ plan.currency }} / {{ plan.durationMonths }} ay</span>
          <button type="button" (click)="selectedPlan = plan" [disabled]="busy || !current || current.hasSubscription || !!paymentUrl">Bu planı seç</button>
        </article>
      }
    </div>
    @if (paymentUrl) {
      <p class="notice">Ödeme henüz tamamlanmadı. Yönlendirileceğiniz adresin alan adı: {{ paymentHost }}</p>
      <a class="action-link" [href]="paymentUrl" rel="noopener noreferrer">Ödeme sayfasına devam et</a>
    }
    @if (selectedPlan && !paymentUrl) {
      <section class="form-card">
        <h2>{{ selectedPlan.name }} planı</h2>
        <p>Ödeme sağlayıcısına yönlendirilirsiniz. Kart bilgilerinizi bu uygulamaya girmeyin.</p>
        <form #form="ngForm" (ngSubmit)="form.valid && checkout()">
          <label>Kimlik numarası<input name="identity" [(ngModel)]="identityNumber" inputmode="numeric" pattern="[0-9]{11}" maxlength="11" required autocomplete="off"></label>
          <label>Adres<textarea name="address" [(ngModel)]="address" rows="2" required></textarea></label>
          <label>Şehir<input name="city" [(ngModel)]="city" required></label>
          <label>Posta kodu<input name="zipCode" [(ngModel)]="zipCode" required></label>
          <button type="submit" class="primary" [disabled]="form.invalid || busy || !current || current.hasSubscription">Ödeme sayfasını hazırla</button>
        </form>
      </section>
    }
  `
})
export class SubscriptionsComponent implements OnInit {
  plans: SubscriptionPlan[] = [];
  query = '';
  searchPage = 1;
  current: CurrentSubscription | null = null;
  selectedPlan: SubscriptionPlan | null = null;
  identityNumber = '';
  address = '';
  city = '';
  zipCode = '';
  paymentUrl: string | null = null;
  paymentHost = '';
  loadingPlans = false;
  loadingCurrent = false;
  plansFailed = false;
  currentFailed = false;
  busy = false;

  constructor(
    public readonly route: ActivatedRoute,
    private readonly api: SubscriptionService,
    private readonly toastr: ToastrService,
    private readonly changeDetector: ChangeDetectorRef
  ) {}

  ngOnInit(): void { this.loadPlans(); this.loadCurrent(); }

  loadPlans(): void {
    this.loadingPlans = true;
    this.plansFailed = false;
    this.api.plans().subscribe({
      next: plans => { this.plans = plans; this.loadingPlans = false; this.changeDetector.markForCheck(); },
      error: () => { this.plans = []; this.loadingPlans = false; this.plansFailed = true; this.changeDetector.markForCheck(); }
    });
  }

  loadCurrent(): void {
    this.loadingCurrent = true;
    this.currentFailed = false;
    this.current = null;
    this.api.current().subscribe({
      next: current => { this.current = current; this.loadingCurrent = false; this.changeDetector.markForCheck(); },
      error: () => { this.current = null; this.loadingCurrent = false; this.currentFailed = true; this.changeDetector.markForCheck(); }
    });
  }

  checkout(): void {
    if (this.busy || this.paymentUrl || !this.current || this.current.hasSubscription || !this.selectedPlan) return;
    const identityNumber = this.identityNumber.trim();
    const address = this.address.trim();
    const city = this.city.trim();
    const zipCode = this.zipCode.trim();
    if (!/^[0-9]{11}$/.test(identityNumber) || !address || !city || !zipCode) {
      this.toastr.error('Kimlik ve fatura bilgilerini kontrol edin.');
      return;
    }
    this.busy = true;
    this.api.checkout({ planCode: this.selectedPlan.code, identityNumber, address, city, zipCode }).subscribe({
      next: response => {
        this.identityNumber = '';
        this.busy = false;
        try {
          const url = new URL(response.paymentPageUrl);
          if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Invalid payment URL');
          this.paymentUrl = url.href;
          this.paymentHost = url.hostname;
        } catch {
          this.toastr.error('Ödeme sayfası adresi geçersiz. Abonelik durumunuzu kontrol edin.');
          this.loadCurrent();
        }
        this.changeDetector.markForCheck();
      },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }

  async cancel(id: string): Promise<void> {
    if (this.busy || !this.current?.hasSubscription || this.current.subscription?.id !== id) return;
    this.busy = true;
    const result = await Swal.fire({
      title: 'Abonelik iptal edilsin mi?',
      text: 'İptal edildiğinde aboneliğiniz aktif olmaktan çıkar.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Aboneliği iptal et',
      cancelButtonText: 'Vazgeç'
    });
    if (!result.isConfirmed) { this.busy = false; this.changeDetector.markForCheck(); return; }
    this.api.cancel(id).subscribe({
      next: () => { this.busy = false; this.toastr.success('Abonelik iptal edildi.'); this.loadCurrent(); },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }
}
