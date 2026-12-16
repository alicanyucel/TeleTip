import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { PatientTimelineEvent } from '../../models/telecare.model';
import { AuthService } from '../../services/auth.service';
import { CarePlanService } from '../../services/care-plan.service';
import { MeasurementInsightsService } from '../../services/measurement-insights.service';
import { TelecareService } from '../../services/telecare.service';
import { PatientDetailComponent } from './patient-detail.component';

describe('PatientDetailComponent', () => {
  it('loads the patient record sections and supports timeline server pagination', () => {
    const patientHealthTimeline = vi.fn((_id: string, _from: string, _to: string, page: number) => of({
      patientId: 'patient',
      fromUtc: '2030-01-01T00:00:00Z',
      toUtc: '2030-01-31T00:00:00Z',
      page,
      pageSize: 3,
      totalCount: 6,
      totalCountIsComplete: true,
      sourceLimitReached: false,
      events: Array.from({ length: 3 }, (_, index): PatientTimelineEvent => ({
        sourceId: `event-${page}-${index}`,
        sourceType: 'PatientSymptom',
        occurredAtUtc: '2030-01-10T10:00:00Z',
        summary: `Belirti ${page}-${index}`,
        relatedConsultationId: null
      })),
      disclaimer: 'Özet bilgidir.'
    }));

    TestBed.configureTestingModule({
      imports: [PatientDetailComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: 'patient' }) } } },
        { provide: AuthService, useValue: { session: () => ({ role: 'Doctor', userId: 'doctor' }) } },
        { provide: TelecareService, useValue: {
          patient: () => of({ id: 'patient', firstName: 'Ada', lastName: 'Yılmaz', dateOfBirth: '1990-01-01', phoneNumber: null }),
          patientSymptomSummary: () => of({ count: 1, averageSeverity: 3, mostFrequentSymptoms: [], disclaimer: '' }),
          symptoms: () => of({ page: 1, pageSize: 10, totalCount: 0, items: [] }),
          patientHealthTimeline
        } },
        { provide: MeasurementInsightsService, useValue: { summary: () => of({ types: [], disclaimer: '' }) } },
        { provide: CarePlanService, useValue: { list: () => of({ page: 1, pageSize: 10, totalCount: 0, items: [] }) } }
      ]
    });

    const fixture = TestBed.createComponent(PatientDetailComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Ada Yılmaz');
    expect(fixture.nativeElement.textContent).toContain('Sayfa 1 / 2');
    expect(fixture.nativeElement.querySelectorAll('#patient-timeline .timeline-item')).toHaveLength(3);

    const nextButton = fixture.nativeElement.querySelector('#patient-timeline .pagination button:last-child') as HTMLButtonElement;
    nextButton.click();
    fixture.detectChanges();

    expect(patientHealthTimeline).toHaveBeenLastCalledWith('patient', expect.any(String), expect.any(String), 2, 3);
    expect(fixture.nativeElement.textContent).toContain('Sayfa 2 / 2');
    expect(fixture.nativeElement.querySelectorAll('#patient-timeline .timeline-item')).toHaveLength(3);
    expect(nextButton.disabled).toBe(true);
    fixture.destroy();
  });

  it('blocks a patient from opening another patient profile', () => {
    const patient = vi.fn();
    TestBed.configureTestingModule({
      imports: [PatientDetailComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: 'other-patient' }) } } },
        { provide: AuthService, useValue: { session: () => ({ role: 'Patient', userId: 'patient' }) } },
        { provide: TelecareService, useValue: { patient } },
        { provide: MeasurementInsightsService, useValue: {} },
        { provide: CarePlanService, useValue: {} }
      ]
    });

    const fixture = TestBed.createComponent(PatientDetailComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Bu hasta profiline erişim yetkiniz yok.');
    expect(patient).not.toHaveBeenCalled();
    fixture.destroy();
  });

  it('asks unauthenticated visitors to sign in without making a patient API request', () => {
    const patient = vi.fn();
    TestBed.configureTestingModule({
      imports: [PatientDetailComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: 'patient' }) } } },
        { provide: AuthService, useValue: { session: (): null => null } },
        { provide: TelecareService, useValue: { patient } },
        { provide: MeasurementInsightsService, useValue: {} },
        { provide: CarePlanService, useValue: {} }
      ]
    });

    const fixture = TestBed.createComponent(PatientDetailComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Hasta profilini görüntülemek için önce oturum açın.');
    expect(fixture.nativeElement.querySelector('a[href="/login"]')?.textContent).toContain('Giriş yap');
    expect(fixture.nativeElement.querySelector('button')).toBeNull();
    expect(patient).not.toHaveBeenCalled();
    fixture.destroy();
  });

  it('shows the HTTP status and retry action when the patient API fails', () => {
    const patient = vi.fn().mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    TestBed.configureTestingModule({
      imports: [PatientDetailComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: 'patient' }) } } },
        { provide: AuthService, useValue: { session: () => ({ role: 'Doctor', userId: 'doctor' }) } },
        { provide: TelecareService, useValue: { patient } },
        { provide: MeasurementInsightsService, useValue: {} },
        { provide: CarePlanService, useValue: {} }
      ]
    });

    const fixture = TestBed.createComponent(PatientDetailComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Hasta profili servisi hata verdi (HTTP 500).');
    expect(fixture.nativeElement.querySelector('button')?.textContent).toContain('Tekrar dene');
    expect(patient).toHaveBeenCalledTimes(1);
    fixture.destroy();
  });
});
