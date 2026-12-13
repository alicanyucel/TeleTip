import { ChangeDetectorRef, Component } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { RegisterRequest } from '../../models/auth.model';
import { AuthService } from '../../services/auth.service';
import { ErrorService } from '../../services/error.service';

@Component({
  selector: 'app-register',
  standalone: false,
  templateUrl: './register.component.html',
  styleUrl: './register.component.css'
})
export class RegisterComponent {
  request: RegisterRequest = { firstName: '', lastName: '', email: '', password: '', role: 'Patient' };
  loading = false;

  constructor(
    private readonly auth: AuthService,
    private readonly errors: ErrorService,
    private readonly changeDetector: ChangeDetectorRef,
    private readonly toastr: ToastrService,
    private readonly router: Router,
  ) {}

  submit(): void {
    if (this.loading) return;
    this.loading = true;
    const { firstName, lastName, email, password, role, phoneNumber } = this.request;
    const request: RegisterRequest = { firstName, lastName, email, password, role, phoneNumber };
    if (role === 'Patient') request.dateOfBirth = this.request.dateOfBirth;
    if (role === 'Doctor') {
      request.specialization = this.request.specialization;
      request.licenseNumber = this.request.licenseNumber;
      request.doctorRegistrationKey = this.request.doctorRegistrationKey;
    }
    if (role === 'Operator') request.operatorRegistrationKey = this.request.operatorRegistrationKey;
    this.auth.register(request).subscribe({
      next: () => {
        this.loading = false;
        this.changeDetector.markForCheck();
        this.toastr.success('Hesabınız oluşturuldu.');
        void this.router.navigate(['/dashboard']);
      },
      error: (error: unknown) => {
        this.loading = false;
        this.changeDetector.markForCheck();
        if (!(error instanceof HttpErrorResponse)) this.errors.show(error);
      }
    });
  }
}
