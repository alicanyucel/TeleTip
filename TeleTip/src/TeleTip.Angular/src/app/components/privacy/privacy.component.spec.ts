import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { of } from 'rxjs';
import Swal from 'sweetalert2';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PrivacyService } from '../../services/privacy.service';
import { PrivacyComponent } from './privacy.component';

describe('PrivacyComponent', () => {
  afterEach(() => vi.restoreAllMocks());

  it('does not send a deletion request when confirmation is dismissed', async () => {
    const api = { submit: vi.fn(), requests: vi.fn() };
    vi.spyOn(Swal, 'fire').mockResolvedValue({ isConfirmed: false, isDenied: false, isDismissed: true });
    TestBed.configureTestingModule({
      imports: [PrivacyComponent],
      providers: [provideRouter([]), { provide: PrivacyService, useValue: api }, { provide: ToastrService, useValue: {} }]
    });
    const component = TestBed.createComponent(PrivacyComponent).componentInstance;
    component.type = 'Deletion';
    component.details = 'Silme isteği';

    await component.submit();

    expect(api.submit).not.toHaveBeenCalled();
    expect(component.saving).toBe(false);
    expect(component.details).toBe('Silme isteği');
  });

  it('submits a trimmed request and refreshes the list on success', async () => {
    const api = { submit: vi.fn().mockReturnValue(of({})), requests: vi.fn().mockReturnValue(of([])) };
    const toastr = { success: vi.fn() };
    TestBed.configureTestingModule({
      imports: [PrivacyComponent],
      providers: [provideRouter([]), { provide: PrivacyService, useValue: api }, { provide: ToastrService, useValue: toastr }]
    });
    const component = TestBed.createComponent(PrivacyComponent).componentInstance;
    component.type = 'Correction';
    component.details = '  Adres değişikliği  ';

    await component.submit();

    expect(api.submit).toHaveBeenCalledWith('Correction', 'Adres değişikliği');
    expect(api.requests).toHaveBeenCalledOnce();
    expect(component.details).toBe('');
  });
});
