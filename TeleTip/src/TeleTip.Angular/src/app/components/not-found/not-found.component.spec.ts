import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { describe, expect, it } from 'vitest';
import { AppRoutingModule } from '../../app-routing-module';
import { NotFoundComponent } from './not-found.component';

describe('NotFoundComponent', () => {
  it('redirects an unknown route to the 404 page', async () => {
    TestBed.configureTestingModule({ imports: [AppRoutingModule] });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/missing-page/nested', NotFoundComponent);
    expect(TestBed.inject(Router).url).toBe('/not-found');
    expect(harness.routeNativeElement?.textContent).toContain('Sayfa bulunamadı');
    expect(harness.routeNativeElement?.querySelector('a')?.getAttribute('href')).toBe('/');
  });
});
