import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '../environments/environment';
import { NotificationItem, Page } from '../models/telecare.model';

export interface NotificationTypeSummary { type: number; isRead: boolean; count: number }
export interface NotificationDailyCount { dateUtc: string; isRead: boolean; count: number }
export interface NotificationReadStatus { id: string; isRead: boolean; readAtUtc: string | null }

@Injectable({ providedIn: 'root' })
export class NotificationInboxService {
  private readonly base = `${environment.apiUrl}/telecare/notifications/inbox`;
  constructor(private readonly http: HttpClient) {}
  unreadCount() { return this.http.get<{ count: number }>(`${this.base}/unread-count`); }
  summary() { return this.http.get<NotificationTypeSummary[]>(`${this.base}/summary`); }
  types() { return this.http.get<number[]>(`${this.base}/types`); }
  byType(type: number, page: number, unreadOnly?: boolean) {
    let params = new HttpParams().set('page', page);
    if (unreadOnly !== undefined) params = params.set('unreadOnly', unreadOnly);
    return this.http.get<Page<NotificationItem>>(`${this.base}/type/${type}`, { params });
  }
  range(fromUtc: string, toUtc: string, page: number, unreadOnly?: boolean) {
    let params = new HttpParams().set('fromUtc', fromUtc).set('toUtc', toUtc).set('page', page);
    if (unreadOnly !== undefined) params = params.set('unreadOnly', unreadOnly);
    return this.http.get<Page<NotificationItem>>(`${this.base}/range`, { params });
  }
  recent(take = 20) { return this.http.get<NotificationItem[]>(`${this.base}/recent`, { params: { take } }); }
  consultation(id: string) { return this.http.get<NotificationItem[]>(`${this.base}/consultations/${encodeURIComponent(id)}`); }
  dailySummary(fromUtc: string, toUtc: string) {
    return this.http.get<NotificationDailyCount[]>(`${this.base}/daily-summary`, { params: { fromUtc, toUtc } });
  }
  markTypeRead(type: number) { return this.http.post<{ updatedCount: number }>(`${this.base}/type/${type}/read-all`, {}); }
  markConsultationRead(id: string) {
    return this.http.post<{ updatedCount: number }>(`${this.base}/consultations/${encodeURIComponent(id)}/read-all`, {});
  }
  status(id: string) { return this.http.get<NotificationReadStatus>(`${this.base}/${encodeURIComponent(id)}/status`); }
}
