import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { of } from 'rxjs';
import Swal from 'sweetalert2';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../services/auth.service';
import { DicomService } from '../../services/dicom.service';
import { LanguageService } from '../../services/language.service';
import { TelecareService } from '../../services/telecare.service';
import { DicomComponent } from './dicom.component';

describe('DicomComponent', () => {
  it('renders DICOM records returned by the API', () => {
    TestBed.configureTestingModule({
      imports: [DicomComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { session: () => ({ role: 'Admin', userId: 'admin' }) } },
        { provide: DicomService, useValue: { list: () => of([{
          id: 'study-1',
          patientId: 'patient-1',
          originalFileName: 'synthetic-ct-demo.dcm',
          studyInstanceUid: 'study-uid',
          seriesInstanceUid: 'series-uid',
          sopInstanceUid: 'sop-uid',
          modality: 'CT',
          studyDate: '20270101',
          seriesDescription: 'Synthetic phantom sample',
          studyDescription: 'Synthetic CT Demo',
          clinicalNotes: null,
          status: 'Uploaded',
          aiAnalysisId: null,
          createdAt: '2027-01-01T01:37:36Z'
        }]) } },
        { provide: TelecareService, useValue: { patients: () => of([]) } },
        { provide: LanguageService, useValue: { translate: (text: string) => text } },
        { provide: ToastrService, useValue: {} }
      ]
    });

    const fixture = TestBed.createComponent(DicomComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('synthetic-ct-demo.dcm');
    expect(fixture.componentInstance.studies).toHaveLength(1);
  });

  it('shows the DICOM metadata interpretation in a modal', async () => {
    const analyze = vi.fn().mockReturnValue(of({
      id: 'analysis-1',
      type: 0,
      analysisResult: 'Test metadata interpretation',
      riskScore: null,
      analyzedAt: '2027-01-01T00:00:00Z'
    }));
    const fire = vi.spyOn(Swal, 'fire')
      .mockResolvedValueOnce({ isConfirmed: true, isDenied: false, isDismissed: false })
      .mockResolvedValueOnce({ isConfirmed: true, isDenied: false, isDismissed: false });

    TestBed.configureTestingModule({
      imports: [DicomComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { session: () => ({ role: 'Doctor', userId: 'doctor' }) } },
        { provide: DicomService, useValue: { list: () => of([]), analyze } },
        { provide: TelecareService, useValue: { patients: () => of([]) } },
        { provide: LanguageService, useValue: { translate: (text: string) => text } },
        { provide: ToastrService, useValue: {} }
      ]
    });

    const fixture = TestBed.createComponent(DicomComponent);
    fixture.detectChanges();
    await fixture.componentInstance.analyze({
      id: 'study-1',
      patientId: 'patient-1',
      originalFileName: 'study.dcm',
      studyInstanceUid: null,
      seriesInstanceUid: null,
      sopInstanceUid: null,
      modality: null,
      studyDate: null,
      seriesDescription: null,
      studyDescription: null,
      clinicalNotes: null,
      status: 'Uploaded',
      aiAnalysisId: null,
      createdAt: '2027-01-01T00:00:00Z'
    });

    expect(analyze).toHaveBeenCalledWith('study-1');
    expect(fire).toHaveBeenCalledTimes(2);
    expect(fire.mock.calls[1][0]).toMatchObject({
      title: 'Metadata yorumu (tanı değildir)',
      icon: 'info',
      confirmButtonText: 'Kapat'
    });
  });

  it('lets administrators select a patient for a DICOM upload', () => {
    TestBed.configureTestingModule({
      imports: [DicomComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { session: () => ({ role: 'Admin', userId: 'admin' }) } },
        { provide: DicomService, useValue: { list: () => of([]) } },
        { provide: TelecareService, useValue: {
          patients: () => of([{ id: 'patient-1', firstName: 'Test', lastName: 'Patient', dateOfBirth: '', phoneNumber: null }])
        } },
        { provide: LanguageService, useValue: { translate: (text: string) => text } },
        { provide: ToastrService, useValue: {} }
      ]
    });

    const fixture = TestBed.createComponent(DicomComponent);
    fixture.detectChanges();

    const patientSelect = fixture.nativeElement.querySelector('select[name="patientId"]') as HTMLSelectElement | null;
    expect(patientSelect).not.toBeNull();
    expect(patientSelect?.textContent).toContain('Test Patient');
  });
});
