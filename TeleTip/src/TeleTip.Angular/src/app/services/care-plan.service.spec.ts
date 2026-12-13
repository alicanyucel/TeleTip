import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../environments/environment';
import { CareGoalRequest, CarePlanRequest, CarePlanService, CareReviewRequest } from './care-plan.service';

describe('CarePlanService', () => {
  let api: CarePlanService;
  let http: HttpTestingController;
  const base = `${environment.apiUrl}/telecare/patients/p%2F1/care-plans`;
  const plan = `${base}/plan%2F1`;
  const goal = `${plan}/goals/goal%2F1`;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(CarePlanService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('uses the paginated, filtered and detail routes with encoded identifiers', () => {
    for (const filter of ['all', 'active', 'history'] as const) {
      api.list('p/1', filter, 2, 10).subscribe();
      const request = http.expectOne(req => req.url === `${base}${filter === 'all' ? '' : `/${filter}`}`);
      expect(request.request.params.get('page')).toBe('2');
      expect(request.request.params.get('pageSize')).toBe('10');
      request.flush({ items: [], page: 2, pageSize: 10, totalCount: 0 });
    }
    api.overdueGoals('p/1').subscribe(); http.expectOne(`${base}/overdue-goals`).flush([]);
    api.get('p/1', 'plan/1').subscribe(); http.expectOne(plan).flush({});
    api.summary('p/1', 'plan/1').subscribe(); http.expectOne(`${plan}/summary`).flush({});
    api.goals('p/1', 'plan/1').subscribe(); http.expectOne(`${plan}/goals`).flush([]);
    api.getGoal('p/1', 'plan/1', 'goal/1').subscribe(); http.expectOne(goal).flush({});
    api.reviews('p/1', 'plan/1').subscribe(); http.expectOne(`${plan}/reviews`).flush([]);
    api.getReview('p/1', 'plan/1', 'review/1').subscribe(); http.expectOne(`${plan}/reviews/review%2F1`).flush({});
  });

  it('sends plan, goal, progress, status and review requests to their correct endpoints', () => {
    const planRequest: CarePlanRequest = { title: 'Plan', summary: null, startsAtUtc: '2030-01-01T00:00:00Z', targetReviewAtUtc: null };
    const goalRequest: CareGoalRequest = { title: 'Hedef', description: null, dueAtUtc: null };
    const review: CareReviewRequest = { reviewedAtUtc: '2026-01-01T00:00:00Z', nextReviewAtUtc: null, notes: 'Not' };
    const check = (url: string, method: string, body?: unknown) => {
      const req = http.expectOne(url); expect(req.request.method).toBe(method);
      if (body !== undefined) expect(req.request.body).toEqual(body);
      req.flush(method === 'DELETE' ? null : {});
    };
    api.create('p/1', planRequest).subscribe(); check(base, 'POST', planRequest);
    api.update('p/1', 'plan/1', planRequest).subscribe(); check(plan, 'PUT', planRequest);
    api.cancel('p/1', 'plan/1').subscribe(); check(plan, 'DELETE');
    api.addGoal('p/1', 'plan/1', goalRequest).subscribe(); check(`${plan}/goals`, 'POST', goalRequest);
    api.updateGoal('p/1', 'plan/1', 'goal/1', goalRequest).subscribe(); check(goal, 'PUT', goalRequest);
    api.deleteGoal('p/1', 'plan/1', 'goal/1').subscribe(); check(goal, 'DELETE');
    api.updateProgress('p/1', 'plan/1', 'goal/1', 42).subscribe(); check(`${goal}/progress`, 'PUT', { progressPercent: 42 });
    for (const action of ['activate', 'pause', 'complete'] as const) {
      api.changeStatus('p/1', 'plan/1', action).subscribe(); check(`${plan}/${action}`, 'POST', {});
    }
    api.addReview('p/1', 'plan/1', review).subscribe(); check(`${plan}/reviews`, 'POST', review);
  });
});
