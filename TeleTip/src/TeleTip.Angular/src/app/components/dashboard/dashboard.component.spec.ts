import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../services/auth.service';
import { TelecareService } from '../../services/telecare.service';
import { DashboardComponent } from './dashboard.component';

describe('DashboardComponent', () => {
  it('renders dashboard totals, a column chart and task status percentages', () => {
    const api = {
      dashboard: vi.fn().mockReturnValue(of({
        asOfUtc: '2026-01-01T00:00:00Z', role: 'Doctor', patientCount: 3,
        upcomingConsultationCount: 4, upcomingConferenceCount: 2,
        openActionItemCount: 5, overdueActionItemCount: 1, activeEmergencyCount: 0,
        recentActionItems: [], recentConferences: [], activeEmergencies: []
      })),
      careTasksSummary: vi.fn().mockReturnValue(of({
        statusCounts: [
          { status: 0, count: 2 }, { status: 1, count: 1 },
          { status: 2, count: 1 }, { status: 3, count: 0 }
        ],
        overdueOpenItems: 1
      }))
    };
    TestBed.configureTestingModule({
      imports: [DashboardComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { session: () => ({ role: 'Doctor', firstName: 'Ada' }), isDemo: () => false } },
        { provide: TelecareService, useValue: api }
      ]
    });

    const fixture = TestBed.createComponent(DashboardComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    expect(api.dashboard).toHaveBeenCalledOnce();
    expect(api.careTasksSummary).toHaveBeenCalledOnce();
    expect(component.totalTasks).toBe(4);
    expect(component.taskSlices.reduce((total, item) => total + item.percent, 0)).toBeCloseTo(100);
    expect(fixture.nativeElement.querySelectorAll('.bar-item')).toHaveLength(5);
    expect(fixture.nativeElement.querySelector('.pie-chart').getAttribute('aria-label')).toContain('Açık 2');
    expect(fixture.nativeElement.textContent).toContain('Geciken görev');
  });
});
