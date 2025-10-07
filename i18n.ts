
// src/lib/i18n.ts
'use client';

import { useState, useEffect } from 'react';

export type Locale = 'en' | 'id';
export type Translations = Record<string, string>;
export type AllTranslations = Record<Locale, Translations>;

const translations: AllTranslations = {
  en: {
    // MainHeader
    'header.model': 'Model',
    'header.advertise': 'Advertise',
    'header.about': 'About',
    'header.account': 'Account',
    'header.dashboard': 'Dashboard',
    'header.loginRegister': 'Login / Register',
    'header.logout': 'Logout',
    // ModelPage
    'modelPage.title': 'Your AI Model(s)',
    'modelPage.guestInfo.title': 'You are exploring as a guest!',
    'modelPage.guestInfo.description': 'Models you create will only be saved in this browser session. {loginLink} to save your creations permanently.',
    'modelPage.guestInfo.loginLink': 'Login or Register',
    'modelPage.createModel': 'Create Your AI Model',
    'modelPage.editModel': 'Edit AI Model',
    'modelPage.brainstormTitle': 'Brainstorm with a Group!',
    'modelPage.brainstormDescription': 'If you create more than 1 AI model, you can create a group chat with your AI models. Great for brainstorming!',
    'modelPage.yourGroups': 'Your Groups',
    'modelPage.createGroup': 'Create Group',
    'modelPage.editGroup': 'Edit Group',
    'modelPage.noModels': "You haven't created any AI companions yet. Get started below!",
    'modelPage.modelLimitReached.title': 'Model Limit Reached',
    'modelPage.modelLimitReached.description': 'You have reached the maximum of {maxModels} AI models.',
    'modelPage.modelLimitReached.loginPrompt': ' Login or register to create more.',
    // Splash Page
    'splash.welcome': 'Welcome to Litzee AI',
    'splash.tagline': 'Your personalized super intelligent assistant.',
  },
  id: {
    // MainHeader
    'header.model': 'Model',
    'header.advertise': 'Beriklan',
    'header.about': 'Tentang',
    'header.account': 'Akun',
    'header.dashboard': 'Dasbor',
    'header.loginRegister': 'Masuk / Daftar',
    'header.logout': 'Keluar',
    // ModelPage
    'modelPage.title': 'Model AI Anda',
    'modelPage.guestInfo.title': 'Anda menjelajah sebagai tamu!',
    'modelPage.guestInfo.description': 'Model yang Anda buat hanya akan disimpan di sesi browser ini. {loginLink} untuk menyimpan kreasi Anda secara permanen.',
    'modelPage.guestInfo.loginLink': 'Masuk atau Daftar',
    'modelPage.createModel': 'Buat Model AI Anda',
    'modelPage.editModel': 'Edit Model AI',
    'modelPage.brainstormTitle': 'Brainstorm dengan Grup!',
    'modelPage.brainstormDescription': 'Jika Anda membuat lebih dari 1 model AI, Anda dapat membuat obrolan grup dengan model AI Anda. Bagus untuk bertukar pikiran!',
    'modelPage.yourGroups': 'Grup Anda',
    'modelPage.createGroup': 'Buat Grup',
    'modelPage.editGroup': 'Edit Grup',
    'modelPage.noModels': "Anda belum membuat pendamping AI. Mulai di bawah ini!",
    'modelPage.modelLimitReached.title': 'Batas Model Tercapai',
    'modelPage.modelLimitReached.description': 'Anda telah mencapai batas maksimum {maxModels} model AI.',
    'modelPage.modelLimitReached.loginPrompt': ' Masuk atau daftar untuk membuat lebih banyak.',
    // Splash Page
    'splash.welcome': 'Selamat Datang di Litzee AI',
    'splash.tagline': 'Asisten kecerdasan super personalisasi Anda.',
  },
};

export function getInitialLocale(): Locale {
  if (typeof window !== 'undefined') {
    const browserLang = navigator.language.split('-')[0] as Locale;
    return translations[browserLang] ? browserLang : 'en';
  }
  return 'en'; // Default for SSR or if window is not defined
}

export function useTranslations() {
  const [locale, setLocale] = useState<Locale>('en'); // Default to 'en' initially
  const [currentTranslations, setCurrentTranslations] = useState<Translations>(translations.en);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    const initialLocale = getInitialLocale();
    setLocale(initialLocale);
    setCurrentTranslations(translations[initialLocale] || translations.en);
    setIsLoaded(true);
  }, []);

  const t = (key: string, params?: Record<string, string | number>): string => {
    let translation = currentTranslations[key] || translations.en[key] || key;
    if (params) {
      Object.keys(params).forEach(paramKey => {
        translation = translation.replace(`{${paramKey}}`, String(params[paramKey]));
      });
    }
    return translation;
  };
  
  // Function to dynamically set locale, e.g., from a language switcher
  const setAppLocale = (newLocale: Locale) => {
    if (translations[newLocale]) {
      setLocale(newLocale);
      setCurrentTranslations(translations[newLocale]);
      if (typeof window !== 'undefined') {
        localStorage.setItem('appLocale', newLocale); // Optionally store preference
      }
    }
  };

  return { t, locale, setAppLocale, isLoaded };
}
