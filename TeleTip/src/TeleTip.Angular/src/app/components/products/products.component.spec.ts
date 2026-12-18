import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { of } from 'rxjs';
import Swal from 'sweetalert2';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProductsService } from '../../services/products.service';
import { VoiceProductFormService } from '../../services/voice-product-form.service';
import { AuthService } from '../../services/auth.service';
import { LanguageService } from '../../services/language.service';
import { LocalSpeechService } from '../../services/local-speech.service';
import { LiveSupportChatComponent } from '../live-support-chat/live-support-chat.component';
import { provideHttpClient } from '@angular/common/http';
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

  it('fills the visible product form from speech and saves only after confirmation', async () => {
    let recognized: (text: string) => void = () => {};
    const speech = {
      start: vi.fn(async (_lang: string, callback: (text: string) => void) => { recognized = callback; return true; }),
      cancel: vi.fn()
    };
    const api = { create: vi.fn().mockReturnValue(of('id')), list: vi.fn().mockReturnValue(of([])) };
    TestBed.configureTestingModule({
      imports: [ProductsComponent, LiveSupportChatComponent],
      providers: [
        provideRouter([]), provideHttpClient(),
        { provide: ProductsService, useValue: api },
        { provide: ToastrService, useValue: { success: vi.fn(), error: vi.fn() } },
        { provide: AuthService, useValue: { session: () => ({ userId: '1', firstName: 'Test', role: 'Patient' }) } },
        { provide: LanguageService, useValue: { language: () => 'tr', translate: (text: string) => text } },
        { provide: LocalSpeechService, useValue: speech }
      ]
    });
    const form = TestBed.createComponent(ProductsComponent);
    const chat = TestBed.createComponent(LiveSupportChatComponent);
    form.detectChanges();
    const say = async (text: string): Promise<void> => {
      await chat.componentInstance.toggleListening();
      recognized(text);
      form.detectChanges();
      await form.whenStable();
    };
    await say('ürün formunu doldur');
    await say('ürün adı Termometre');
    await say('fiyatı yüz yirmi lira');
    await say('stok üç adet');
    await say('açıklama Dijital ölçer');
    form.detectChanges();
    const field = (name: string): HTMLInputElement => form.nativeElement.querySelector(`[name="${name}"]`);
    expect(field('name').value).toBe('Termometre');
    expect(field('price').value).toBe('120');
    expect(field('stock').value).toBe('3');
    expect(field('description').value).toBe('Dijital ölçer');
    expect(form.nativeElement.querySelector('fieldset').disabled).toBe(true);
    expect(api.create).not.toHaveBeenCalled();
    await say('onayla');
    expect(api.create).toHaveBeenCalledWith({ name: 'Termometre', description: 'Dijital ölçer', price: 120, stock: 3 });
    form.detectChanges();
    await form.whenStable();
    expect(field('name').value).toBe('');
    expect(form.nativeElement.querySelector('fieldset').disabled).toBe(false);
    expect(api.list).toHaveBeenCalledTimes(2);
    chat.destroy();
    form.destroy();
  });

  it('preserves an existing form and cancels an active voice draft without saving', () => {
    const api = { create: vi.fn(), list: vi.fn().mockReturnValue(of([])) };
    TestBed.configureTestingModule({
      imports: [ProductsComponent],
      providers: [
        provideRouter([]),
        { provide: ProductsService, useValue: api },
        { provide: ToastrService, useValue: {} }
      ]
    });
    const form = TestBed.createComponent(ProductsComponent);
    form.detectChanges();
    const voice = TestBed.inject(VoiceProductFormService);
    form.componentInstance.name = 'Mevcut taslak';
    expect(voice.start()).toBe(false);
    expect(form.componentInstance.name).toBe('Mevcut taslak');
    form.componentInstance.name = '';
    expect(voice.start()).toBe(true);
    voice.update({ name: 'Sesli taslak', description: '', price: 10, stock: 1 });
    voice.finish(false);
    expect(form.componentInstance.name).toBe('Sesli taslak');
    expect(form.componentInstance.voiceActive).toBe(false);
    expect(api.create).not.toHaveBeenCalled();
    form.destroy();
  });
});
