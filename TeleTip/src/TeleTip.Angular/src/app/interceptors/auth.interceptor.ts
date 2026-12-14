import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { environment } from '../environments/environment';
import { AuthService } from '../services/auth.service';
import { ErrorService } from '../services/error.service';
import { demoHttpError } from '../services/demo-http';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  if (auth.isDemo()) {
    const error = demoHttpError();
    inject(ErrorService).show(error);
    return throwError(() => error);
  }
  if (!req.url.startsWith(`${environment.apiUrl}/`)) return next(req);
  const errors = inject(ErrorService);
  const router = inject(Router);
  const token = auth.getToken();
  const isAuthRequest = req.url.startsWith(`${environment.apiUrl}/auth/`);
  const request = token && !isAuthRequest
    ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : req;
  return next(request).pipe(catchError(error => {
    if (error.status === 401 && !isAuthRequest) {
      auth.logout();
      if (!router.url.startsWith('/login') && !router.url.startsWith('/register')) {
        void router.navigateByUrl('/login');
      }
    }
    errors.show(error);
    return throwError(() => error);
  }));
};
