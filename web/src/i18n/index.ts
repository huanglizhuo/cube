import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import zhCommon from './locales/zh-CN/common.json';
import zhPuzzle from './locales/zh-CN/puzzle.json';
import zhTutorial from './locales/zh-CN/tutorial.json';
import zhFormulas from './locales/zh-CN/formulas.json';

import enCommon from './locales/en-US/common.json';
import enPuzzle from './locales/en-US/puzzle.json';
import enTutorial from './locales/en-US/tutorial.json';
import enFormulas from './locales/en-US/formulas.json';

export type AppLanguage = 'zh-CN' | 'en-US';

export const DEFAULT_LANGUAGE: AppLanguage = 'zh-CN';

export const DOCUMENT_TITLES: Record<AppLanguage, string> = {
  'zh-CN': 'HyperCube4D · 4D 魔方',
  'en-US': "HyperCube4D · 4D Rubik's Cube",
};

export function syncDocumentLanguage(lang: AppLanguage): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = lang;
  document.title = DOCUMENT_TITLES[lang];
}

export const resources = {
  'zh-CN': {
    common: zhCommon,
    puzzle: zhPuzzle,
    tutorial: zhTutorial,
    formulas: zhFormulas,
  },
  'en-US': {
    common: enCommon,
    puzzle: enPuzzle,
    tutorial: enTutorial,
    formulas: enFormulas,
  },
} as const;

export const I18N_NAMESPACES = ['common', 'puzzle', 'tutorial', 'formulas'] as const;

export function detectBrowserLanguage(rawLang?: string): AppLanguage {
  const lang =
    rawLang ?? (typeof navigator !== 'undefined' ? navigator.language || navigator.languages?.[0] : '');
  if (lang && lang.toLowerCase().startsWith('en')) {
    return 'en-US';
  }
  return DEFAULT_LANGUAGE;
}

export function resolveInitialLanguage(savedLang?: string | null, _browserLang?: string): AppLanguage {
  if (savedLang === 'zh-CN' || savedLang === 'en-US') {
    return savedLang;
  }
  return DEFAULT_LANGUAGE;
}

const initialLanguage = resolveInitialLanguage();

if (!i18n.isInitialized) {
  void i18n.use(initReactI18next).init({
    resources,
    lng: initialLanguage,
    fallbackLng: DEFAULT_LANGUAGE,
    defaultNS: 'common',
    ns: [...I18N_NAMESPACES],
    interpolation: {
      escapeValue: false,
    },
    react: {
      useSuspense: false,
    },
  });

  i18n.on('languageChanged', (lng) => {
    const normalized: AppLanguage = lng === 'en-US' ? 'en-US' : 'zh-CN';
    syncDocumentLanguage(normalized);
  });

  syncDocumentLanguage(initialLanguage);
}

export default i18n;
