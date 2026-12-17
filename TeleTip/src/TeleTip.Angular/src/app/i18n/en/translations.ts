import { authEnglish } from './auth';
import { clinicalEnglish } from './clinical';
import { commonEnglish } from './common';
import { emergencyEnglish } from './emergency';
import { healthEnglish } from './health';

export const englishTranslations: Record<string, string> = {
  ...commonEnglish,
  ...authEnglish,
  ...clinicalEnglish,
  ...emergencyEnglish,
  ...healthEnglish
};
