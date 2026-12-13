import { TestBed } from '@angular/core/testing';
import { ToastrService } from 'ngx-toastr';
import { of, throwError } from 'rxjs';
import Swal from 'sweetalert2';
import { describe, expect, it, vi } from 'vitest';
import { TelecareMutationsService } from '../../services/telecare-mutations.service';
import { ClinicalRecordActionsComponent } from './clinical-record-actions.component';

describe('ClinicalRecordActionsComponent', () => {
  it('updates device details and emits a refresh after success', () => {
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
    component.record = { kind: 'devices', value: { id: 'device', name: 'Saat', serialNumber: '123', type: 0, isActive: true } };
    const changed = vi.spyOn(component.changed, 'emit');
    component.edit();
    if (!component.device) throw new Error('Device form was not initialized.');
    component.device.name = ' Yeni saat '; component.device.type = 1;
    component.saveDevice();
    expect(update).toHaveBeenCalledWith('devices', 'device', { name: 'Yeni saat', serialNumber: '123', type: 1 });
    expect(changed).toHaveBeenCalledOnce();
  });

  it('confirms device archival and blocks retries after an uncertain error', async () => {
    const fire = vi.spyOn(Swal, 'fire').mockResolvedValue({ isConfirmed: true, isDenied: false, isDismissed: false });
    const remove = vi.fn().mockReturnValue(throwError(() => new Error('network')));
    TestBed.configureTestingModule({
      imports: [ClinicalRecordActionsComponent],
      providers: [
        { provide: TelecareMutationsService, useValue: { delete: remove } },
        { provide: ToastrService, useValue: { success: vi.fn(), error: vi.fn() } }
      ]
    });
    try {
      const fixture = TestBed.createComponent(ClinicalRecordActionsComponent);
      const component = fixture.componentInstance;
      component.record = { kind: 'devices', value: { id: 'device', name: 'Saat', serialNumber: '123', type: 0, isActive: true } };
      await component.remove(); await component.remove();
      expect(fire).toHaveBeenCalledOnce();
      expect(fire.mock.calls[0][0]).toMatchObject({ text: expect.stringContaining('fiziksel cihazı kapatmaz') });
      expect(remove).toHaveBeenCalledOnce();
      expect(remove).toHaveBeenCalledWith('devices', 'device');
      expect(component.deviceUncertain).toBe(true);
    } finally { fire.mockRestore(); }
  });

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
