import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../services/auth.service';
import { SymptomInsightsService } from '../../services/symptom-insights.service';
import { TelecareService } from '../../services/telecare.service';
import { SymptomsComponent } from './symptoms.component';

describe('SymptomsComponent', () => {
  it('does not call patient symptom APIs for a non-patient account', () => {
    const symptoms = vi.fn();
    TestBed.configureTestingModule({
      imports: [SymptomsComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { session: () => ({ role: 'Doctor', userId: 'doctor-id' }) } },
        { provide: TelecareService, useValue: { symptoms } },
        { provide: SymptomInsightsService, useValue: {} },
        { provide: ToastrService, useValue: { error: vi.fn(), success: vi.fn() } }
      ]
    });

    const fixture = TestBed.createComponent(SymptomsComponent);
    fixture.detectChanges();

    expect(symptoms).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('yalnızca hasta hesabıyla kullanılabilir');
    expect(fixture.nativeElement.textContent).not.toContain('Yeni belirti kaydı');
  });
});
