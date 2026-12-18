import { Injectable } from '@angular/core';
import { BehaviorSubject, Subject } from 'rxjs';

export interface VoiceProductDraft {
  name: string;
  description: string;
  price: number | null;
  stock: number | null;
}

@Injectable({ providedIn: 'root' })
export class VoiceProductFormService {
  private readonly draftSubject = new BehaviorSubject<VoiceProductDraft | null>(null);
  readonly draft$ = this.draftSubject.asObservable();
  readonly saved$ = new Subject<void>();
  readonly cancelRequested$ = new Subject<void>();
  private canStart?: () => boolean;

  registerForm(canStart: () => boolean): () => void {
    this.canStart = canStart;
    return () => {
      if (this.canStart === canStart) this.canStart = undefined;
    };
  }

  start(): boolean {
    if (this.canStart && !this.canStart()) return false;
    this.draftSubject.next({ name: '', description: '', price: null, stock: null });
    return true;
  }

  update(draft: VoiceProductDraft): void {
    this.draftSubject.next({ ...draft });
  }

  finish(saved: boolean): void {
    this.draftSubject.next(null);
    if (saved) this.saved$.next();
  }

  requestCancel(): void {
    this.cancelRequested$.next();
  }
}
