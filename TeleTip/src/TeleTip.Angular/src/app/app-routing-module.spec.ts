import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppRoutingModule } from './app-routing-module';
import { DashboardComponent } from './components/dashboard/dashboard.component';
import { MeasurementInsightsComponent } from './components/measurement-insights/measurement-insights.component';
import { environment } from './environments/environment';
import { authInterceptor } from './interceptors/auth.interceptor';
import { ErrorService } from './services/error.service';

describe('unguarded routes', () => {
  afterEach(() => sessionStorage.clear());

  it('opens the dashboard and a formerly role-restricted page without a session', async () => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      imports: [AppRoutingModule],
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: ErrorService, useValue: { show: vi.fn() } }
      ]
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/', DashboardComponent);
    const http = TestBed.inject(HttpTestingController);
    const request = http.expectOne(`${environment.apiUrl}/dashboard/summary`);
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(TestBed.inject(Router).url).toBe('/dashboard');
    await harness.navigateByUrl('/measurement-insights', MeasurementInsightsComponent);
    expect(TestBed.inject(Router).url).toBe('/measurement-insights');
    http.verify();
  });
});
