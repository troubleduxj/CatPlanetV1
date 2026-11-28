import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { en, type TranslationKey } from './en';
import { zh } from './zh';
import type { Lang } from '../types';

type TFunc = (key: TranslationKey, vars?: Record<string, string | number>) => string;

interface I18nContextValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: TFunc;
}

const dictionaries = { en, zh } as const;

const I18nContext = createContext<I18nContextValue | null>(null);

function resolve(lang: Lang, key: TranslationKey, vars?: Record<string, string | number>): string {
  let text: string = dictionaries[lang][key] ?? en[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
    }
  }
  return text;
}

export function I18nProvider({
  children,
  initialLang,
  onLangChange,
}: {
  children: ReactNode;
  initialLang: Lang;
  onLangChange?: (l: Lang) => void;
}) {
  const [lang, setLangState] = useState<Lang>(initialLang);

  const setLang = useCallback(
    (l: Lang) => {
      setLangState(l);
      onLangChange?.(l);
    },
    [onLangChange],
  );

  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  }, [lang]);

  const t = useCallback<TFunc>((key, vars) => resolve(lang, key, vars), [lang]);

  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used within I18nProvider');
  return ctx;
}
