import { DecimalPipe } from '@angular/common';
import { ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { Observable, Subscription } from 'rxjs';
import Swal from 'sweetalert2';
import { Product, ProductInput, ProductsService } from '../../services/products.service';
import { SearchPipe } from '../../pipe/search.pipe';
import { PaginatePipe } from '../../pipe/paginate.pipe';
import { SearchBoxComponent } from '../search-box/search-box.component';
import { LanguageService } from '../../services/language.service';
import { TranslatePipe } from '../../pipe/translate.pipe';
import { VoiceProductFormService } from '../../services/voice-product-form.service';

@Component({
  selector: 'app-products',
  imports: [DecimalPipe, FormsModule, RouterLink, SearchPipe, PaginatePipe, SearchBoxComponent, TranslatePipe],
  template: `
    <a routerLink="/dashboard">← {{ 'Genel bakış' | t }}</a>
    <h1>{{ 'Ürünler' | t }}</h1>
    <p>{{ 'Ürün bilgilerini ve stok miktarlarını yönetin.' | t }}</p>
    <section class="form-card">
      <h2>{{ (editingId ? 'Ürünü düzenle' : 'Yeni ürün') | t }}</h2>
      <form #form="ngForm" (ngSubmit)="form.valid && save()">
        @if (voiceActive) {
          <p role="status">{{ 'Form Canlı Yardım tarafından dolduruluyor. Değiştirmek için sohbette iptal deyin.' | t }}</p>
          <button type="button" (click)="voiceForm.requestCancel()">{{ 'Sesli doldurmayı iptal et' | t }}</button>
        }
        <fieldset [disabled]="voiceActive">
        <label>{{ 'Ürün adı' | t }}<input name="name" [(ngModel)]="name" maxlength="200" required></label>
        <label>{{ 'Açıklama' | t }}<textarea name="description" [(ngModel)]="description" rows="3"></textarea></label>
        <label>{{ 'Fiyat' | t }}<input name="price" type="number" [(ngModel)]="price" min="0" step="any" required></label>
        <label>{{ 'Stok' | t }}<input name="stock" type="number" [(ngModel)]="stock" min="0" step="1" required></label>
        <div class="toolbar">
          <button type="submit" class="primary" [disabled]="form.invalid || busy">{{ 'Kaydet' | t }}</button>
          @if (editingId) { <button type="button" (click)="reset()" [disabled]="busy">{{ 'Vazgeç' | t }}</button> }
        </div>
        </fieldset>
      </form>
    </section>
    <h2>{{ 'Ürün listesi' | t }}</h2>
    <app-search-box [(query)]="query" [(page)]="searchPage" [paginate]="true" [count]="(products | search:query:['name', 'description']).length" />
    @if (loading) { <p>{{ 'Ürünler yükleniyor…' | t }}</p> }
    @if (failed) { <p role="alert">{{ 'Ürünler yüklenemedi.' | t }} <button type="button" (click)="load()">{{ 'Tekrar dene' | t }}</button></p> }
    @if (!loading && !failed && products.length === 0) { <p>{{ 'Ürün bulunamadı.' | t }}</p> }
    @for (product of (products | search:query:['name', 'description'] | paginate:searchPage); track product.id) {
      <article class="card list-item">
        <strong>{{ product.name }}</strong>
        @if (product.description) { <span>{{ product.description }}</span> }
        <span>{{ 'Fiyat' | t }}: {{ product.price | number:'1.2-6' }} · {{ 'Stok' | t }}: {{ product.stock }}</span>
        <div class="toolbar">
          <button type="button" (click)="edit(product.id)" [disabled]="busy || voiceActive">{{ 'Düzenle' | t }}</button>
          <button type="button" (click)="remove(product)" [disabled]="busy || voiceActive">{{ 'Sil' | t }}</button>
        </div>
      </article>
    }
  `
})
export class ProductsComponent implements OnInit, OnDestroy {
  products: Product[] = [];
  query = '';
  searchPage = 1;
  name = '';
  description = '';
  price: number | null = null;
  stock: number | null = 0;
  editingId: string | null = null;
  loading = false;
  failed = false;
  busy = false;
  voiceActive = false;
  private readonly subscriptions = new Subscription();
  private unregisterVoiceForm?: () => void;

  constructor(
    private readonly api: ProductsService,
    private readonly toastr: ToastrService,
    private readonly changeDetector: ChangeDetectorRef,
    private readonly language: LanguageService,
    public readonly voiceForm: VoiceProductFormService
  ) {}

  ngOnInit(): void {
    this.unregisterVoiceForm = this.voiceForm.registerForm(() =>
      !this.busy && !this.editingId && !this.name && !this.description && this.price === null && this.stock === 0);
    this.subscriptions.add(this.voiceForm.draft$.subscribe(draft => {
      this.voiceActive = draft !== null;
      if (draft) {
        this.name = draft.name;
        this.description = draft.description;
        this.price = draft.price;
        this.stock = draft.stock;
      }
      this.changeDetector.markForCheck();
    }));
    this.subscriptions.add(this.voiceForm.saved$.subscribe(() => {
      this.reset();
      this.load();
    }));
    this.load();
  }

  ngOnDestroy(): void {
    this.unregisterVoiceForm?.();
    this.subscriptions.unsubscribe();
  }

  load(): void {
    this.loading = true;
    this.failed = false;
    this.api.list().subscribe({
      next: products => { this.products = products; this.loading = false; this.changeDetector.markForCheck(); },
      error: () => { this.products = []; this.loading = false; this.failed = true; this.changeDetector.markForCheck(); }
    });
  }

  edit(id: string): void {
    if (this.busy || this.voiceActive) return;
    this.busy = true;
    this.api.get(id).subscribe({
      next: product => {
        this.editingId = product.id;
        this.name = product.name;
        this.description = product.description;
        this.price = product.price;
        this.stock = product.stock;
        this.busy = false;
        this.changeDetector.markForCheck();
      },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }

  save(): void {
    if (this.busy || this.voiceActive) return;
    const name = this.name.trim();
    const price = this.price;
    const stock = this.stock;
    if (!name || name.length > 200 || price === null || !Number.isFinite(price) || price <= 0 ||
        stock === null || !Number.isSafeInteger(stock) || stock < 0 || stock > 2147483647) {
      this.toastr.error(this.language.translate('Ürün adını, fiyatı ve stok miktarını kontrol edin.'));
      return;
    }
    const product: ProductInput = { name, description: this.description.trim(), price, stock };
    this.busy = true;
    const request: Observable<string | void> = this.editingId ? this.api.update(this.editingId, product) : this.api.create(product);
    request.subscribe({
      next: () => { this.busy = false; this.reset(); this.toastr.success(this.language.translate('Ürün kaydedildi.')); this.load(); },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }

  async remove(product: Product): Promise<void> {
    if (this.busy || this.voiceActive) return;
    this.busy = true;
    const result = await Swal.fire({
      title: this.language.translate('Ürün silinsin mi?'),
      text: product.name,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: this.language.translate('Sil'),
      cancelButtonText: this.language.translate('Vazgeç')
    });
    if (!result.isConfirmed) { this.busy = false; this.changeDetector.markForCheck(); return; }
    this.api.delete(product.id).subscribe({
      next: () => {
        this.busy = false;
        if (this.editingId === product.id) this.reset();
        this.toastr.success(this.language.translate('Ürün silindi.'));
        this.load();
      },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }

  reset(): void {
    this.editingId = null;
    this.name = '';
    this.description = '';
    this.price = null;
    this.stock = 0;
  }
}
