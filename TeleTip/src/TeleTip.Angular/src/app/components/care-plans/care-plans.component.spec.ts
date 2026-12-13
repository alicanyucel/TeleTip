import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { defer, of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../services/auth.service';
import { CarePlan, CarePlanService } from '../../services/care-plan.service';
import { TelecareService } from '../../services/telecare.service';
import { CarePlansComponent } from './care-plans.component';

const plan: CarePlan = {
  id: 'plan', patientId: 'patient', createdByDoctorId: 'doctor', title: 'Plan',
  summary: null, startsAtUtc: '2026-01-01T00:00:00Z', targetReviewAtUtc: null,
  lastReviewedAtUtc: null, status: 1
};
const page = { items: [plan], page: 1, pageSize: 10, totalCount: 1 };

describe('CarePlansComponent', () => {
  it('shows a patient their own plans and allows progress without doctor-only controls', () => {
    const list = vi.fn().mockReturnValue(of(page));
    const updateProgress = vi.fn().mockReturnValue(of({}));
    TestBed.configureTestingModule({
      imports: [CarePlansComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { session: () => ({ role: 'Patient', userId: 'patient' }) } },
        { provide: TelecareService, useValue: {} },
        { provide: CarePlanService, useValue: {
          list, summary: () => of({ plan, goals: { total: 1, completed: 0, inProgress: 0 }, reviewCount: 0 }),
          goals: () => of([{ id: 'goal', title: 'Hedef', description: null, progressPercent: 0, status: 0 }]),
          reviews: () => of([]), updateProgress
        } }
      ]
    });
    const fixture = TestBed.createComponent(CarePlansComponent);
    fixture.detectChanges();
    expect(list).toHaveBeenCalledWith('patient', 'all', 1, 10);
    fixture.componentInstance.open('plan'); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Hedef ekle');
    fixture.componentInstance.progress['goal'] = 35;
    fixture.componentInstance.saveProgress(fixture.componentInstance.goals[0]);
    expect(updateProgress).toHaveBeenCalledWith('patient', 'plan', 'goal', 35);
  });

  it('blocks repeat mutations after an uncertain error until a successful reload', () => {
    const sent = vi.fn();
    const create = vi.fn().mockReturnValue(defer(() => { sent(); return throwError(() => new Error('network')); }));
    TestBed.configureTestingModule({
      imports: [CarePlansComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { session: () => ({ role: 'Doctor', userId: 'doctor' }) } },
        { provide: TelecareService, useValue: { patients: () => of([]) } },
        { provide: CarePlanService, useValue: { list: () => of(page), create } }
      ]
    });
    const fixture = TestBed.createComponent(CarePlansComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.patientId = 'patient'; component.title = 'Plan';
    component.savePlan(); component.savePlan();
    expect(sent).toHaveBeenCalledTimes(1);
    expect(component.uncertain).toBe(true);
    component.load();
    expect(component.uncertain).toBe(false);
  });
});
