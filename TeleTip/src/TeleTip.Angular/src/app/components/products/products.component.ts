import { DecimalPipe } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { Observable } from 'rxjs';
import Swal from 'sweetalert2';
import { Product, ProductInput, ProductsService } from '../../services/products.service';
import { SearchPipe } from '../../pipe/search.pipe';
import { PaginatePipe } from '../../pipe/paginate.pipe';
import { SearchBoxComponent } from '../search-box/search-box.component';

@Component({
  selector: 'app-products',
  imports: [DecimalPipe, FormsModule, RouterLink, SearchPipe, PaginatePipe, SearchBoxComponent],
  template: `
    <a routerLink="/dashboard">← Genel bakış</a>
    <h1>Ürünler</h1>
    <p>Ürün bilgilerini ve stok miktarlarını yönetin.</p>
    <section class="form-card">
      <h2>{{ editingId ? 'Ürünü düzenle' : 'Yeni ürün' }}</h2>
      <form #form="ngForm" (ngSubmit)="form.valid && save()">
        <label>Ürün adı<input name="name" [(ngModel)]="name" maxlength="200" required></label>
        <label>Açıklama<textarea name="description" [(ngModel)]="description" rows="3"></textarea></label>
        <label>Fiyat<input name="price" type="number" [(ngModel)]="price" min="0" step="any" required></label>
        <label>Stok<input name="stock" type="number" [(ngModel)]="stock" min="0" step="1" required></label>
        <div class="toolbar">
          <button type="submit" class="primary" [disabled]="form.invalid || busy">Kaydet</button>
          @if (editingId) { <button type="button" (click)="reset()" [disabled]="busy">Vazgeç</button> }
        </div>
      </form>
    </section>
    <h2>Ürün listesi</h2>
    <app-search-box [(query)]="query" [(page)]="searchPage" [paginate]="true" [count]="(products | search:query:['name', 'description']).length" />
    @if (loading) { <p>Ürünler yükleniyor…</p> }
    @if (failed) { <p role="alert">Ürünler yüklenemedi. <button type="button" (click)="load()">Tekrar dene</button></p> }
    @if (!loading && !failed && products.length === 0) { <p>Ürün bulunamadı.</p> }
    @for (product of (products | search:query:['name', 'description'] | paginate:searchPage); track product.id) {
      <article class="card list-item">
        <strong>{{ product.name }}</strong>
        @if (product.description) { <span>{{ product.description }}</span> }
        <span>Fiyat: {{ product.price | number:'1.2-6' }} · Stok: {{ product.stock }}</span>
        <div class="toolbar">
          <button type="button" (click)="edit(product.id)" [disabled]="busy">Düzenle</button>
          <button type="button" (click)="remove(product)" [disabled]="busy">Sil</button>
        </div>
      </article>
    }
  `
})
export class ProductsComponent implements OnInit {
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

  constructor(
    private readonly api: ProductsService,
    private readonly toastr: ToastrService,
    private readonly changeDetector: ChangeDetectorRef
  ) {}

  ngOnInit(): void { this.load(); }

  load(): void {
    this.loading = true;
    this.failed = false;
    this.api.list().subscribe({
      next: products => { this.products = products; this.loading = false; this.changeDetector.markForCheck(); },
      error: () => { this.products = []; this.loading = false; this.failed = true; this.changeDetector.markForCheck(); }
    });
  }

  edit(id: string): void {
    if (this.busy) return;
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
    if (this.busy) return;
    const name = this.name.trim();
    const price = this.price;
    const stock = this.stock;
    if (!name || name.length > 200 || price === null || !Number.isFinite(price) || price <= 0 ||
        stock === null || !Number.isSafeInteger(stock) || stock < 0 || stock > 2147483647) {
      this.toastr.error('Ürün adını, fiyatı ve stok miktarını kontrol edin.');
      return;
    }
    const product: ProductInput = { name, description: this.description.trim(), price, stock };
    this.busy = true;
    const request: Observable<string | void> = this.editingId ? this.api.update(this.editingId, product) : this.api.create(product);
    request.subscribe({
      next: () => { this.busy = false; this.reset(); this.toastr.success('Ürün kaydedildi.'); this.load(); },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }

  async remove(product: Product): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    const result = await Swal.fire({
      title: 'Ürün silinsin mi?',
      text: product.name,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Sil',
      cancelButtonText: 'Vazgeç'
    });
    if (!result.isConfirmed) { this.busy = false; this.changeDetector.markForCheck(); return; }
    this.api.delete(product.id).subscribe({
      next: () => {
        this.busy = false;
        if (this.editingId === product.id) this.reset();
        this.toastr.success('Ürün silindi.');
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
