import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { AuthService } from '../../services/auth.service';
import { DocumentSignatureVerification, TelecareMutationsService } from '../../services/telecare-mutations.service';
import { DocumentSignatureComponent } from './document-signature.component';

describe('DocumentSignatureComponent', () => {
  it('does not show a stale verification after the record list changes', () => {
    const response = new Subject<DocumentSignatureVerification>();
    TestBed.configureTestingModule({
      imports: [DocumentSignatureComponent],
      providers: [
        { provide: AuthService, useValue: { session: () => ({ role: 'Patient' }) } },
        { provide: TelecareMutationsService, useValue: { verifySignature: () => response } }
      ]
    });
    const fixture = TestBed.createComponent(DocumentSignatureComponent);
    fixture.componentRef.setInput('resource', 'reports');
    fixture.componentRef.setInput('recordId', 'record');
    fixture.componentRef.setInput('revision', 1);
    fixture.detectChanges();
    fixture.componentInstance.verify();
    fixture.componentRef.setInput('revision', 2);
    fixture.detectChanges();
    response.next({ isValid: true, message: 'valid', signedByDoctorId: null, signedAtUtc: null });
    expect(fixture.componentInstance.verification).toBeNull();
  });
});
