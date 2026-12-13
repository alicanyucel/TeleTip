import { HttpBackend, HttpClient, HttpErrorResponse } from '@angular/common/http';
import { throwError } from 'rxjs';
import { AuthService } from './auth.service';

export function demoHttpError(): HttpErrorResponse {
  return new HttpErrorResponse({ status: 403, statusText: 'Demo mode',
    error: 'Demo modunda API işlemleri kullanılamaz. Gerçek veriler için giriş yapın.' });
}

export function anonymousHttpClient(backend: HttpBackend, auth: AuthService): HttpClient {
  return new HttpClient({
    handle: request => auth.isDemo() ? throwError(() => demoHttpError()) : backend.handle(request)
  });
}
