import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ToastrService } from 'ngx-toastr';
import { of, Subject, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../services/auth.service';
import { TenantInfo, TenantPlan, TenantService } from '../../services/tenant.service';
import { TenantComponent } from './tenant.component';

const info: TenantInfo = {
  name: 'Test kliniği', slug: 'test-klinigi', planCode: 'PRO', planName: 'Profesyonel',
  registrationKey: 'TEST-KEY',
  limits: { maxDoctors: null, maxPatients: null, maxDevices: null },
  usage: { doctors: 2, patients: 6, devices: 4 }
};
const plans: TenantPlan[] = [
  { code: 'FREE', name: 'Ücretsiz', maxDoctors: 2, maxPatients: 25, maxDevices: 5, advancedFeatures: false },
  { code: 'PRO', name: 'Profesyonel', maxDoctors: null, maxPatients: null, maxDevices: null, advancedFeatures: true }
];

function setup(role: string) {
  const api = {
    current: vi.fn().mockReturnValue(of(info)),
    plans: vi.fn().mockReturnValue(of(plans)),
    changePlan: vi.fn().mockReturnValue(of(undefined)),
    update: vi.fn().mockReturnValue(of(undefined)),
    rotateKey: vi.fn().mockReturnValue(of({ registrationKey: 'NEW-KEY' }))
  };
  const toastr = { success: vi.fn(), error: vi.fn() };
  TestBed.configureTestingModule({
    imports: [TenantComponent],
    providers: [
      { provide: TenantService, useValue: api },
      { provide: AuthService, useValue: { session: () => ({ role }) } },
      { provide: ToastrService, useValue: toastr }
    ]
  });
  const fixture = TestBed.createComponent(TenantComponent);
  return { fixture, api, toastr };
}

describe('TenantComponent', () => {
  it('displays unlimited usage without empty progress bars and marks the active plan', () => {
    const { fixture } = setup('Admin');
    fixture.detectChanges();
    const page: HTMLElement = fixture.nativeElement;

    expect(page.querySelectorAll('.usage-card progress')).toHaveLength(0);
    expect(page.querySelectorAll('.unlimited-label')).toHaveLength(3);
    expect(page.querySelector('.plan-card.current')?.textContent).toContain('Profesyonel');
    expect(page.querySelector('.plan-card.current')?.textContent).toContain('Mevcut planınız');
    expect(page.querySelectorAll('.plan-button')).toHaveLength(1);
  });

  it('shows loading failures and allows retrying both requests', () => {
    const { fixture, api } = setup('Doctor');
    api.current.mockReturnValueOnce(throwError(() => new Error('offline')));
    api.plans.mockReturnValueOnce(throwError(() => new Error('offline')));
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Kurum bilgileri yüklenemedi.');
    fixture.componentInstance.reload();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Planlar yüklenemedi.');
    fixture.componentInstance.loadPlans();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Test kliniği');
    expect(fixture.nativeElement.textContent).toContain('Ücretsiz');
    expect(fixture.nativeElement.querySelector('.settings-grid')).toBeNull();
  });

  it('prevents duplicate changes and reports quota conflicts', () => {
    const { fixture, api, toastr } = setup('Admin');
    const pending = new Subject<void>();
    api.changePlan.mockReturnValue(pending);
    fixture.detectChanges();

    fixture.componentInstance.choosePlan(plans[0]);
    fixture.componentInstance.choosePlan(plans[0]);
    expect(api.changePlan).toHaveBeenCalledOnce();
    pending.error(new HttpErrorResponse({ status: 409 }));

    expect(toastr.error).toHaveBeenCalledWith('Mevcut kullanım seçilen planın kotasını aşıyor.');
    expect(fixture.componentInstance.busy).toBe(false);
  });
});
