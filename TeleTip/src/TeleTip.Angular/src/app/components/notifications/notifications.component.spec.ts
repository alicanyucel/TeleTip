import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../services/auth.service';
import { NotificationInboxService } from '../../services/notification-inbox.service';
import { TelecareMutationsService } from '../../services/telecare-mutations.service';
import { TelecareService } from '../../services/telecare.service';
import { NotificationsComponent } from './notifications.component';

describe('NotificationsComponent advanced inbox', () => {
  it('loads the overview and rejects ranges over 180 days', () => {
    const range = vi.fn();
    TestBed.configureTestingModule({
      imports: [NotificationsComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { session: () => ({ role: 'Doctor' }) } },
        { provide: ToastrService, useValue: { success: vi.fn(), error: vi.fn() } },
        { provide: TelecareMutationsService, useValue: {} },
        { provide: TelecareService, useValue: { notifications: () => of({ items: [], totalCount: 0, pageSize: 50 }) } },
        { provide: NotificationInboxService, useValue: {
          unreadCount: () => of({ count: 2 }), summary: () => of([{ type: 0, count: 2, isRead: false }]), types: () => of([0]), range
        } }
      ]
    });
    const fixture = TestBed.createComponent(NotificationsComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.loadOverview();
    expect(component.unreadCount).toBe(2); expect(component.types).toEqual([0]);
    component.from = '2026-01-01T00:00'; component.to = '2026-08-01T00:00'; component.loadRange(1);
    expect(range).not.toHaveBeenCalled(); expect(component.advancedError).toContain('180');
  });

  it('prevents repeating a bulk operation after an uncertain error until reload', () => {
    const markTypeRead = vi.fn().mockReturnValue(throwError(() => new Error('network')));
    TestBed.configureTestingModule({
      imports: [NotificationsComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { session: () => ({ role: 'Doctor' }) } },
        { provide: ToastrService, useValue: { success: vi.fn(), error: vi.fn() } },
        { provide: TelecareMutationsService, useValue: {} },
        { provide: TelecareService, useValue: { notifications: () => of({ items: [], totalCount: 0, pageSize: 50 }) } },
        { provide: NotificationInboxService, useValue: { markTypeRead } }
      ]
    });
    const fixture = TestBed.createComponent(NotificationsComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.advancedType = 0; component.markTypeRead(); component.markTypeRead();
    expect(markTypeRead).toHaveBeenCalledOnce(); expect(component.advancedUncertain).toBe(true);
    component.load(); expect(component.advancedUncertain).toBe(false);
  });
});
