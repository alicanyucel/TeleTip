import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { ConsultationWorkflowService } from '../../services/consultation-workflow.service';
import { ConsultationAgendaComponent } from './consultation-agenda.component';

describe('ConsultationAgendaComponent', () => {
  it('loads the requested history page and clears old results on failure', () => {
    const history = vi.fn()
      .mockReturnValueOnce(of({ page: 2, pageSize: 25, totalCount: 26,
        items: [{ id: 'id', patientId: 'patient', doctorId: 'doctor', scheduledAt: '2030-01-01T10:00:00Z', status: 2 }] }))
      .mockReturnValueOnce(throwError(() => new Error('network')));
    TestBed.configureTestingModule({
      imports: [ConsultationAgendaComponent],
      providers: [provideRouter([]), { provide: ConsultationWorkflowService, useValue: { history } }]
    });
    const fixture = TestBed.createComponent(ConsultationAgendaComponent);
    fixture.componentInstance.load('history', 2);
    fixture.detectChanges();
    expect(history).toHaveBeenCalledWith(2);
    expect(fixture.componentInstance.items.length).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('Sayfa 2');
    fixture.componentInstance.load('history', 1);
    fixture.detectChanges();
    expect(fixture.componentInstance.items).toEqual([]);
    expect(fixture.nativeElement.textContent).toContain('Ajanda yüklenemedi');
  });
});
