import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../services/auth.service';
import { MeasurementInsightsService } from '../../services/measurement-insights.service';
import { TelecareService } from '../../services/telecare.service';
import { MeasurementInsightsComponent } from './measurement-insights.component';

describe('MeasurementInsightsComponent', () => {
  it('blocks mixed-unit comparisons instead of displaying a misleading result', () => {
    const compare = vi.fn();
    TestBed.configureTestingModule({
      imports: [MeasurementInsightsComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { session: () => ({ role: 'Patient', userId: 'patient' }) } },
        { provide: TelecareService, useValue: {} },
        { provide: MeasurementInsightsService, useValue: { units: () => of(['mg/dL', 'mmol/L']), compare } }
      ]
    });
    const fixture = TestBed.createComponent(MeasurementInsightsComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.view = 'compare'; component.type = 2;
    component.secondFrom = '2026-01-01T10:00'; component.secondTo = '2026-01-02T10:00';
    component.load(1);
    expect(compare).not.toHaveBeenCalled();
    expect(component.error).toContain('birden fazla birim');
  });

  it('rejects invalid date ranges before requesting the backend', () => {
    const summary = vi.fn();
    TestBed.configureTestingModule({
      imports: [MeasurementInsightsComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { session: () => ({ role: 'Patient', userId: 'patient' }) } },
        { provide: TelecareService, useValue: {} },
        { provide: MeasurementInsightsService, useValue: { summary } }
      ]
    });
    const fixture = TestBed.createComponent(MeasurementInsightsComponent);
    fixture.detectChanges();
    fixture.componentInstance.from = '2026-01-01T00:00'; fixture.componentInstance.to = '2026-04-02T00:00';
    fixture.componentInstance.load(1);
    expect(summary).not.toHaveBeenCalled();
    expect(fixture.componentInstance.error).toContain('90 gün');
  });
});
