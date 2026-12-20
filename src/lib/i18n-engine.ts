'use client';

import { EXTRA_I18N_ROWS } from './i18n-rows';
import { AI_I18N_ROWS } from './i18n-rows-ai';

export type LangCode = 'en' | 'hi' | 'bn';

export const LANG_KEY = 'zwb-lang';
export const LANGS: Record<LangCode, string> = {
  en: 'English',
  hi: 'हिन्दी',
  bn: 'বাংলা'
};

const CORE_ROWS: ReadonlyArray<[string, string, string]> = [
  ['Welcome back', 'वापसी पर स्वागत है', 'আবার স্বাগতম'],
  ['Log in to list, find and track surplus food.', 'अतिरिक्त भोजन सूचीबद्ध करने, खोजने और ट्रैक करने के लिए लॉग इन करें।', 'বাড়তি খাবার তালিকাভুক্ত করতে, খুঁজতে ও ট্র্যাক করতে লগ ইন করুন।'],
  ['Email or mobile number', 'ईमेल या मोबाइल नंबर', 'ইমেইল বা মোবাইল নম্বর'],
  ['Password', 'पासवर्ड', 'পাসওয়ার্ড'],
  ['Forgot password?', 'पासवर्ड भूल गए?', 'পাসওয়ার্ড ভুলে গেছেন?'],
  ['Log in', 'लॉग इन', 'লগ ইন'],
  ['New here?', 'नए हैं?', 'নতুন এসেছেন?'],
  ['Create an account', 'खाता बनाएँ', 'অ্যাকাউন্ট খুলুন'],
  ['Create your account', 'अपना खाता बनाएँ', 'আপনার অ্যাকাউন্ট খুলুন'],
  ['Join as a supplier, NGO or buyer. It takes a minute.', 'आपूर्तिकर्ता, एनजीओ या खरीदार के रूप में जुड़ें। बस एक मिनट लगता है।', 'সরবরাহকারী, এনजीও বা ক্রেতা হিসেবে যোগ দিন। মাত্র এক মিনিট লাগে।'],
  ['I am joining as', 'मैं इस रूप में जुड़ रहा/रही हूँ', 'আমি যোগ দিচ্ছি'],
  ['Food supplier', 'खाद्य आपूर्तिकर्ता', 'খাদ্য সরবরাহকারী'],
  ['Restaurant, cafe, food vendor or event organiser', 'रेस्तरां, कैफ़े, खाद्य विक्रेता या कार्यक्रम आयोजक', 'রেস্তোরাঁ, ক্যাফে, খাবার বিক্রেতা বা অনুষ্ঠান আয়োজক'],
  ['NGO or volunteer', 'एनजीओ या स्वयंसेवक', 'এনজিও বা স্বেচ্ছাসেবক'],
  ['Collect and distribute free food', 'मुफ़्त भोजन एकत्र करें और बाँटें', 'বিনামূল্যের খাবার সংগ্রহ ও বিতরণ করুন'],
  ['Buyer', 'खरीदार', 'ক্রেতা'],
  ['Reserve discounted meals nearby', 'पास के छूट वाले भोजन आरक्षित करें', 'কাছাকাছি ছাড়ের খাবার সংরক্ষণ করুন'],
  ['Full name', 'पूरा नाम', 'পুরো নাম'],
  ['Business, stall or event name', 'व्यवसाय, स्टॉल या कार्यक्रम का नाम', 'ব্যবসা, স্টল বা অনুষ্ঠানের নাম'],
  ['Organisation name', 'संगठन का नाम', 'সংগঠনের নাম'],
  ['Sign up with', 'इससे साइन अप करें', 'যা দিয়ে সাইন আপ করবেন'],
  ['Email', 'ईमेल', 'ইমেইল'],
  ['Mobile number', 'मोबाइल नंबर', 'মোবাইল নম্বর'],
  ['Email address', 'ईमेल पता', 'ইমেইল ঠিকানা'],
  ['Mobile number (optional)', 'मोबाइल नंबर (वैकल्पिक)', 'মোবাইল নম্বর (ঐচ্ছিক)'],
  ['Confirm password', 'पासवर्ड की पुष्टि करें', 'পাসওয়ার্ড নিশ্চিত করুন'],
  ['Create account', 'खाता बनाएँ', 'অ্যাকাউন্ট খুলুন'],
  ['Already registered?', 'पहले से पंजीकृत हैं?', 'আগেই নিবন্ধিত?'],
  ['Terms of Use', 'उपयोग की शर्तें', 'ব্যবহারের শর্তাবলি'],
  ['Privacy Policy', 'गोपनीयता नीति', 'গোপনীয়তা নীতি'],
  ['Cookie Policy', 'कुकी नीति', 'কুকি নীতি'],
  ['Contact', 'संपर्क', 'যোগাযোগ'],
  ['Impact', 'प्रभाव', 'প্রভাব'],
  ['List food', 'भोजन सूचीबद्ध करें', 'খাবার তালিকাভুক্ত করুন'],
  ['My listings', 'मेरी सूचियाँ', 'আমার তালিকা'],
  ['Orders', 'ऑर्डर', 'অর্ডার'],
  ['Alerts', 'अलर्ट', 'অ্যালার্ট'],
  ['Food near you', 'आपके पास भोजन', 'আপনার কাছের খাবার'],
  ['My orders', 'मेरे ऑर्डर', 'আমার অর্ডার'],
  ['Available food', 'उपलब्ध भोजन', 'উপলব্ধ খাবার'],
  ['My pickups', 'मेरे पिकअप', 'আমার পিকআপ'],
  ['Nearby NGOs', 'पास के NGO', 'কাছের NGO'],
  ['Live map', 'लाइव मैप', 'লাইভ ম্যাপ'],
  ['AI Assistant', 'AI सहायक', 'AI সহায়ক'],
  ['Profile', 'प्रोफ़ाइल', 'প্রোফাইল'],
  ['Log out', 'लॉग आउट', 'লগ আউট'],
  ['Save changes', 'बदलाव सहेजें', 'পরিবর্তন সংরক্ষণ'],
  ['Delete account', 'खाता हटाएँ', 'অ্যাকাউন্ট মুছুন'],
  ['Delete my account', 'मेरा खाता हटाएँ', 'আমার অ্যাকাউন্ট মুছুন'],
  ['Voice-based food listing', 'आवाज़ से भोजन सूचीबद्ध करें', 'ভয়েসের মাধ্যমে খাবার তালিকাভুক্ত করুন'],
  ['AI food recognition', 'AI भोजन पहचान', 'AI খাবার শনাক্তকরণ'],
  ['Smart NGO matching', 'स्मार्ट NGO मिलान', 'স্মার্ট NGO ম্যাচিং'],
  ['Joydip Dey. All rights reserved.', 'Joydip Dey. सर्वाधिकार सुरक्षित।', 'Joydip Dey। সর্বস্বত্ব সংরক্ষিত।'],
  ['OK', 'ठीक है', 'ঠিক আছে'],
  ['Back', 'वापस', 'ফিরে যান'],
  ['Cancel', 'रद्द करें', 'বাতিল'],
  ['Dismiss', 'बंद करें', 'বন্ধ করুন'],
  ['Language', 'भाषा', 'ভাষা'],
  ['Show password', 'पासवर्ड दिखाएँ', 'পাসওয়ার্ড দেখান'],
  ['Hide password', 'पासवर्ड छिपाएँ', 'পাসওয়ার্ড লুকান'],
  ['Switch between day and night mode', 'दिन/रात मोड बदलें', 'দিন/রাত মোড পাল্টান'],
  ['Good food should feed people, not bins.', 'अच्छा खाना लोगों का पेट भरे, कूड़ेदान का नहीं।', 'ভালো খাবার মানুষের পেটে যাক, ডাস্টবিনে নয়।'],
  ['Rescue food. Reduce waste. Make food affordable. Suppliers list surplus in seconds, nearby NGOs collect it free, or buyers reserve it at a discount, before it spoils.', 'खाना बचाएँ। बर्बादी घटाएँ। खाना सस्ता बनाएँ। आपूर्तिकर्ता सेकंडों में अतिरिक्त भोजन सूचीबद्ध करते हैं, पास के एनजीओ उसे मुफ़्त ले जाते हैं, या खरीदार खराब होने से पहले छूट पर आरक्षित कर लेते हैं।', 'খাবার বাঁচান। অপচয় কমান। খাবার সাশ্রয়ী করুন। সরবরাহকারীরা কয়েক সেকেন্ডে বাড়তি খাবার তালিকাভুক্ত করেন, কাছের এনजीও বিনামূল্যে তা সংগ্রহ করে, কিংবা ক্রেতারা নষ্ট হওয়ার আগেই ছাড়ে সংরক্ষণ করেন।'],
  ['meals shared', 'भोजन साझा किए', 'খাবার বিতরণ'],
  ['people fed', 'लोगों को भोजन मिला', 'মানুষ খেয়েছেন'],
  ['food saved', 'भोजन बचाया', 'খাবার বাঁচানো হয়েছে']
];

