import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../services/auth.service';
import { IoTService } from '../../services/iot.service';
import { TelecareService } from '../../services/telecare.service';
import { IoTDevicesComponent } from './iot-devices.component';

describe('IoTDevicesComponent', () => {
  it('uses the patient identity and rejects invalid measurements', () => {
    const create = vi.fn().mockReturnValue(of({}));
    const createMeasurement = vi.fn().mockReturnValue(of({}));
    const error = vi.fn();
    const device = { id: 'device', patientId: 'patient', name: 'Saat', serialNumber: '123', type: 0, isActive: true };
    TestBed.configureTestingModule({
      imports: [IoTDevicesComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { session: () => ({ role: 'Patient', userId: 'patient' }) } },
        { provide: IoTService, useValue: {
          list: () => of([device]), create, createMeasurement,
          measurements: () => of({ items: [], totalCount: 0, pageSize: 50 })
        } },
        { provide: TelecareService, useValue: {} },
        { provide: ToastrService, useValue: { success: vi.fn(), error } }
      ]
    });
    const fixture = TestBed.createComponent(IoTDevicesComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.form = { name: ' Saat ', serialNumber: ' 123 ', type: 0 };
    component.save();
    expect(create).toHaveBeenCalledWith({ patientId: 'patient', name: 'Saat', serialNumber: '123', type: 0 });

    component.select(device);
    component.measurementValue = -1;
    component.unit = 'bpm';
    component.measuredAt = '2026-01-01T10:00';
    component.addMeasurement();
    expect(createMeasurement).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalled();

    component.measurementValue = 80;
    component.addMeasurement();
    expect(createMeasurement).toHaveBeenCalledWith('device', {
      type: 0, value: 80, unit: 'bpm', measuredAt: new Date('2026-01-01T10:00').toISOString()
    });
  });
});
