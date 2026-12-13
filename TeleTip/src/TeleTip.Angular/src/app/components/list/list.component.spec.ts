import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../services/auth.service';
import { TelecareMutationsService } from '../../services/telecare-mutations.service';
import { TelecareService } from '../../services/telecare.service';
import { ListComponent } from './list.component';

describe('device list', () => {
  for (const role of ['Patient', 'Doctor'] as const) {
    it(`shows TeleCare device actions to ${role}`, () => {
      const devices = vi.fn().mockReturnValue(of([{ id: 'device', name: 'Saat', serialNumber: '123', type: 0, isActive: true }]));
      TestBed.configureTestingModule({
        imports: [ListComponent],
        providers: [
          provideRouter([]),
          { provide: ActivatedRoute, useValue: { snapshot: { data: { resource: 'devices', title: 'Cihazlar' } } } },
          { provide: AuthService, useValue: { session: () => ({ role, userId: 'user' }) } },
          { provide: TelecareService, useValue: { devices } },
          { provide: TelecareMutationsService, useValue: {} },
          { provide: ToastrService, useValue: { success: vi.fn(), error: vi.fn() } }
        ]
      });
      const fixture = TestBed.createComponent(ListComponent);
      fixture.detectChanges();
      const actions = fixture.nativeElement.querySelector('app-clinical-record-actions');
      expect(actions).not.toBeNull();
      expect(actions.textContent).toContain('Düzenle');
      expect(actions.textContent).toContain('Kaydı sil');
      expect(devices).toHaveBeenCalledOnce();
    });
  }
});
