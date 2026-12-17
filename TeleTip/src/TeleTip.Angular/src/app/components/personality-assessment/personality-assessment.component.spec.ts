import { provideRouter } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { PersonalityAssessmentService } from '../../services/personality-assessment.service';
import { LanguageService } from '../../services/language.service';
import { personalityEnglish } from '../../i18n/en/personality';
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
        { provide: PersonalityAssessmentService, useValue: { questions: () => of(definition), latest: () => of(null) } },
        { provide: LanguageService, useValue: { language: () => 'tr', translate: (value: string) => value } }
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

  it('translates API questions and answer options when English is selected', () => {
    const definition = {
      title: 'Kişilik Eğilimleri Öz Değerlendirmesi',
      description: 'Günlük hayattaki eğilimlerini düşünerek her cümleye ne ölçüde katıldığını seç.',
      questionCount: 250,
      estimatedMinutes: 20,
      disclaimer: 'Kendini ve günlük eğilimlerini daha iyi tanıman için hazırlanmış özgün bir öz değerlendirme. Sonuçların, yanıtlarına dayalı kişisel bir özettir.',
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
        { provide: AuthService, useValue: { session: () => ({ role: 'Patient' }), isDemo: () => false } },
        { provide: PersonalityAssessmentService, useValue: { questions: () => of(definition), latest: () => of(null) } },
        {
          provide: LanguageService,
          useValue: {
            language: () => 'en',
            translate: (value: string) => personalityEnglish[value] ?? value
          }
        }
      ]
    });

    const fixture = TestBed.createComponent(PersonalityAssessmentComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.question h3').textContent).toContain('When I come across a new topic');
    expect(fixture.nativeElement.querySelector('.choice').textContent).toContain('Not like me at all');
    expect(fixture.nativeElement.querySelector('h1').textContent).toContain('Personality Tendencies');
    expect(Object.keys(personalityEnglish).filter(key => key.startsWith('personality.question.'))).toHaveLength(250);
  });
});
