import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { defer, of, throwError } from 'rxjs';
import Swal from 'sweetalert2';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../services/auth.service';
import { RadiologyOrder, RadiologyReport, RadiologyService } from '../../services/radiology.service';
import { TelecareService } from '../../services/telecare.service';
import { RadiologyComponent } from './radiology.component';

const order: RadiologyOrder = {
  id: 'order', patientId: 'patient', orderingDoctorId: 'requester', assignedRadiologistId: 'radiologist',
  dicomStudyId: null, requestedExam: 'Tetkik', clinicalIndication: 'Endikasyon', priority: 0,
  status: 2, createdAt: '2026-01-01T00:00:00Z'
};
const report: RadiologyReport = {
  id: 'report', radiologyOrderId: 'order', patientId: 'patient', radiologistId: 'radiologist', dicomStudyId: null,
  findings: 'Bulgu', impression: 'Sonuç', recommendation: null, isCriticalResult: true, status: 0,
  signedByDoctorId: null, signedAtUtc: null, signatureHash: null, createdAt: '2026-01-01T00:00:00Z'
};

describe('RadiologyComponent', () => {
  it('labels draft reports and does not expose doctor controls to patients', () => {
    TestBed.configureTestingModule({
      imports: [RadiologyComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { session: () => ({ role: 'Patient', userId: 'patient' }) } },
        { provide: TelecareService, useValue: {} },
        { provide: RadiologyService, useValue: { orders: () => of([order]), reports: () => of([report]), report: () => of(report) } }
      ]
    });
    const fixture = TestBed.createComponent(RadiologyComponent);
    fixture.detectChanges(); fixture.componentInstance.openReport('report'); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Taslak');
    expect(fixture.nativeElement.textContent).toContain('nihai imzalı rapor durumunda değildir');
    expect(fixture.nativeElement.textContent).not.toContain('Raporu imzala');
    expect(fixture.nativeElement.textContent).not.toContain('Kritik sonucu gördüm');
  });

  it('requires confirmation before signing', async () => {
    const fire = vi.spyOn(Swal, 'fire').mockResolvedValue({ isConfirmed: false, isDenied: false, isDismissed: true });
    const signReport = vi.fn();
    TestBed.configureTestingModule({
      imports: [RadiologyComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { session: () => ({ role: 'Doctor', userId: 'radiologist' }) } },
        { provide: TelecareService, useValue: { patients: () => of([]), doctors: () => of([]) } },
        { provide: RadiologyService, useValue: { orders: () => of([order]), reports: () => of([report]), report: () => of(report), signReport } }
      ]
    });
    try {
      const fixture = TestBed.createComponent(RadiologyComponent);
      fixture.detectChanges(); fixture.componentInstance.openReport('report');
      await fixture.componentInstance.sign(report);
      expect(fire).toHaveBeenCalled(); expect(signReport).not.toHaveBeenCalled();
    } finally { fire.mockRestore(); }
  });

  it('blocks duplicate mutations after a network error until records reload', () => {
    const sent = vi.fn();
    const createOrder = vi.fn().mockReturnValue(defer(() => { sent(); return throwError(() => new Error('network')); }));
    TestBed.configureTestingModule({
      imports: [RadiologyComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { session: () => ({ role: 'Doctor', userId: 'requester' }) } },
        { provide: TelecareService, useValue: { patients: () => of([]), doctors: () => of([]) } },
        { provide: RadiologyService, useValue: { orders: () => of([]), reports: () => of([]), createOrder } }
      ]
    });
    const fixture = TestBed.createComponent(RadiologyComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.patientId = 'patient'; component.exam = 'Tetkik'; component.indication = 'Endikasyon';
    component.saveOrder(); component.saveOrder();
    expect(sent).toHaveBeenCalledTimes(1); expect(component.uncertain).toBe(true);
    component.load(); expect(component.uncertain).toBe(false);
  });

  it('only offers critical acknowledgement to the ordering doctor after final signing', () => {
    TestBed.configureTestingModule({
      imports: [RadiologyComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { session: () => ({ role: 'Doctor', userId: 'requester' }) } },
        { provide: TelecareService, useValue: { patients: () => of([]), doctors: () => of([]) } },
        { provide: RadiologyService, useValue: { orders: () => of([order]), reports: () => of([report]) } }
      ]
    });
    const fixture = TestBed.createComponent(RadiologyComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.canAcknowledge(report)).toBe(false);
    expect(fixture.componentInstance.canAcknowledge({ ...report, status: 2 })).toBe(true);
    expect(fixture.componentInstance.canAcknowledge({ ...report, status: 2, isCriticalResult: false })).toBe(false);
  });
});
