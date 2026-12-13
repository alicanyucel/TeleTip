import { TestBed } from '@angular/core/testing';
import { ToastrService } from 'ngx-toastr';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { TelecareMutationsService } from '../../services/telecare-mutations.service';
import { ClinicalRecordActionsComponent } from './clinical-record-actions.component';

describe('ClinicalRecordActionsComponent', () => {
  it('preserves an unchanged measurement timestamp and device when updating', () => {
    const update = vi.fn().mockReturnValue(of(undefined));
    TestBed.configureTestingModule({
      imports: [ClinicalRecordActionsComponent],
      providers: [
        { provide: TelecareMutationsService, useValue: { update } },
        { provide: ToastrService, useValue: { success: vi.fn(), error: vi.fn() } }
      ]
    });
    const fixture = TestBed.createComponent(ClinicalRecordActionsComponent);
    const component = fixture.componentInstance;
    component.record = { kind: 'measurements', value: {
      id: 'm', deviceId: 'device', type: 0, value: 80, unit: 'bpm', measuredAt: '2026-01-01T10:00:15.1234567Z'
    } };
    fixture.detectChanges();
    component.edit();
    if (!component.measurement) throw new Error('Measurement form was not initialized.');
    component.measurement.value = 81;
    component.saveMeasurement();
    expect(update).toHaveBeenCalledWith('measurements', 'm', {
      type: 0, value: 81, unit: 'bpm', measuredAt: '2026-01-01T10:00:15.1234567Z', deviceId: 'device'
    });
  });

  it('does not send an out-of-range analysis risk score', () => {
    const update = vi.fn();
    const error = vi.fn();
    TestBed.configureTestingModule({
      imports: [ClinicalRecordActionsComponent],
      providers: [
        { provide: TelecareMutationsService, useValue: { update } },
        { provide: ToastrService, useValue: { success: vi.fn(), error } }
      ]
    });
    const fixture = TestBed.createComponent(ClinicalRecordActionsComponent);
    const component = fixture.componentInstance;
    component.record = { kind: 'analyses', value: { id: 'a', type: 0, analysisResult: 'Test', riskScore: 0.5, analyzedAt: '2026-01-01' } };
    component.edit();
    if (!component.analysis) throw new Error('Analysis form was not initialized.');
    component.analysis.riskScore = 2;
    component.saveAnalysis();
    expect(update).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalled();
  });
});
