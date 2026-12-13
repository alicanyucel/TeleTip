import { ChangeDetectorRef, Component } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { ErrorService } from '../../services/error.service';

@Component({
  selector: 'app-login',
  standalone: false,
  templateUrl: './login.component.html',
  styleUrl: './login.component.css'
})
export class LoginComponent {
  email = '';
  password = '';
  loading = false;

  constructor(
    public readonly auth: AuthService,
    private readonly errors: ErrorService,
    private readonly changeDetector: ChangeDetectorRef,
    private readonly router: Router,
    private readonly route: ActivatedRoute,
  ) {}

  enterDemo(): void {
    if (!this.auth.demoAvailable || this.loading) return;
    this.auth.startDemo();
    void this.router.navigateByUrl('/dashboard');
  }

  submit(): void {
    if (this.loading) return;
    this.loading = true;
    this.auth.login({ email: this.email, password: this.password }).subscribe({
      next: () => {
        this.loading = false;
        this.changeDetector.markForCheck();
        const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
        void this.router.navigateByUrl(returnUrl?.startsWith('/') && !returnUrl.startsWith('//') ? returnUrl : '/dashboard');
      },
      error: (error: unknown) => {
        this.loading = false;
        this.changeDetector.markForCheck();
        if (!(error instanceof HttpErrorResponse)) this.errors.show(error);
      }
    });
  }
}
