import React, { createContext, useContext, useEffect, useState } from 'react';
import { Language, TranslationDict, translations } from './translations';

interface I18nContextValue {
  lang: Language;
  dir: 'ltr' | 'rtl';
  t: TranslationDict;
  setLang: (lang: Language) => void;
  formatMessage: (template: string, params: Record<string, string | number>) => string;
}

const STORAGE_KEY = 'medicare.lang';
const I18nContext = createContext<I18nContextValue | undefined>(undefined);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Language>(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === 'ar' ? 'ar' : 'en';
  });

  const dir: 'ltr' | 'rtl' = lang === 'ar' ? 'rtl' : 'ltr';

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
  }, [lang, dir]);

  const setLang = (next: Language) => {
    localStorage.setItem(STORAGE_KEY, next);
    setLangState(next);
  };

  const formatMessage = (template: string, params: Record<string, string | number>) => {
    return Object.entries(params).reduce(
      (acc, [key, value]) => acc.replaceAll(`{${key}}`, String(value)),
      template,
    );
  };

  return (
    <I18nContext.Provider
      value={{
        lang,
        dir,
        t: translations[lang] as TranslationDict,
        setLang,
        formatMessage,
      }}
    >
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used within I18nProvider');
  }
  return ctx;
}
