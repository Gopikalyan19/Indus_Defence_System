import type { Language } from '../types/chat';
import { en, type Strings } from './en';
import { hi } from './hi';

const STRINGS: Record<Language, Strings> = { en, hi };

export function getStrings(language: Language): Strings {
  return STRINGS[language];
}

export type { Strings };
