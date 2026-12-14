import { TestBed } from '@angular/core/testing';
import { ToastrService } from 'ngx-toastr';
import { of } from 'rxjs';
import Swal from 'sweetalert2';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../services/auth.service';
import { EmergencyAmbulance, EmergencyIncident, EmergencyService } from '../../services/emergency.service';
import { EmergencyFleetComponent } from './emergency-fleet.component';
import { EmergencyDeviceService } from '../../services/emergency-device.service';

describe('EmergencyFleetComponent', () => {
  const ambulance: EmergencyAmbulance = {
    id: 'a1', name: 'Test', plateNumber: 'TEST', latitude: 41, longitude: 29,
    status: 0, locationIsStale: true, capabilities: ['AED'], lastHeartbeatAt: null, updatedAt: '2026-01-01T00:00:00Z'
  };
  const otherIncident: EmergencyIncident = {
    id: 'other', patientId: 'patient', operatorId: 'admin', latitude: 42, longitude: 30,
    accuracyMeters: null, addressHint: null, status: 2, ambulanceId: 'other-ambulance', createdAt: '2026-01-01T00:00:00Z'
  };
  const updateAmbulanceStatus = vi.fn(() => of(ambulance));
  const updateAvailability = vi.fn(() => of(ambulance));
  const route = vi.fn();
  const cancelAmbulanceAssignment = vi.fn(() => of(otherIncident));
  const dispatch = vi.fn(() => of({ incident: { ...otherIncident, ambulanceId: 'a1' }, ambulance }));
  const createAmbulance = vi.fn(() => of(ambulance));
  const error = vi.fn();

  function setup(vehicle: EmergencyAmbulance = ambulance, incidents: EmergencyIncident[] = [otherIncident]) {
    TestBed.configureTestingModule({
      imports: [EmergencyFleetComponent],
      providers: [
        { provide: AuthService, useValue: { session: () => ({ role: 'Admin' }), isDemo: () => false, getToken: (): string | null => null } },
        { provide: EmergencyDeviceService, useValue: {} },
        { provide: EmergencyService, useValue: {
          ambulances: () => of([vehicle]), myIncidents: () => of(incidents), openIncidents: () => of([]),
          updateAmbulanceStatus, updateAvailability, cancelAmbulanceAssignment, dispatch, route, createAmbulance
        } },
        { provide: ToastrService, useValue: { success: vi.fn(), error, info: vi.fn() } }
      ]
    });
    const fixture = TestBed.createComponent(EmergencyFleetComponent);
    fixture.detectChanges();
    return fixture;
  }

  function click(root: HTMLElement, label: string) {
    const button = Array.from(root.querySelectorAll('button')).find(item => item.textContent?.trim() === label);
    expect(button).toBeDefined();
    button!.click();
  }

  afterEach(() => { vi.restoreAllMocks(); vi.clearAllMocks(); });

  it('opens management on the selected card and sends confirmed status and capability changes', async () => {
    const confirm = vi.spyOn(Swal, 'fire').mockResolvedValue({ isConfirmed: true, isDenied: false, isDismissed: false });
    const fixture = setup();
    const root: HTMLElement = fixture.nativeElement;
    click(root, 'Yönet');
    fixture.detectChanges();
    expect(root.querySelector('.fleet-card')?.textContent).toContain('Test yönetimi');
    click(root, 'Çevrimdışı yap');
    await fixture.whenStable();
    expect(updateAmbulanceStatus).toHaveBeenCalledWith('a1', 4);
    click(root, 'Müsait yap');
    await fixture.whenStable();
    expect(updateAmbulanceStatus).toHaveBeenCalledWith('a1', 0);
    fixture.componentInstance.capabilities = 'AED, Oksijen';
    fixture.componentInstance.available = true;
    fixture.detectChanges();
    click(root, 'Müsaitlik ve yetenekleri kaydet');
    await fixture.whenStable();
    expect(updateAvailability).toHaveBeenCalledWith('a1', true, ['AED', 'Oksijen']);
    expect(confirm).toHaveBeenCalledTimes(3);
    fixture.destroy();
  });

  it('tracks only the chosen ambulance without using another incident as a route', () => {
    const fixture = setup();
    const root: HTMLElement = fixture.nativeElement;
    click(root, 'Takip et');
    fixture.detectChanges();
    expect(fixture.componentInstance.trackedIncident).toBeNull();
    expect(fixture.componentInstance.trackedAmbulance?.id).toBe('a1');
    expect(root.textContent).toContain('Son bilinen konum');
    expect(root.textContent).toContain('Araç konumu eski');
    expect(route).not.toHaveBeenCalled();
    fixture.destroy();
  });

  it('lets an admin release the selected ambulance assignment after confirmation', async () => {
    vi.spyOn(Swal, 'fire').mockResolvedValue({ isConfirmed: true, isDenied: false, isDismissed: false });
    const assigned = { ...ambulance, status: 1 };
    const incident = { ...otherIncident, id: 'my-incident', ambulanceId: assigned.id };
    const fixture = setup(assigned, [incident]);
    const refreshed = vi.fn();
    fixture.componentInstance.assignmentCancelled.subscribe(refreshed);

    click(fixture.nativeElement, 'Görevi bırak');
    await fixture.whenStable();

    expect(cancelAmbulanceAssignment).toHaveBeenCalledWith('my-incident');
    expect(refreshed).toHaveBeenCalledOnce();
    fixture.destroy();
  });

  it('does not release an ambulance without a matching managed incident', async () => {
    const confirm = vi.spyOn(Swal, 'fire').mockResolvedValue({ isConfirmed: false, isDenied: false, isDismissed: true });
    const assigned = { ...ambulance, status: 1 };
    const fixture = setup(assigned, [otherIncident]);

    click(fixture.nativeElement, 'Görevi bırak');
    await fixture.whenStable();

    expect(confirm).not.toHaveBeenCalled();
    expect(cancelAmbulanceAssignment).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalled();
    fixture.destroy();
  });

  it('does not release the assignment if confirmation is declined', async () => {
    vi.spyOn(Swal, 'fire').mockResolvedValue({ isConfirmed: false, isDenied: false, isDismissed: true });
    const assigned = { ...ambulance, status: 1 };
    const fixture = setup(assigned, [{ ...otherIncident, ambulanceId: assigned.id }]);

    click(fixture.nativeElement, 'Görevi bırak');
    await fixture.whenStable();

    expect(cancelAmbulanceAssignment).not.toHaveBeenCalled();
    expect(fixture.componentInstance.busy).toBe(false);
    fixture.destroy();
  });

  it('reactivates a returning ambulance and allows it to be assigned again', async () => {
    vi.spyOn(Swal, 'fire').mockResolvedValue({ isConfirmed: true, isDenied: false, isDismissed: false });
    route.mockReturnValue(of(null));
    const incident: EmergencyIncident = { ...otherIncident, status: 1, ambulanceId: null };
    const fixture = setup({ ...ambulance, status: 3 }, [incident]);
    const api = TestBed.inject(EmergencyService);
    vi.spyOn(api, 'ambulances').mockReturnValue(of([ambulance]));
    const root: HTMLElement = fixture.nativeElement;

    click(root, 'Yönet');
    fixture.detectChanges();
    expect(root.textContent).toContain('iptal edilen görev yeniden başlamaz');
    click(root, 'Yeniden aktif et');
    await fixture.whenStable();
    fixture.detectChanges();

    expect(updateAmbulanceStatus).toHaveBeenCalledWith('a1', 0);
    expect(root.querySelector('.fleet-badge')?.textContent).toContain('Müsait');
    click(root, 'Olaya ata');
    await fixture.whenStable();
    expect(dispatch).toHaveBeenCalledWith(incident.id, 'a1');
    fixture.destroy();
  });

  it('does not reactivate an ambulance assigned to an active incident', () => {
    const fixture = setup({ ...ambulance, status: 1 });
    const root: HTMLElement = fixture.nativeElement;
    click(root, 'Yönet');
    fixture.detectChanges();
    const button = Array.from(root.querySelectorAll('button')).find(item => item.textContent?.trim() === 'Müsait yap');
    expect(button?.disabled).toBe(true);
    expect(updateAmbulanceStatus).not.toHaveBeenCalled();
    fixture.destroy();
  });

  it('creates an ambulance with its phone number and displays fleet contacts', () => {
    const fixture = setup({ ...ambulance, phoneNumber: '+90 555 123 45 67' });
    expect(fixture.nativeElement.textContent).toContain('+90 555 123 45 67');
    const component = fixture.componentInstance;
    component.name = ' Test ';
    component.plateNumber = ' 34 TEST ';
    component.phoneNumber = ' +90 555 123 45 67 ';
    component.latitude = 41;
    component.longitude = 29;
    component.create();
    expect(createAmbulance).toHaveBeenCalledWith({
      name: 'Test', plateNumber: '34 TEST', phoneNumber: '+90 555 123 45 67', latitude: 41, longitude: 29
    });
    fixture.destroy();
  });

  it('rejects invalid phone numbers before creating an ambulance', () => {
    const fixture = setup();
    const component = fixture.componentInstance;
    component.name = 'Test';
    component.plateNumber = '34 TEST';
    component.phoneNumber = '123';
    component.latitude = 41;
    component.longitude = 29;
    component.create();
    expect(createAmbulance).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalled();
    fixture.destroy();
  });
});
