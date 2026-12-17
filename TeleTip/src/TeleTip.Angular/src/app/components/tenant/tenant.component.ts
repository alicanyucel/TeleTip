import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import { TranslatePipe } from '../../pipe/translate.pipe';
import { AuthService } from '../../services/auth.service';
import { LanguageService } from '../../services/language.service';
import { TenantInfo, TenantPlan, TenantService } from '../../services/tenant.service';

@Component({
  selector: 'app-tenant',
  standalone: true,
  imports: [FormsModule, TranslatePipe],
  styles: [`
    .tenant-page { display: grid; gap: 1.25rem; max-width: 960px; margin: 0 auto; padding: 1rem; }
    .card { background: #fff; border: 1px solid #d9e2ec; border-radius: 12px; padding: 1.25rem; display: grid; gap: .75rem; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 1rem; }
    .plan.current { border-color: #0f766e; box-shadow: 0 0 0 2px #0f766e33; }
    progress { width: 100%; height: .6rem; }
    code { background: #eef2f6; padding: .2rem .5rem; border-radius: 6px; user-select: all; }
    label { display: grid; gap: .25rem; }
  `],
  template: `
    <section class="tenant-page">
      <h1>{{ 'Kurum ve plan' | t }}</h1>
      @if (info) {
        <div class="card">
          <h2>{{ info.name }} <small>({{ info.slug }})</small></h2>
          <p>{{ 'Geçerli plan' | t }}: <strong>{{ info.planName }}</strong></p>
          @for (row of usageRows(); track row.label) {
            <div>
              <span>{{ row.label | t }}: {{ row.used }} / {{ row.limit ?? '∞' }}</span>
              <progress [value]="row.limit ? row.used : 0" [max]="row.limit ?? 1"></progress>
            </div>
          }
        </div>

        <div class="card">
          <h2>{{ 'Planlar' | t }}</h2>
          <div class="grid">
            @for (plan of plans; track plan.code) {
              <div class="card plan" [class.current]="plan.code === info.planCode">
                <h3>{{ plan.name }}</h3>
                <p>{{ 'Doktor' | t }}: {{ plan.maxDoctors ?? '∞' }}</p>
                <p>{{ 'Hasta' | t }}: {{ plan.maxPatients ?? '∞' }}</p>
                <p>{{ 'Cihaz' | t }}: {{ plan.maxDevices ?? '∞' }}</p>
                @if (isAdmin && plan.code !== info.planCode) {
                  <button type="button" class="primary" (click)="choosePlan(plan)">{{ 'Bu plana geç' | t }}</button>
                }
              </div>
            }
          </div>
          <small>{{ 'Plan değişikliği ödeme sağlayıcısı bağlanana kadar yönetici onayıyla uygulanır.' | t }}</small>
        </div>

        @if (isAdmin) {
          <form class="card" #form="ngForm" (ngSubmit)="save()">
            <h2>{{ 'Marka ayarları' | t }}</h2>
            <label>{{ 'Kurum adı' | t }}
              <input name="name" [(ngModel)]="name" required minlength="2" maxlength="200">
            </label>
            <label>{{ 'Ana renk' | t }}
              <input type="color" name="color" [(ngModel)]="color">
            </label>
            <label>{{ 'Logo adresi (https)' | t }}
              <input name="logo" [(ngModel)]="logo" maxlength="500" placeholder="https://">
            </label>
            <button class="primary" type="submit" [disabled]="form.invalid">{{ 'Kaydet' | t }}</button>
          </form>

          <div class="card">
            <h2>{{ 'Doktor / operatör kayıt anahtarı' | t }}</h2>
            <p>{{ 'Ekibinizi kayıt sırasında bu anahtarla davet edin.' | t }}</p>
            <p><code>{{ info.registrationKey }}</code></p>
            <button type="button" (click)="rotate()">{{ 'Anahtarı yenile' | t }}</button>
          </div>
        }
      }
    </section>
  `
})
export class TenantComponent implements OnInit {
  info: TenantInfo | null = null;
  plans: TenantPlan[] = [];
  name = '';
  color = '#0f766e';
  logo = '';

  constructor(
    private readonly tenants: TenantService,
    private readonly auth: AuthService,
    private readonly toastr: ToastrService,
    private readonly language: LanguageService,
    private readonly changeDetector: ChangeDetectorRef,
  ) {}

  get isAdmin(): boolean {
    return this.auth.session()?.role === 'Admin';
  }

  ngOnInit(): void {
    this.tenants.plans().subscribe(plans => { this.plans = plans; this.changeDetector.markForCheck(); });
    this.reload();
  }

  usageRows(): { label: string; used: number; limit: number | null }[] {
    if (!this.info) return [];
    return [
      { label: 'Doktor', used: this.info.usage.doctors, limit: this.info.limits.maxDoctors },
      { label: 'Hasta', used: this.info.usage.patients, limit: this.info.limits.maxPatients },
      { label: 'Cihaz', used: this.info.usage.devices, limit: this.info.limits.maxDevices }
    ];
  }

  save(): void {
    this.tenants.update({ name: this.name.trim(), primaryColor: this.color, logoUrl: this.logo.trim() || null })
      .subscribe(() => { this.toastr.success(this.language.translate('Kaydedildi.')); this.reload(); });
  }

  choosePlan(plan: TenantPlan): void {
    this.tenants.changePlan(plan.code).subscribe(() => {
      this.toastr.success(this.language.translate('Plan güncellendi.'));
      this.reload();
    });
  }

  rotate(): void {
    this.tenants.rotateKey().subscribe(() => this.reload());
  }

  private reload(): void {
    this.tenants.current().subscribe(info => {
      this.info = info;
      this.name = info.name;
      this.color = info.primaryColor ?? '#0f766e';
      this.logo = info.logoUrl ?? '';
      this.changeDetector.markForCheck();
    });
  }
}
