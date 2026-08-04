import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { getLocales } from 'expo-localization';

import { resources } from './resources';

const deviceLanguage = getLocales()[0]?.languageCode ?? 'pt';

i18n.use(initReactI18next).init({
  resources,
  lng: deviceLanguage === 'en' ? 'en' : 'pt',
  fallbackLng: 'pt',
  interpolation: { escapeValue: false },
});

export default i18n;
