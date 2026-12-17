import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { throwError, of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../services/auth.service';
import { PatientReportExplanationService } from '../../services/patient-report-explanation.service';
import { ReportExplanationComponent } from './report-explanation.component';

describe('ReportExplanationComponent', () => {
  it('keeps an unavailable patient explanation hidden and allows doctors to draft and approve', () => {
    const api = {
      get: vi.fn().mockReturnValue(throwError(() => new HttpErrorResponse({ status: 404 }))),
      generate: vi.fn().mockReturnValue(of({
        medicalReportId: 'report', aiAnalysisId: 'analysis', reportTitle: 'Report',
        reportIssuedAtUtc: '2026-01-01T00:00:00Z', plainLanguageText: 'Draft text',
        status: 'Draft', generatedAtUtc: '2026-01-01T00:00:00Z', approvedAtUtc: null,
        approvedByDoctorId: null, disclaimer: 'Not a diagnosis.'
      })),
      approve: vi.fn().mockReturnValue(of({
        medicalReportId: 'report', aiAnalysisId: 'analysis', reportTitle: 'Report',
        reportIssuedAtUtc: '2026-01-01T00:00:00Z', plainLanguageText: 'Approved text',
        status: 'Approved', generatedAtUtc: '2026-01-01T00:00:00Z',
        approvedAtUtc: '2026-01-01T00:00:00Z', approvedByDoctorId: 'doctor',
        disclaimer: 'Not a diagnosis.'
      }))
    };
    let role: 'Patient' | 'Doctor' = 'Patient';
    TestBed.configureTestingModule({
      imports: [ReportExplanationComponent],
      providers: [
        { provide: AuthService, useValue: { session: () => ({ role, userId: 'user' }) } },
        { provide: PatientReportExplanationService, useValue: api }
      ]
    });

    const fixture = TestBed.createComponent(ReportExplanationComponent);
    fixture.componentRef.setInput('reportId', 'report');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Güncel, doktor onaylı açıklama bulunamadı.');
    expect(fixture.nativeElement.textContent).not.toContain('Draft text');
    expect(fixture.nativeElement.querySelector('button')).toBeNull();

    role = 'Doctor';
    fixture.componentInstance.load();
    fixture.detectChanges();
    fixture.componentInstance.generate();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Taslak oluşturuldu.');
    expect(fixture.nativeElement.textContent).toContain('Draft text');
    expect(fixture.nativeElement.querySelector('button').textContent).toContain('Hastaya görünür hale getir');

    fixture.nativeElement.querySelector('button').click();
    fixture.detectChanges();
    expect(api.approve).toHaveBeenCalledWith('report');
    expect(fixture.nativeElement.textContent).toContain('Approved text');
    expect(fixture.nativeElement.textContent).toContain('Açıklama onaylandı');
  });
});
