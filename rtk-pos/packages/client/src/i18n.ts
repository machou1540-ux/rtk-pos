type Lang = 'fr' | 'ar';

const translations: Record<Lang, Record<string, string>> = {
  fr: {
    app_name: 'RTK — Point de vente',
    menu: 'Menu',
    available: 'Disponible',
    unavailable: 'Indisponible',
    price: 'Prix',
    modifiers: 'Options',
    choose: 'Choisissez une option',
    required: 'Requis',
    optional: 'Facultatif',
    table: 'Table',
    min: '{n} min.',
    max: '{n} max.',
    scan: 'Scannez le QR',
    loading: 'Chargement du menu…',
    error: 'Impossible de charger le menu.',
    not_found: 'Table introuvable.',
    back: 'Retour',
    language: 'Langue',
    french: 'Français',
    arabic: 'العربية',
  },
  ar: {
    app_name: 'RTK — نقطة البيع',
    menu: 'القائمة',
    available: 'متاح',
    unavailable: 'غير متاح',
    price: 'السعر',
    modifiers: 'الخيارات',
    choose: 'اختر خيارًا',
    required: 'مطلوب',
    optional: 'اختياري',
    table: 'الطاولة',
    min: '{n} حد أدنى',
    max: '{n} حد أقصى',
    scan: 'امسح رمز الاستجابة السريعة',
    loading: 'جاري تحميل القائمة…',
    error: 'تعذر تحميل القائمة.',
    not_found: 'الطاولة غير موجودة.',
    back: 'رجوع',
    language: 'اللغة',
    french: 'Français',
    arabic: 'العربية',
  },
};

let currentLang: Lang = 'fr';

export function getLang(): Lang {
  return currentLang;
}

export function setLang(lang: Lang) {
  currentLang = lang;
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
}

export function t(key: string): string {
  const lang = getLang();
  return translations[lang][key] ?? translations['fr'][key] ?? key;
}

export function formatPrice(priceDzdCents: number): string {
  return `${(priceDzdCents / 100).toFixed(2).replace('.', ',')} DZD`;
}
