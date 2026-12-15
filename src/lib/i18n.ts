import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from '@/locales/en.json';
import hi from '@/locales/hi.json';

const LANG_KEY = 'supply_sarthi_lang';

let initialLang = 'en';
try {
  const saved = window.localStorage.getItem(LANG_KEY);
  if (saved === 'en' || saved === 'hi') {
    initialLang = saved;
  }
} catch {
  // Ignore storage errors
}

void i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    hi: { translation: hi },
  },
  lng: initialLang,
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false,
  },
});

i18n.on('languageChanged', (lng) => {
  try {
    window.localStorage.setItem(LANG_KEY, lng);
  } catch {
    // Ignore storage errors
  }
});

export default i18n;
