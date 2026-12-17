import { provideRouter } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { PersonalityAssessmentService } from '../../services/personality-assessment.service';
import { PersonalityAssessmentComponent } from './personality-assessment.component';

describe('PersonalityAssessmentComponent', () => {
  it('shows ten questions per page and lets the user jump to a numbered page', () => {
    const definition = {
      title: 'Kişilik Eğilimleri Öz Değerlendirmesi',
      description: 'Günlük eğilimlerini keşfet.',
      questionCount: 250,
      estimatedMinutes: 20,
      disclaimer: 'Tanı değildir.',
      responseOptions: [
        { value: 1, label: 'Hiç bana uymuyor' },
        { value: 2, label: 'Pek bana uymuyor' },
        { value: 3, label: 'Kısmen uyuyor' },
        { value: 4, label: 'Bana uyuyor' },
        { value: 5, label: 'Tam bana uyuyor' }
      ],
      questions: Array.from({ length: 250 }, (_, index) => ({
        id: index + 1,
        trait: 'Yeniliğe açıklık',
        text: `Soru ${index + 1}`
      }))
    };

    TestBed.configureTestingModule({
      imports: [PersonalityAssessmentComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { session: () => ({ role: 'Operator' }), isDemo: () => false } },
        { provide: PersonalityAssessmentService, useValue: { questions: () => of(definition), latest: () => of(null) } }
      ]
    });

    const fixture = TestBed.createComponent(PersonalityAssessmentComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('.question')).toHaveLength(10);
    const pageButtons = fixture.nativeElement.querySelectorAll('.page-button') as NodeListOf<HTMLButtonElement>;
    expect(pageButtons).toHaveLength(25);
    pageButtons[24].click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.question h3').textContent).toContain('Soru 241');
    expect(fixture.nativeElement.querySelector('.progress-copy').textContent).toContain('Sayfa 25 / 25');
  });
});
