import { environment } from '../environments/environment';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ProductsService } from './products.service';

describe('ProductsService', () => {
  let service: ProductsService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(ProductsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses the product endpoints with the expected methods and payload', () => {
    const product = { name: 'Cihaz', description: 'Açıklama', price: 10, stock: 2 };
    service.list().subscribe();
    const list = http.expectOne(`${environment.apiUrl}/products`);
    expect(list.request.method).toBe('GET');
    list.flush([]);

    service.get('item/id').subscribe();
    const detail = http.expectOne(`${environment.apiUrl}/products/item%2Fid`);
    expect(detail.request.method).toBe('GET');
    detail.flush({ id: 'item/id', ...product });

    service.create(product).subscribe();
    const create = http.expectOne(`${environment.apiUrl}/products`);
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual(product);
    create.flush('id');

    service.update('id', product).subscribe();
    const update = http.expectOne(`${environment.apiUrl}/products/id`);
    expect(update.request.method).toBe('PUT');
    expect(update.request.body).toEqual(product);
    update.flush(null);

    service.delete('id').subscribe();
    const remove = http.expectOne(`${environment.apiUrl}/products/id`);
    expect(remove.request.method).toBe('DELETE');
    remove.flush(null);
  });
});
