import { authEnglish } from './auth';
import { clinicalEnglish } from './clinical';
import { commonEnglish } from './common';
import { emergencyEnglish } from './emergency';
import { healthEnglish } from './health';
import { personalityEnglish } from './personality';

export const englishTranslations: Record<string, string> = {
  ...commonEnglish,
  ...authEnglish,
  ...clinicalEnglish,
  ...emergencyEnglish,
  ...healthEnglish,
  ...personalityEnglish
};
