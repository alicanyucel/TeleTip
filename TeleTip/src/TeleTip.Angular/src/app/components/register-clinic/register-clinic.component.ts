import { ChangeDetectorRef, Component } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule, NgForm } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { TranslatePipe } from '../../pipe/translate.pipe';
import { AuthService } from '../../services/auth.service';
import { ErrorService } from '../../services/error.service';
import { LanguageService } from '../../services/language.service';
import { TenantService } from '../../services/tenant.service';

@Component({
  selector: 'app-register-clinic',
  standalone: true,
  imports: [FormsModule, RouterLink, TranslatePipe],
  template: `
    <section class="auth-layout register-layout">
      <section class="auth-card register-card" aria-labelledby="clinic-title">
        <header class="auth-heading">
          <p class="eyebrow">{{ 'YENİ KURUM' | t }}</p>
          <h1 id="clinic-title">{{ 'Kurumunuzu oluşturun' | t }}</h1>
          <p>{{ 'Kliniğiniz için ayrı ve izole bir çalışma alanı açılır; ücretsiz planla başlarsınız.' | t }}</p>
        </header>
        <form class="register-form" #form="ngForm" novalidate (ngSubmit)="submit(form)">
          <label for="clinic-name">{{ 'Kurum adı' | t }}
            <input id="clinic-name" #nameCtl="ngModel" name="name" [(ngModel)]="name" required minlength="2" maxlength="200" (ngModelChange)="suggestSlug()" [attr.aria-invalid]="nameCtl.invalid && (nameCtl.touched || form.submitted)">
            @if (nameCtl.invalid && (nameCtl.touched || form.submitted)) { <small class="field-error">{{ 'Kurum adı zorunludur (2–200 karakter).' | t }}</small> }
          </label>
          <label for="clinic-slug">{{ 'Kurum kodu' | t }}
            <input id="clinic-slug" #slugCtl="ngModel" name="slug" [(ngModel)]="slug" required minlength="3" maxlength="40" pattern="^[a-z0-9][a-z0-9\-]{1,38}[a-z0-9]$" (input)="slugTouched = true" autocomplete="off" [attr.aria-invalid]="slugCtl.invalid && (slugCtl.touched || form.submitted)">
            <small>{{ 'Giriş sırasında kullanılır: küçük harf, rakam ve tire.' | t }}</small>
            @if (slugCtl.invalid && (slugCtl.touched || form.submitted)) { <small class="field-error">{{ 'Kurum kodu 3–40 karakter olmalı; yalnızca küçük harf, rakam ve tire içerebilir, tire ile başlayıp bitemez.' | t }}</small> }
          </label>
          <label for="clinic-first">{{ 'Yönetici adı' | t }}
            <input id="clinic-first" #firstCtl="ngModel" name="first" [(ngModel)]="firstName" required maxlength="100" autocomplete="given-name" [attr.aria-invalid]="firstCtl.invalid && (firstCtl.touched || form.submitted)">
            @if (firstCtl.invalid && (firstCtl.touched || form.submitted)) { <small class="field-error">{{ 'Ad alanı zorunludur (en fazla 100 karakter).' | t }}</small> }
          </label>
          <label for="clinic-last">{{ 'Yönetici soyadı' | t }}
            <input id="clinic-last" #lastCtl="ngModel" name="last" [(ngModel)]="lastName" required maxlength="100" autocomplete="family-name" [attr.aria-invalid]="lastCtl.invalid && (lastCtl.touched || form.submitted)">
            @if (lastCtl.invalid && (lastCtl.touched || form.submitted)) { <small class="field-error">{{ 'Soyad alanı zorunludur (en fazla 100 karakter).' | t }}</small> }
          </label>
          <label for="clinic-email">{{ 'E-posta adresi' | t }}
            <input id="clinic-email" #emailCtl="ngModel" type="email" name="email" [(ngModel)]="email" required email maxlength="320" autocomplete="username" [attr.aria-invalid]="emailCtl.invalid && (emailCtl.touched || form.submitted)">
            @if (emailCtl.invalid && (emailCtl.touched || form.submitted)) { <small class="field-error">{{ 'Geçerli bir e-posta adresi girin.' | t }}</small> }
          </label>
          <label for="clinic-password">{{ 'Şifre' | t }}
            <input id="clinic-password" #passCtl="ngModel" type="password" name="password" [(ngModel)]="password" required minlength="12" maxlength="128" autocomplete="new-password" [attr.aria-invalid]="passCtl.invalid && (passCtl.touched || form.submitted)">
            <small>{{ 'En az 12 karakter.' | t }}</small>
            @if (passCtl.invalid && (passCtl.touched || form.submitted)) {
              <small class="field-error">
                @if (passCtl.errors?.['required']) { {{ 'Şifre zorunludur.' | t }} }
                @else if (passCtl.errors?.['minlength']) { {{ 'Şifre en az 12 karakter olmalıdır.' | t }} }
                @else { {{ 'Şifre en fazla 128 karakter olabilir.' | t }} }
              </small>
            }
          </label>
          <button class="primary" type="submit" [disabled]="loading">
            {{ (loading ? 'Oluşturuluyor…' : 'Kurumu oluştur') | t }}
          </button>
          <p><a routerLink="/login">{{ 'Zaten hesabınız var mı? Giriş yapın' | t }}</a></p>
        </form>
      </section>
    </section>
  `
})
export class RegisterClinicComponent {
  name = '';
  slug = '';
  firstName = '';
  lastName = '';
  email = '';
  password = '';
  loading = false;
  slugTouched = false;

  constructor(
    private readonly tenants: TenantService,
    private readonly auth: AuthService,
    private readonly errors: ErrorService,
    private readonly toastr: ToastrService,
    private readonly router: Router,
    private readonly language: LanguageService,
    private readonly changeDetector: ChangeDetectorRef,
  ) {}

  suggestSlug(): void {
    if (!this.slugTouched) this.slug = this.slugify(this.name);
  }

  submit(form: NgForm): void {
    if (this.loading) return;
    if (form.invalid) {
      form.control.markAllAsTouched();
      return;
    }
    this.loading = true;
    const slug = this.slug.trim().toLowerCase();
    this.tenants.register({
      slug,
      name: this.name.trim(),
      adminFirstName: this.firstName.trim(),
      adminLastName: this.lastName.trim(),
      adminEmail: this.email.trim(),
      adminPassword: this.password
    }).subscribe({
      next: () => {
        this.auth.setTenantSlug(slug);
        this.auth.login({ email: this.email.trim(), password: this.password }).subscribe({
          next: () => {
            this.loading = false;
            this.toastr.success(this.language.translate('Kurumunuz oluşturuldu.'));
            void this.router.navigate(['/tenant']);
          },
          error: () => {
            this.loading = false;
            void this.router.navigate(['/login']);
          }
        });
      },
      error: (error: unknown) => {
        this.loading = false;
        this.changeDetector.markForCheck();
        if (!(error instanceof HttpErrorResponse)) this.errors.show(error);
      }
    });
  }

  private slugify(value: string): string {
    return value.toLowerCase()
      .replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ç/g, 'c')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  }
}