const DICT: Record<'hi' | 'bn', Record<string, string>> = { hi: {}, bn: {} };
for (const r of CORE_ROWS) {
  DICT.hi[r[0]] = r[1];
  DICT.bn[r[0]] = r[2];
}
for (const r of [...EXTRA_I18N_ROWS, ...AI_I18N_ROWS]) {
  if (!(r[0] in DICT.hi)) {
    DICT.hi[r[0]] = r[1];
    DICT.bn[r[0]] = r[2];
  }
}

const RULES: ReadonlyArray<[RegExp, string, string]> = [
  [/^(\d+)d (\d+)h left$/, '$1 दिन $2 घंटे बचे', '$1 দিন $2 ঘণ্টা বাকি'],
  [/^(\d+)h (\d+)m left$/, '$1 घंटे $2 मिनट बचे', '$1 ঘণ্টা $2 মিনিট বাকি'],
  [/^(\d+)m (\d+)s left$/, '$1 मिनट $2 सेकंड बचे', '$1 মিনিট $2 সেকেন্ড বাকি'],
  [/^just now$/, 'अभी-अभी', 'এইমাত্র'],
  [/^(\d+) min ago$/, '$1 मिनट पहले', '$1 মিনিট আগে'],
  [/^(\d+) h ago$/, '$1 घंटे पहले', '$1 ঘণ্টা আগে'],
  [/^(\d+) hours?$/, '$1 घंटे', '$1 ঘণ্টা'],
  [/^(\d+) stars?$/, '$1 स्टार', '$1 স্টার'],
  [/^(\d+) servings$/, '$1 सर्विंग', '$1 পরিবেশন'],
  [/^of (\d+) portions left$/, '$1 में से बचे पोर्शन', '$1 অংশের মধ্যে বাকি']
];

