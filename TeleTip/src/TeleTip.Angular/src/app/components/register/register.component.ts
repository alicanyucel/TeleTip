import { ChangeDetectorRef, Component } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule, NgForm } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { RegisterRequest } from '../../models/auth.model';
import { AuthService } from '../../services/auth.service';
import { ErrorService } from '../../services/error.service';
import { LanguageService } from '../../services/language.service';
import { TranslatePipe } from '../../pipe/translate.pipe';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [FormsModule, RouterLink, TranslatePipe],
  templateUrl: './register.component.html',
  styleUrl: './register.component.css'
})
export class RegisterComponent {
  request: RegisterRequest = { firstName: '', lastName: '', email: '', password: '', phoneNumber: '', role: 'Patient' };
  loading = false;
  readonly phonePattern = /^(?=(?:\D*\d){7,15}\D*$)\+?[0-9 ()-]{7,30}$/;
  readonly today = this.localDate(new Date());

  constructor(
    private readonly auth: AuthService,
    private readonly errors: ErrorService,
    private readonly changeDetector: ChangeDetectorRef,
    private readonly toastr: ToastrService,
    private readonly router: Router,
    private readonly language: LanguageService,
  ) {}

  submit(form: NgForm): void {
    if (this.loading) return;
    if (form.invalid) {
      form.control.markAllAsTouched();
      return;
    }

    this.loading = true;
    const { firstName, lastName, email, password, role } = this.request;
    const request: RegisterRequest = {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      email: email.trim(),
      password,
      role,
      phoneNumber: this.request.phoneNumber.trim()
    };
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
        this.toastr.success(this.language.translate('Hesabınız oluşturuldu.'));
        void this.router.navigate(['/dashboard']);
      },
      error: (error: unknown) => {
        this.loading = false;
        this.changeDetector.markForCheck();
        if (!(error instanceof HttpErrorResponse)) this.errors.show(error);
      }
    });
  }

  private localDate(date: Date): string {
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${date.getFullYear()}-${month}-${day}`;
  }
}
