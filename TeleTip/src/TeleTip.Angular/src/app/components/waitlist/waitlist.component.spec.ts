import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../services/auth.service';
import { TelecareService } from '../../services/telecare.service';
import { WaitlistComponent } from './waitlist.component';

describe('WaitlistComponent', () => {
  it('lets a patient join with an ordered future availability window', async () => {
    const joinWaitlist = vi.fn().mockReturnValue(of({}));
    const error = vi.fn();
    TestBed.configureTestingModule({
      imports: [WaitlistComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { session: () => ({ role: 'Patient' }) } },
        { provide: TelecareService, useValue: { waitlist: () => of([]), doctors: () => of([]), joinWaitlist } },
        { provide: ToastrService, useValue: { success: vi.fn(), error } }
      ]
    });
    const fixture = TestBed.createComponent(WaitlistComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.doctorId = 'doctor';
    component.availableFrom = '2099-01-01T10:00';
    component.availableUntil = '2099-01-01T09:00';
    component.join();
    expect(joinWaitlist).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalled();

    component.availableUntil = '2099-01-01T12:00';
    component.join();
    expect(joinWaitlist).toHaveBeenCalledWith({
      doctorId: 'doctor',
      availableFrom: new Date(component.availableFrom).toISOString(),
      availableUntil: new Date(component.availableUntil).toISOString()
    });
  });

  it('shows doctor actions instead of patient actions', () => {
    TestBed.configureTestingModule({
      imports: [WaitlistComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { session: () => ({ role: 'Doctor' }) } },
        { provide: TelecareService, useValue: { waitlist: () => of([{
          id: 'entry', patientId: 'patient', doctorId: 'doctor', status: 0,
          availableFromUtc: '2099-01-01T10:00:00Z', availableUntilUtc: '2099-01-01T12:00:00Z',
          offeredScheduledAtUtc: null, offerExpiresAtUtc: null
        }]) } },
        { provide: ToastrService, useValue: { success: vi.fn(), error: vi.fn() } }
      ]
    });
    const fixture = TestBed.createComponent(WaitlistComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Saat teklif et');
    expect(fixture.nativeElement.textContent).not.toContain('Kaydı iptal et');
    expect(fixture.nativeElement.textContent).not.toContain('Bekleme listesine katıl');
  });
});
