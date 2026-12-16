import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../services/auth.service';
import { ConsultationRealtimeService } from '../../services/consultation-realtime.service';
import { ConsultationWorkflowService } from '../../services/consultation-workflow.service';
import { TelecareMutationsService } from '../../services/telecare-mutations.service';
import { TelecareService } from '../../services/telecare.service';
import { ConsultationDetailComponent } from './consultation-detail.component';

describe('ConsultationDetailComponent readiness', () => {
  for (const [role, userId, visible] of [
    ['Doctor', 'doctor', true],
    ['Doctor', 'other-doctor', false],
    ['Patient', 'patient', false]
  ] as const) {
    it(`shows the readiness form only to the assigned doctor: ${role} ${userId}`, () => {
      TestBed.configureTestingModule({
        imports: [ConsultationDetailComponent],
        providers: [
          provideRouter([]),
          { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: 'consultation' }) } } },
          { provide: AuthService, useValue: { session: () => ({ role, userId }) } },
          { provide: TelecareService, useValue: {
            consultation: () => of({ id: 'consultation', doctorId: 'doctor', patientId: 'patient', status: 0, scheduledAt: '2030-01-01T10:00:00Z' }),
            agenda: () => of([]), chatMessages: () => of({ items: [], page: 1, totalCount: 0, pageSize: 50 })
          } },
          { provide: ConsultationWorkflowService, useValue: {} },
          { provide: TelecareMutationsService, useValue: {} },
          { provide: ToastrService, useValue: { error: vi.fn(), success: vi.fn() } }
        ]
      }).overrideComponent(ConsultationDetailComponent, {
        set: { providers: [{ provide: ConsultationRealtimeService, useValue: {
          connect: () => Promise.resolve(), disconnect: () => Promise.resolve()
        } }] }
      });
      const fixture = TestBed.createComponent(ConsultationDetailComponent);
      fixture.detectChanges();
      expect(!!fixture.nativeElement.querySelector('app-consultation-readiness')).toBe(visible);
      fixture.destroy();
    });
  }

  it('loads the selected server page and displays message pagination', () => {
    const chatMessages = vi.fn((_id: string, page: number) => of({
      items: [{ id: `message-${page}`, senderId: 'patient', message: `Mesaj ${page}`, sentAt: '2030-01-01T10:00:00Z' }],
      page,
      pageSize: 1,
      totalCount: 2
    }));
    TestBed.configureTestingModule({
      imports: [ConsultationDetailComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: 'consultation' }) } } },
        { provide: AuthService, useValue: { session: () => ({ role: 'Patient', userId: 'patient' }) } },
        { provide: TelecareService, useValue: {
          consultation: () => of({ id: 'consultation', doctorId: 'doctor', patientId: 'patient', status: 0, scheduledAt: '2030-01-01T10:00:00Z' }),
          agenda: () => of([]), chatMessages
        } },
        { provide: ConsultationWorkflowService, useValue: {} },
        { provide: TelecareMutationsService, useValue: {} },
        { provide: ToastrService, useValue: { error: vi.fn(), success: vi.fn() } }
      ]
    }).overrideComponent(ConsultationDetailComponent, {
      set: { providers: [{ provide: ConsultationRealtimeService, useValue: {
        connect: () => Promise.resolve(), disconnect: () => Promise.resolve()
      } }] }
    });

    const fixture = TestBed.createComponent(ConsultationDetailComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Sayfa 1 / 2');

    const nextButton = fixture.nativeElement.querySelector('.pagination button:last-child') as HTMLButtonElement;
    nextButton.click();
    fixture.detectChanges();

    expect(chatMessages).toHaveBeenLastCalledWith('consultation', 2);
    expect(fixture.nativeElement.textContent).toContain('Sayfa 2 / 2');
    expect(nextButton.disabled).toBe(true);
    fixture.destroy();
  });
});
