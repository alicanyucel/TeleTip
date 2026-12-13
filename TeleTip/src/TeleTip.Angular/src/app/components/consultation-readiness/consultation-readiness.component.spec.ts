import { TestBed } from '@angular/core/testing';
import { ToastrService } from 'ngx-toastr';
import { Subject, of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { ConsultationWorkflowService, ReadinessChecklist } from '../../services/consultation-workflow.service';
import { ConsultationReadinessComponent } from './consultation-readiness.component';

describe('ConsultationReadinessComponent', () => {
  it('submits only the checked items and prevents a duplicate after an uncertain failure', () => {
    const submitReadiness = vi.fn().mockReturnValue(throwError(() => new Error('network')));
    const readinessHistory = vi.fn().mockReturnValue(of([]));
    TestBed.configureTestingModule({
      imports: [ConsultationReadinessComponent],
      providers: [
        { provide: ConsultationWorkflowService, useValue: { submitReadiness, readinessHistory } },
        { provide: ToastrService, useValue: { success: vi.fn() } }
      ]
    });
    const fixture = TestBed.createComponent(ConsultationReadinessComponent);
    fixture.componentRef.setInput('consultationId', 'id');
    fixture.componentRef.setInput('status', 0);
    fixture.detectChanges();
    fixture.componentInstance.checklist.patientIdentityConfirmed = true;
    fixture.componentInstance.save();
    expect(submitReadiness).toHaveBeenCalledWith('id', {
      patientIdentityConfirmed: true, patientLocationConfirmed: false, privacyAndAbilityToSpeakConfirmed: false,
      emergencyPlanReviewed: false, relevantRecordsReviewed: false, audioVideoConnectionChecked: false
    });
    fixture.componentInstance.save();
    expect(submitReadiness).toHaveBeenCalledTimes(1);
    fixture.componentInstance.load();
    expect(fixture.componentInstance.saveFailed).toBe(false);
    fixture.componentRef.setInput('status', 2);
    fixture.detectChanges();
    fixture.componentInstance.save();
    expect(submitReadiness).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
  });

  it('does not display history returned for a previously selected consultation', () => {
    const history = new Subject<ReadinessChecklist[]>();
    TestBed.configureTestingModule({
      imports: [ConsultationReadinessComponent],
      providers: [
        { provide: ConsultationWorkflowService, useValue: { readinessHistory: () => history } },
        { provide: ToastrService, useValue: { success: vi.fn() } }
      ]
    });
    const fixture = TestBed.createComponent(ConsultationReadinessComponent);
    fixture.componentRef.setInput('consultationId', 'first');
    fixture.detectChanges();
    fixture.componentInstance.load();
    fixture.componentRef.setInput('consultationId', 'second');
    fixture.detectChanges();
    history.next([{ id: 'old', checklistVersion: 1, reviewedAtUtc: '', isComplete: false,
      patientIdentityConfirmed: false, patientLocationConfirmed: false, privacyAndAbilityToSpeakConfirmed: false,
      emergencyPlanReviewed: false, relevantRecordsReviewed: false, audioVideoConnectionChecked: false }]);
    history.complete();
    expect(fixture.componentInstance.history).toEqual([]);
    expect(fixture.componentInstance.loaded).toBe(false);
  });
});
