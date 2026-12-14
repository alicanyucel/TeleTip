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
  styles: [`
    .page-header { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-end; gap: 1rem; margin: .75rem 0 1.5rem; }
    .page-header h1 { margin: 0 0 .25rem; }
    .page-header p { margin: 0; color: var(--muted); }
    .ghost-btn { display: inline-flex; align-items: center; gap: .45rem; padding: .5rem .9rem; border: 1px solid var(--input-border); border-radius: 8px; background: var(--button-bg); color: var(--text); font-weight: 600; }
    .status-card { display: grid; gap: 1rem; margin-bottom: 2rem; border-radius: 12px; }
    .status-top { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: .75rem; }
    .status-top h2 { margin: 0; font-size: 1.2rem; }
    .badge { display: inline-flex; align-items: center; gap: .35rem; padding: .28rem .7rem; border-radius: 999px; font-size: .85rem; font-weight: 700; border: 1px solid var(--border); background: var(--page-bg); color: var(--muted); }
    .badge.active { border-color: #15803d; background: color-mix(in srgb, #16a34a 14%, var(--surface)); color: #166534; }
    :host-context([data-theme='dark']) .badge.active { color: #86efac; }
    .meta-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: .75rem; padding-top: .5rem; border-top: 1px solid var(--border); }
    .meta-item { display: grid; gap: .2rem; }
    .meta-item small { font-size: .8rem; color: var(--muted); }
    .meta-item strong { font-size: .98rem; }
    .danger-btn { display: inline-flex; align-items: center; gap: .45rem; padding: .55rem .95rem; border: 1px solid #b42318; border-radius: 8px; background: transparent; color: #b42318; font-weight: 600; justify-self: start; }
    :host-context([data-theme='dark']) .danger-btn { border-color: #f97066; color: #fecdc9; }
    .section-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 1rem; margin-top: .5rem; }
    .section-head h2 { margin: 0; }
    .plans-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 1.15rem; margin: 1rem 0 2rem; }
    .plan-card { display: flex; flex-direction: column; justify-content: space-between; gap: 1rem; padding: 1.35rem; background: var(--surface); border: 1px solid var(--border); border-radius: 12px; box-shadow: var(--card-shadow); transition: border-color .15s, transform .15s; }
    .plan-card:hover { border-color: var(--accent); transform: translateY(-2px); }
    .plan-card.selected { border: 2px solid var(--accent); box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 18%, transparent); }
    .plan-head { display: flex; justify-content: space-between; align-items: flex-start; gap: .5rem; }
    .plan-head h3 { margin: 0; font-size: 1.15rem; }
    .duration-pill { padding: .2rem .55rem; border-radius: 6px; font-size: .78rem; font-weight: 700; background: color-mix(in srgb, var(--accent) 12%, var(--surface)); color: var(--accent); white-space: nowrap; }
    .plan-desc { margin: 0; color: var(--muted); font-size: .92rem; line-height: 1.45; }
    .price-block { display: grid; gap: .15rem; padding: .75rem 0; border-top: 1px solid var(--border); border-bottom: 1px solid var(--border); }
    .price-main { font-size: 1.65rem; font-weight: 800; color: var(--accent); letter-spacing: -.02em; }
    .price-sub { font-size: .82rem; color: var(--muted); }
    .plan-features { list-style: none; padding: 0; margin: 0; display: grid; gap: .45rem; font-size: .88rem; color: var(--text); }
    .plan-features li { display: flex; align-items: center; gap: .5rem; }
    .plan-features i { color: var(--accent); }
    .select-btn { width: 100%; padding: .7rem 1rem; border-radius: 8px; border: 1px solid var(--accent); background: var(--button-bg); color: var(--accent); font-weight: 700; }
    .plan-card.selected .select-btn, .select-btn.active { background: var(--primary-bg); color: var(--primary-text); border-color: var(--primary-bg); }
    .checkout-card { max-width: 760px; border-radius: 12px; box-shadow: var(--card-shadow); }
    .selected-banner { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: .75rem; padding: .9rem 1rem; margin-bottom: 1.1rem; border-radius: 8px; background: color-mix(in srgb, var(--accent) 10%, var(--surface)); border: 1px solid color-mix(in srgb, var(--accent) 35%, var(--border)); }
    .form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 1rem; }
    .full-span { grid-column: 1 / -1; }
    .security-note { display: flex; align-items: center; gap: .6rem; margin: 0; padding: .75rem .9rem; border-radius: 8px; background: var(--page-bg); color: var(--muted); font-size: .88rem; }
    .payment-card { max-width: 680px; display: grid; gap: .9rem; border-radius: 12px; border-left: 4px solid var(--accent); }
    .payment-actions { display: flex; flex-wrap: wrap; gap: .75rem; align-items: center; }
    .primary-link { display: inline-flex; align-items: center; gap: .5rem; padding: .75rem 1.2rem; border-radius: 8px; background: var(--primary-bg); color: var(--primary-text); text-decoration: none; font-weight: 700; }
  `],
  template: `
    <a routerLink="/dashboard">← Genel bakış</a>
    <header class="page-header">
      <div>
        <h1>Abonelik ve Planlar</h1>
        <p>Size uygun teletıp planını seçin, mevcut aboneliğinizi yönetin ve ödemelerinizi güvenle tamamlayın.</p>
      </div>
      <button type="button" class="ghost-btn" (click)="refreshAll()" [disabled]="loadingCurrent || loadingPlans || busy">
        <i class="fa-solid fa-rotate-right" aria-hidden="true"></i> Durumu yenile
      </button>
    </header>

    @if (route.snapshot.data['result'] === 'success') {
      <p class="notice"><i class="fa-solid fa-circle-check" aria-hidden="true"></i> Ödeme sayfasından dönüldü. Kesin abonelik durumu aşağıda sunucudan gösterilir.</p>
    }
    @if (route.snapshot.data['result'] === 'failure') {
      <p class="notice" role="alert"><i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i> Ödeme tamamlanamadı veya doğrulanamadı. Abonelik durumunuzu kontrol edin.</p>
    }

    <section class="card status-card">
      <div class="status-top">
        <h2><i class="fa-solid fa-id-card" aria-hidden="true"></i> Abonelik durumum</h2>
        @if (current; as state) {
          <span class="badge" [class.active]="state.hasSubscription">
            <i class="fa-solid" [class.fa-circle-check]="state.hasSubscription" [class.fa-circle-minus]="!state.hasSubscription" aria-hidden="true"></i>
            {{ state.hasSubscription ? 'Aktif Abonelik' : 'Aktif Abonelik Yok' }}
          </span>
        }
      </div>

      @if (loadingCurrent) { <p class="muted">Durum yükleniyor…</p> }
      @if (currentFailed) { <p role="alert">Durum yüklenemedi. <button type="button" (click)="loadCurrent()">Tekrar dene</button></p> }
      @if (current; as state) {
        @if (state.subscription; as subscription) {
          <div class="meta-grid">
            <div class="meta-item">
              <small>Plan</small>
              <strong>{{ subscription.planName }}</strong>
            </div>
            <div class="meta-item">
              <small>Durum</small>
              <strong>{{ subscription.status }}</strong>
            </div>
            @if (subscription.startedAtUtc) {
              <div class="meta-item">
                <small>Başlangıç</small>
                <strong>{{ subscription.startedAtUtc | date:'dd.MM.yyyy HH:mm' }}</strong>
              </div>
            }
            @if (subscription.endsAtUtc) {
              <div class="meta-item">
                <small>Bitiş</small>
                <strong>{{ subscription.endsAtUtc | date:'dd.MM.yyyy HH:mm' }}</strong>
              </div>
            }
            @if (subscription.cancelledAtUtc) {
              <div class="meta-item">
                <small>İptal Tarihi</small>
                <strong>{{ subscription.cancelledAtUtc | date:'dd.MM.yyyy HH:mm' }}</strong>
              </div>
            }
          </div>
          @if (state.hasSubscription) {
            <button type="button" class="danger-btn" (click)="cancel(subscription.id)" [disabled]="busy">
              <i class="fa-solid fa-ban" aria-hidden="true"></i> Aboneliği iptal et
            </button>
          }
        } @else {
          <p class="muted">Henüz tanımlı bir aboneliğiniz bulunmuyor. Aşağıdaki planlardan birini seçerek hemen başlayabilirsiniz.</p>
        }
      }
    </section>

    <div class="section-head">
      <h2>Abonelik Planları</h2>
    </div>
    <app-search-box label="Planlarda ara" [(query)]="query" [(page)]="searchPage" [paginate]="true" [count]="(plans | search:query:['name', 'description']).length" />
    @if (loadingPlans) { <p class="muted">Planlar yükleniyor…</p> }
    @if (plansFailed) { <p role="alert">Planlar yüklenemedi. <button type="button" (click)="loadPlans()">Tekrar dene</button></p> }
    @if (!loadingPlans && !plansFailed && plans.length === 0) { <p class="muted">Şu anda aktif plan bulunmuyor.</p> }

    <div class="plans-grid">
      @for (plan of (plans | search:query:['name', 'description'] | paginate:searchPage); track plan.id) {
        <article class="plan-card" [class.selected]="selectedPlan?.id === plan.id">
          <div>
            <div class="plan-head">
              <h3>{{ plan.name }}</h3>
              <span class="duration-pill">{{ plan.durationMonths }} ay</span>
            </div>
            <p class="plan-desc">{{ plan.description }}</p>
          </div>

          <div class="price-block">
            <span class="price-main">{{ plan.price | number:'1.2-2' }} {{ plan.currency }}</span>
            <span class="price-sub">
              {{ plan.durationMonths }} aylık toplam
              @if (plan.durationMonths > 1) {
                · Aylık {{ (plan.price / plan.durationMonths) | number:'1.2-2' }} {{ plan.currency }}
              }
            </span>
          </div>

          <ul class="plan-features">
            <li><i class="fa-solid fa-check" aria-hidden="true"></i> Görüntülü doktor görüşmeleri</li>
            <li><i class="fa-solid fa-check" aria-hidden="true"></i> Ölçüm ve reçete takibi</li>
            <li><i class="fa-solid fa-check" aria-hidden="true"></i> 3D Secure güvenli ödeme</li>
          </ul>

          <button type="button" class="select-btn" [class.active]="selectedPlan?.id === plan.id"
            (click)="selectedPlan = plan"
            [disabled]="busy || !current || current.hasSubscription || !!paymentUrl">
            {{ selectedPlan?.id === plan.id ? 'Seçili Plan ✓' : 'Bu planı seç' }}
          </button>
        </article>
      }
    </div>

    @if (paymentUrl) {
      <section class="card payment-card">
        <h3><i class="fa-solid fa-lock" aria-hidden="true"></i> Ödeme oturumu hazır</h3>
        <p class="notice">Ödeme henüz tamamlanmadı. Yönlendirileceğiniz adresin alan adı: <strong>{{ paymentHost }}</strong></p>
        <div class="payment-actions">
          <a class="primary-link" [href]="paymentUrl" rel="noopener noreferrer">
            <i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i> Ödeme sayfasına devam et
          </a>
          <button type="button" class="ghost-btn" (click)="paymentUrl = null; paymentHost = ''" [disabled]="busy">Vazgeç</button>
        </div>
      </section>
    }

    @if (selectedPlan && !paymentUrl) {
      <section class="form-card checkout-card">
        <div class="selected-banner">
          <div>
            <strong>Seçili plan: {{ selectedPlan.name }}</strong>
            <div class="muted">{{ selectedPlan.price | number:'1.2-2' }} {{ selectedPlan.currency }} · {{ selectedPlan.durationMonths }} ay</div>
          </div>
          <button type="button" class="ghost-btn" (click)="selectedPlan = null" [disabled]="busy">Planı değiştir</button>
        </div>

        <form #form="ngForm" (ngSubmit)="form.valid && checkout()">
          <p class="security-note">
            <i class="fa-solid fa-shield-halved" aria-hidden="true"></i>
            Ödeme sağlayıcısına yönlendirilirsiniz. Kart bilgilerinizi bu uygulamaya girmeyin.
          </p>
          <div class="form-grid">
            <label>T.C. Kimlik Numarası
              <input name="identity" [(ngModel)]="identityNumber" inputmode="numeric" pattern="[0-9]{11}" maxlength="11" placeholder="11 haneli kimlik no" required autocomplete="off">
            </label>
            <label>Şehir
              <input name="city" [(ngModel)]="city" placeholder="Örn. İstanbul" required>
            </label>
            <label>Posta Kodu
              <input name="zipCode" [(ngModel)]="zipCode" placeholder="Örn. 34000" required>
            </label>
            <label class="full-span">Fatura Adresi
              <textarea name="address" [(ngModel)]="address" rows="2" placeholder="Açık adresiniz" required></textarea>
            </label>
          </div>
          <button type="submit" class="primary" [disabled]="form.invalid || busy || !current || current.hasSubscription">
            <i class="fa-solid fa-credit-card" aria-hidden="true"></i> Ödeme sayfasını hazırla
          </button>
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

  refreshAll(): void {
    this.loadPlans();
    this.loadCurrent();
  }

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
