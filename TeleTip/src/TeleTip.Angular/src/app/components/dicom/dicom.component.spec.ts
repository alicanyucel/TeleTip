import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { AuthService } from '../../services/auth.service';
import { DicomService } from '../../services/dicom.service';
import { LanguageService } from '../../services/language.service';
import { TelecareService } from '../../services/telecare.service';
import { DicomComponent } from './dicom.component';

describe('DicomComponent', () => {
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
