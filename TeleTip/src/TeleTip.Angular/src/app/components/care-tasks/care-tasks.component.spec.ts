import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../services/auth.service';
import { TelecareService } from '../../services/telecare.service';
import { CareTasksComponent } from './care-tasks.component';

describe('CareTasksComponent', () => {
  it('loads the selected endpoint views and task summary', () => {
    const overdueCareTasks = vi.fn().mockReturnValue(of([]));
    const careTasksForPatient = vi.fn().mockReturnValue(of({ page: 1, pageSize: 50, totalCount: 0, items: [] }));
    const service = {
      careTasks: vi.fn().mockReturnValue(of({ page: 1, pageSize: 50, totalCount: 0, items: [] })),
      careTasksSummary: vi.fn().mockReturnValue(of({ statusCounts: [], overdueOpenItems: 0 })),
      myCareTasks: vi.fn().mockReturnValue(of({ page: 1, pageSize: 50, totalCount: 0, items: [] })),
      overdueCareTasks,
      dueSoonCareTasks: vi.fn().mockReturnValue(of([])),
      dueTodayCareTasks: vi.fn().mockReturnValue(of([])),
      careTasksForPatient,
      careTasksForConference: vi.fn().mockReturnValue(of([]))
    };
    TestBed.configureTestingModule({
      imports: [CareTasksComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { isDemo: () => false, session: () => ({ role: 'Doctor', userId: 'doctor' }) } },
        { provide: TelecareService, useValue: service },
        { provide: ToastrService, useValue: { success: vi.fn(), error: vi.fn() } }
      ]
    });

    const fixture = TestBed.createComponent(CareTasksComponent);
    fixture.detectChanges();
    expect(service.careTasks).toHaveBeenCalled();
    expect(service.careTasksSummary).toHaveBeenCalled();

    const component = fixture.componentInstance;
    component.view = 'overdue';
    component.load();
    expect(overdueCareTasks).toHaveBeenCalled();

    component.view = 'patient';
    component.patientId = 'patient';
    component.load();
    expect(careTasksForPatient).toHaveBeenCalledWith('patient', 1, 50);
  });

  it('requires both valid bounds for a date-filtered list', () => {
    const careTasks = vi.fn();
    TestBed.configureTestingModule({
      imports: [CareTasksComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { isDemo: () => false, session: () => ({ role: 'Patient', userId: 'patient' }) } },
        { provide: TelecareService, useValue: { careTasks } },
        { provide: ToastrService, useValue: { success: vi.fn(), error: vi.fn() } }
      ]
    });

    const component = TestBed.createComponent(CareTasksComponent).componentInstance;
    component.dueFrom = '2030-01-01T00:00';
    component.load();
    expect(component.filterError).toContain('birlikte');
    expect(careTasks).not.toHaveBeenCalled();
  });

  it('explains that real API data is unavailable in demo mode without making API calls', () => {
    const careTasks = vi.fn();
    const summary = vi.fn();
    TestBed.configureTestingModule({
      imports: [CareTasksComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { isDemo: () => true, session: () => ({ role: 'Doctor', userId: 'doctor' }) } },
        { provide: TelecareService, useValue: { careTasks, careTasksSummary: summary } },
        { provide: ToastrService, useValue: { success: vi.fn(), error: vi.fn() } }
      ]
    });

    const fixture = TestBed.createComponent(CareTasksComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Demo modunda gerçek takip görevleri yüklenmez');
    expect(careTasks).not.toHaveBeenCalled();
    expect(summary).not.toHaveBeenCalled();
    fixture.destroy();
  });

  it('distinguishes API connection failures from task loading errors', () => {
    TestBed.configureTestingModule({
      imports: [CareTasksComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { isDemo: () => false, session: () => ({ role: 'Doctor', userId: 'doctor' }) } },
        { provide: TelecareService, useValue: {
          careTasks: () => throwError(() => new HttpErrorResponse({ status: 0 })),
          careTasksSummary: () => of({ statusCounts: [], overdueOpenItems: 0 })
        } },
        { provide: ToastrService, useValue: { success: vi.fn(), error: vi.fn() } }
      ]
    });

    const fixture = TestBed.createComponent(CareTasksComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('API sunucusuna ulaşılamıyor');
    fixture.destroy();
  });
});
