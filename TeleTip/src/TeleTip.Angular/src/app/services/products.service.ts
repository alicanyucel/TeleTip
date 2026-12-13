import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '../environments/environment';

export interface ProductInput {
  name: string;
  description: string;
  price: number;
  stock: number;
}

export interface Product extends ProductInput {
  id: string;
  createdAt: string;
}

@Injectable({ providedIn: 'root' })
export class ProductsService {
  private readonly base = `${environment.apiUrl}/products`;

  constructor(private readonly http: HttpClient) {}

  list() { return this.http.get<Product[]>(this.base); }
  get(id: string) { return this.http.get<Product>(`${this.base}/${encodeURIComponent(id)}`); }
  create(product: ProductInput) { return this.http.post<string>(this.base, product); }
  update(id: string, product: ProductInput) { return this.http.put<void>(`${this.base}/${encodeURIComponent(id)}`, product); }
  delete(id: string) { return this.http.delete<void>(`${this.base}/${encodeURIComponent(id)}`); }
}
