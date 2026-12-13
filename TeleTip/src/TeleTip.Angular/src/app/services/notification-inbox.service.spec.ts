import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../environments/environment';
import { NotificationInboxService } from './notification-inbox.service';

describe('NotificationInboxService', () => {
  let api: NotificationInboxService; let http: HttpTestingController;
  const base = `${environment.apiUrl}/telecare/notifications/inbox`;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(NotificationInboxService); http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('uses the inbox filter, summary, status and bulk-read contracts', () => {
    api.unreadCount().subscribe(); http.expectOne(`${base}/unread-count`).flush({ count: 0 });
    api.summary().subscribe(); http.expectOne(`${base}/summary`).flush([]);
    api.types().subscribe(); http.expectOne(`${base}/types`).flush([]);
    api.byType(2, 3, false).subscribe();
    let req = http.expectOne(r => r.url === `${base}/type/2`);
    expect(req.request.params.get('page')).toBe('3'); expect(req.request.params.get('unreadOnly')).toBe('false'); req.flush({});
    api.range('from', 'to', 1, true).subscribe(); req = http.expectOne(r => r.url === `${base}/range`);
    expect(req.request.params.get('fromUtc')).toBe('from'); expect(req.request.params.get('toUtc')).toBe('to');
    expect(req.request.params.get('unreadOnly')).toBe('true'); req.flush({});
    api.recent().subscribe(); req = http.expectOne(r => r.url === `${base}/recent`);
    expect(req.request.params.get('take')).toBe('20'); req.flush([]);
    api.consultation('a/b').subscribe(); http.expectOne(`${base}/consultations/a%2Fb`).flush([]);
    api.dailySummary('from', 'to').subscribe(); req = http.expectOne(r => r.url === `${base}/daily-summary`);
    expect(req.request.params.get('fromUtc')).toBe('from'); expect(req.request.params.get('toUtc')).toBe('to'); req.flush([]);
    api.status('a/b').subscribe(); http.expectOne(`${base}/a%2Fb/status`).flush({});
    api.markTypeRead(2).subscribe(); req = http.expectOne(`${base}/type/2/read-all`);
    expect(req.request.method).toBe('POST'); expect(req.request.body).toEqual({}); req.flush({});
    api.markConsultationRead('a/b').subscribe(); req = http.expectOne(`${base}/consultations/a%2Fb/read-all`);
    expect(req.request.method).toBe('POST'); expect(req.request.body).toEqual({}); req.flush({});
  });
});
