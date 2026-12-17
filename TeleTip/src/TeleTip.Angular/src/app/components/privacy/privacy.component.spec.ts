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

  it('creates downloadable PDF and DOCX copies from the privacy export', async () => {
    const api = {
      requests: () => of([]),
      exportData: () => of(new Blob([JSON.stringify({
        profile: { firstName: 'Ada', lastName: 'Example' },
        healthMeasurements: [{ value: 120, unit: 'mmHg' }]
      })], { type: 'application/json' }))
    };
    const createObjectUrl = vi.fn().mockReturnValue('blob:privacy-export');
    const revokeObjectUrl = vi.fn();
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const createDescriptor = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
    const revokeDescriptor = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectUrl });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revokeObjectUrl });

    try {
      TestBed.configureTestingModule({
        imports: [PrivacyComponent],
        providers: [
          provideRouter([]),
          { provide: PrivacyService, useValue: api },
          { provide: ToastrService, useValue: { success: vi.fn(), error: vi.fn() } }
        ]
      });
      const fixture = TestBed.createComponent(PrivacyComponent);
      fixture.detectChanges();
      const component = fixture.componentInstance;

      component.download('pdf');
      await vi.waitFor(() => expect(component.downloading).toBe(false), { timeout: 15000 });
      expect(component.downloadError).toBe('');
      expect(createObjectUrl).toHaveBeenCalledTimes(1);
      expect((createObjectUrl.mock.calls[0][0] as Blob).type).toBe('application/pdf');
      expect(anchorClick).toHaveBeenCalledOnce();

      component.download('word');
      await vi.waitFor(() => expect(component.downloading).toBe(false), { timeout: 15000 });
      expect(component.downloadError).toBe('');
      expect(createObjectUrl).toHaveBeenCalledTimes(2);
      expect((createObjectUrl.mock.calls[1][0] as Blob).type).toBe('application/vnd.openxmlformats-officedocument.wordprocessingml.document');
      expect(anchorClick).toHaveBeenCalledTimes(2);
      expect(component.downloadError).toBe('');
    } finally {
      anchorClick.mockRestore();
      if (createDescriptor) Object.defineProperty(URL, 'createObjectURL', createDescriptor);
      else delete (URL as Partial<typeof URL>).createObjectURL;
      if (revokeDescriptor) Object.defineProperty(URL, 'revokeObjectURL', revokeDescriptor);
      else delete (URL as Partial<typeof URL>).revokeObjectURL;
      TestBed.resetTestingModule();
    }
  }, 30000);

  it('formats export timestamps and date-only values in Turkish in JSON copies', async () => {
    const api = {
      requests: () => of([]),
      exportData: () => of(new Blob([JSON.stringify({
        exportedAtUtc: '2026-12-17T15:30:08.2152397',
        profile: { dateOfBirth: '1990-04-03', createdAt: '2026-12-17T15:30:08.2152397' },
        note: '2026-12-17T15:30:08.2152397'
      })], { type: 'application/json' }))
    };
    let downloadedBlob: Blob | undefined;
    const createObjectUrl = vi.fn((blob: Blob) => {
      downloadedBlob = blob;
      return 'blob:privacy-json-export';
    });
    const createDescriptor = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectUrl });

    try {
      TestBed.configureTestingModule({
        imports: [PrivacyComponent],
        providers: [
          provideRouter([]),
          { provide: PrivacyService, useValue: api },
          { provide: ToastrService, useValue: { success: vi.fn(), error: vi.fn() } }
        ]
      });
      const component = TestBed.createComponent(PrivacyComponent).componentInstance;

      component.download('json');
      await vi.waitFor(() => expect(component.downloading).toBe(false));

      expect(component.downloadError).toBe('');
      expect(downloadedBlob?.type).toBe('application/json;charset=utf-8');
      await expect(downloadedBlob?.text()).resolves.toBe(JSON.stringify({
        exportedAtUtc: '17 Aralık 2026 15:30',
        profile: { dateOfBirth: '3 Nisan 1990', createdAt: '17 Aralık 2026 15:30' },
        note: '2026-12-17T15:30:08.2152397'
      }));
      expect(anchorClick).toHaveBeenCalledOnce();
    } finally {
      anchorClick.mockRestore();
      if (createDescriptor) Object.defineProperty(URL, 'createObjectURL', createDescriptor);
      else delete (URL as Partial<typeof URL>).createObjectURL;
      TestBed.resetTestingModule();
    }
  });
});
