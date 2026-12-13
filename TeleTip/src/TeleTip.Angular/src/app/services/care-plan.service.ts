import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '../environments/environment';
import { Page } from '../models/telecare.model';

export interface CarePlan {
  id: string;
  patientId: string;
  createdByDoctorId: string;
  title: string;
  summary: string | null;
  startsAtUtc: string;
  targetReviewAtUtc: string | null;
  lastReviewedAtUtc: string | null;
  status: number;
}

export interface CareGoal {
  id: string;
  carePlanId: string;
  title: string;
  description: string | null;
  dueAtUtc: string | null;
  progressPercent: number;
  status: number;
}

export interface CareReview {
  id: string;
  carePlanId: string;
  reviewedByDoctorId: string;
  reviewedAtUtc: string;
  nextReviewAtUtc: string | null;
  notes: string;
}

export interface CarePlanRequest {
  title: string;
  summary: string | null;
  startsAtUtc: string;
  targetReviewAtUtc: string | null;
}

export interface CareGoalRequest {
  title: string;
  description: string | null;
  dueAtUtc: string | null;
}

export interface CareReviewRequest {
  reviewedAtUtc: string;
  nextReviewAtUtc: string | null;
  notes: string;
}

export interface CarePlanSummary {
  plan: CarePlan;
  goals: { total: number; completed: number; inProgress: number };
  reviewCount: number;
}

@Injectable({ providedIn: 'root' })
export class CarePlanService {
  constructor(private readonly http: HttpClient) {}

  private base(patientId: string): string {
    return `${environment.apiUrl}/telecare/patients/${encodeURIComponent(patientId)}/care-plans`;
  }
  private plan(patientId: string, planId: string): string {
    return `${this.base(patientId)}/${encodeURIComponent(planId)}`;
  }
  private goal(patientId: string, planId: string, goalId: string): string {
    return `${this.plan(patientId, planId)}/goals/${encodeURIComponent(goalId)}`;
  }
  list(patientId: string, filter: 'all' | 'active' | 'history', page: number, pageSize = 10) {
    const suffix = filter === 'all' ? '' : `/${filter}`;
    return this.http.get<Page<CarePlan>>(`${this.base(patientId)}${suffix}`, { params: { page, pageSize } });
  }
  overdueGoals(patientId: string) { return this.http.get<CareGoal[]>(`${this.base(patientId)}/overdue-goals`); }
  create(patientId: string, request: CarePlanRequest) { return this.http.post<CarePlan>(this.base(patientId), request); }
  get(patientId: string, planId: string) { return this.http.get<CarePlan>(this.plan(patientId, planId)); }
  update(patientId: string, planId: string, request: CarePlanRequest) { return this.http.put<CarePlan>(this.plan(patientId, planId), request); }
  cancel(patientId: string, planId: string) { return this.http.delete<void>(this.plan(patientId, planId)); }
  summary(patientId: string, planId: string) { return this.http.get<CarePlanSummary>(`${this.plan(patientId, planId)}/summary`); }
  goals(patientId: string, planId: string) { return this.http.get<CareGoal[]>(`${this.plan(patientId, planId)}/goals`); }
  addGoal(patientId: string, planId: string, request: CareGoalRequest) {
    return this.http.post<CareGoal>(`${this.plan(patientId, planId)}/goals`, request);
  }
  getGoal(patientId: string, planId: string, goalId: string) { return this.http.get<CareGoal>(this.goal(patientId, planId, goalId)); }
  updateGoal(patientId: string, planId: string, goalId: string, request: CareGoalRequest) {
    return this.http.put<CareGoal>(this.goal(patientId, planId, goalId), request);
  }
  deleteGoal(patientId: string, planId: string, goalId: string) {
    return this.http.delete<void>(this.goal(patientId, planId, goalId));
  }
  updateProgress(patientId: string, planId: string, goalId: string, progressPercent: number) {
    return this.http.put<CareGoal>(`${this.goal(patientId, planId, goalId)}/progress`, { progressPercent });
  }
  changeStatus(patientId: string, planId: string, action: 'activate' | 'pause' | 'complete') {
    return this.http.post<CarePlan>(`${this.plan(patientId, planId)}/${action}`, {});
  }
  reviews(patientId: string, planId: string) { return this.http.get<CareReview[]>(`${this.plan(patientId, planId)}/reviews`); }
  addReview(patientId: string, planId: string, request: CareReviewRequest) {
    return this.http.post<CareReview>(`${this.plan(patientId, planId)}/reviews`, request);
  }
  getReview(patientId: string, planId: string, reviewId: string) {
    return this.http.get<CareReview>(`${this.plan(patientId, planId)}/reviews/${encodeURIComponent(reviewId)}`);
  }
}
