import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { of } from 'rxjs';
import Swal from 'sweetalert2';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProductsService } from '../../services/products.service';
import { ProductsComponent } from './products.component';

describe('ProductsComponent', () => {
  afterEach(() => vi.restoreAllMocks());

  it('validates stock and sends trimmed product data on creation', () => {
    const api = { create: vi.fn().mockReturnValue(of('id')), list: vi.fn().mockReturnValue(of([])) };
    const toastr = { success: vi.fn(), error: vi.fn() };
    TestBed.configureTestingModule({
      imports: [ProductsComponent],
      providers: [provideRouter([]), { provide: ProductsService, useValue: api }, { provide: ToastrService, useValue: toastr }]
    });
    const component = TestBed.createComponent(ProductsComponent).componentInstance;
    component.name = '  Cihaz  ';
    component.description = '  Açıklama ';
    component.price = 25;
    component.stock = -1;
    component.save();
    expect(api.create).not.toHaveBeenCalled();
    expect(toastr.error).toHaveBeenCalled();

    component.stock = 2;
    component.save();
    expect(api.create).toHaveBeenCalledWith({ name: 'Cihaz', description: 'Açıklama', price: 25, stock: 2 });
    expect(api.list).toHaveBeenCalledOnce();
  });

  it('does not delete a product when confirmation is dismissed', async () => {
    const api = { delete: vi.fn() };
    vi.spyOn(Swal, 'fire').mockResolvedValue({ isConfirmed: false, isDenied: false, isDismissed: true });
    TestBed.configureTestingModule({
      imports: [ProductsComponent],
      providers: [provideRouter([]), { provide: ProductsService, useValue: api }, { provide: ToastrService, useValue: {} }]
    });
    const component = TestBed.createComponent(ProductsComponent).componentInstance;
    await component.remove({ id: 'id', name: 'Cihaz', description: '', price: 25, stock: 1, createdAt: '' });
    expect(api.delete).not.toHaveBeenCalled();
    expect(component.busy).toBe(false);
  });
});
