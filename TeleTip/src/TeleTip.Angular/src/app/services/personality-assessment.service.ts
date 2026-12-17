import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '../environments/environment';

export interface PersonalityQuestion {
  id: number;
  trait: string;
  text: string;
}

export interface PersonalityAssessmentDefinition {
  title: string;
  description: string;
  questionCount: number;
  estimatedMinutes: number;
  disclaimer: string;
  responseOptions: Array<{ value: number; label: string }>;
  questions: PersonalityQuestion[];
}

export interface PersonalityAssessmentResult {
  answeredQuestionCount: number;
  completedAtUtc: string;
  disclaimer: string;
  scores: Array<{
    trait: string;
    description: string;
    score: number;
    summary: string;
  }>;
}

export interface PersonalityAnswer {
  questionId: number;
  value: number;
}

@Injectable({ providedIn: 'root' })
export class PersonalityAssessmentService {
  private readonly base = `${environment.apiUrl}/personality-assessment`;

  constructor(private readonly http: HttpClient) {}

  questions() {
    return this.http.get<PersonalityAssessmentDefinition>(`${this.base}/questions`);
  }

  latest() {
    return this.http.get<PersonalityAssessmentResult | null>(`${this.base}/me/latest`);
  }

  submit(answers: PersonalityAnswer[]) {
    return this.http.post<PersonalityAssessmentResult>(`${this.base}/me/results`, { answers });
  }
}
