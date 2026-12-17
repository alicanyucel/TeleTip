import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { AuthResponse } from '../../models/auth.model';
import { AuthService } from '../../services/auth.service';
import { ErrorService } from '../../services/error.service';
import { RegisterComponent } from './register.component';

describe('RegisterComponent', () => {
  const authResponse: AuthResponse = {
    accessToken: 'token',
    tokenType: 'Bearer',
    expiresAtUtc: '2027-01-01T00:00:00Z',
    userId: 'user-id',
    email: 'ada@example.com',
    firstName: 'Ada',
    lastName: 'Lovelace',
    role: 'Patient'
  };

  it('requires a phone number and shows validation feedback before registration', async () => {
    const auth = { register: vi.fn().mockReturnValue(of(authResponse)) };
    TestBed.configureTestingModule({
      imports: [RegisterComponent],
      providers: [
        provideRouter([{ path: 'dashboard', component: RegisterComponent }]),
        { provide: AuthService, useValue: auth },
        { provide: ErrorService, useValue: { show: vi.fn() } },
        { provide: ToastrService, useValue: { success: vi.fn() } }
      ]
    });

    const fixture = TestBed.createComponent(RegisterComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const phone = fixture.nativeElement.querySelector('#register-phone') as HTMLInputElement;

    expect(phone.required).toBe(true);
    (fixture.nativeElement.querySelector('.register-submit') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Telefon numarası zorunludur.');
    expect(auth.register).not.toHaveBeenCalled();
  });

  it('rejects malformed phone numbers and submits a valid formatted number', async () => {
    const auth = { register: vi.fn().mockReturnValue(of(authResponse)) };
    TestBed.configureTestingModule({
      imports: [RegisterComponent],
      providers: [
        provideRouter([{ path: 'dashboard', component: RegisterComponent }]),
        { provide: AuthService, useValue: auth },
        { provide: ErrorService, useValue: { show: vi.fn() } },
        { provide: ToastrService, useValue: { success: vi.fn() } }
      ]
    });

    const fixture = TestBed.createComponent(RegisterComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const setInput = async (selector: string, value: string) => {
      const input = fixture.nativeElement.querySelector(selector) as HTMLInputElement;
      input.value = value;
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      await fixture.whenStable();
    };

    await setInput('#register-first-name', 'Ada');
    await setInput('#register-last-name', 'Lovelace');
    await setInput('#register-email', 'ada@example.com');
    await setInput('#register-password', 'Password1234');
    await setInput('#register-birth-date', '1990-01-01');
    await setInput('#register-phone', '0555 abc 45 67');
    (fixture.nativeElement.querySelector('.register-submit') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('7–15 rakam girin');
    expect(auth.register).not.toHaveBeenCalled();

    await setInput('#register-phone', '0555 123 45 67');
    (fixture.nativeElement.querySelector('.register-submit') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(auth.register).toHaveBeenCalledWith(expect.objectContaining({ phoneNumber: '0555 123 45 67' }));
  });
});