export function translatePhrase(s: string, lang: LangCode): string | undefined {
  if (lang === 'en') return undefined;
  const direct = DICT[lang][s];
  if (direct !== undefined) return direct;
  for (const [re, hi, bn] of RULES) {
    if (re.test(s)) return s.replace(re, lang === 'hi' ? hi : bn);
  }
  return undefined;
}

const origText = new WeakMap<Node, string>();
const origAttr = new WeakMap<Element, Record<string, string>>();
const ATTRS = ['placeholder', 'aria-label', 'title'];

export function translateSubtree(root: ParentNode, lang: LangCode): void {
  if (typeof document === 'undefined') return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const parent = n.parentElement;
    if (parent && parent.closest('script,style,textarea,code,pre,[data-no-translate]')) continue;
    const base = origText.has(n) ? origText.get(n)! : n.nodeValue || '';
    const key = base.trim();
    if (!key) continue;
    const t = lang === 'en' ? undefined : translatePhrase(key, lang);
    if (t !== undefined) {
      origText.set(n, base);
      n.nodeValue = base.replace(key, () => t);
    } else if (origText.has(n) && n.nodeValue !== base) {
      n.nodeValue = base;
    }
  }

  root.querySelectorAll?.('[placeholder],[aria-label],[title]').forEach((el) => {
    if (el.closest('[data-no-translate]')) return;
    const saved = origAttr.get(el) || {};
    for (const a of ATTRS) {
      if (!el.hasAttribute(a)) continue;
      const base = a in saved ? saved[a] : el.getAttribute(a) || '';
      const t = lang === 'en' ? undefined : translatePhrase(base, lang);
      if (t !== undefined) {
        saved[a] = base;
        el.setAttribute(a, t);
      } else if (a in saved) {
        el.setAttribute(a, saved[a]);
      }
    }
    origAttr.set(el, saved);
  });
}
