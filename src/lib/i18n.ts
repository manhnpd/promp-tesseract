/**
 * Lightweight i18n — Vietnamese (default) + English.
 * Use `t('key.path')` to translate.
 */

import { useEffect, useState, useCallback } from 'react';
import { cookies } from 'next/headers';

export type Locale = 'vi' | 'en';

export const LOCALE_COOKIE = 'pt_lang';

export function isLocale(v: unknown): v is Locale {
  return v === 'vi' || v === 'en';
}

/** Server-side locale detection. Reads from cookie set by
 *  LanguageSwitcher, then Accept-Language header, then defaults to 'vi'. */
export async function getServerLocale(): Promise<Locale> {
  try {
    const c = await cookies();
    const cookie = c.get(LOCALE_COOKIE)?.value;
    if (isLocale(cookie)) return cookie;
    const accept = c.get('accept-language')?.value ?? '';
    if (accept.toLowerCase().startsWith('en')) return 'en';
  } catch {
    // Outside request context — fall through.
  }
  return 'vi';
}

/** Server-side translation. Falls back to key, then VI, then EN. */
export function serverT(key: string, locale: Locale): string {
  return DICTS[locale]?.[key] ?? DICTS.vi[key] ?? DICTS.en[key] ?? key;
}

type Dict = Record<string, string>;

const VI: Dict = {
  // Common
  'common.loading': 'Đang tải…',
  'common.cancel': 'Huỷ',
  'common.save': 'Lưu',
  'common.delete': 'Xoá',
  'common.confirm': 'Xác nhận',
  'common.search': 'Tìm kiếm…',
  'common.next': 'Tiếp',
  'common.back': 'Quay lại',
  'common.refresh': 'Làm mới',
  'common.total': 'Tổng',
  'common.tryFree': 'Dùng thử miễn phí',
  'common.getStarted': 'Bắt đầu ngay',
  'common.viewAll': 'Xem tất cả',
  'common.docs': 'Tài liệu',
  'common.pricing': 'Bảng giá',
  'common.copy': 'Sao chép',
  'common.copied': 'Đã sao chép!',
  'common.submit': 'Gửi',
  'common.close': 'Đóng',
  'common.edit': 'Sửa',
  // Navigation
  'nav.templates': 'Templates',
  'nav.gallery': 'Gallery',
  'nav.market': 'Market',
  'nav.teams': 'Teams',
  'nav.batch': 'Batch',
  'nav.docs': 'Tài liệu',
  'nav.pricing': 'Bảng giá',
  'nav.about': 'Giới thiệu',
  // Auth
  'auth.signin': 'Đăng nhập',
  'auth.signup': 'Đăng ký',
  'auth.signout': 'Đăng xuất',
  'auth.email': 'Email',
  'auth.password': 'Mật khẩu',
  'auth.name': 'Tên',
  'auth.signinTitle': 'Đăng nhập vào tài khoản',
  'auth.signupTitle': 'Tạo tài khoản mới',
  'auth.signinSubtitle': 'Chào mừng trở lại! Vui lòng đăng nhập để tiếp tục.',
  'auth.signupSubtitle': 'Bắt đầu tối ưu prompt chỉ trong vài giây.',
  'auth.forgotPassword': 'Quên mật khẩu?',
  'auth.noAccount': 'Chưa có tài khoản?',
  'auth.hasAccount': 'Đã có tài khoản?',
  'auth.or': 'hoặc',
  'auth.brandTagline': 'PROMPTESSERACT · KHÔNG GIAN LÀM VIỆC PROMPT',
  'auth.brandLoginHeadline': 'Chào mừng trở lại!',
  'auth.brandLoginDesc': 'Đăng nhập để tiếp tục với các gợi ý, Kỹ năng và Gói của bạn.',
  'auth.brandSignupHeadline': 'Bắt đầu trong 30 giây',
  'auth.brandSignupDesc': 'Tạo tài khoản miễn phí. Không cần thẻ tín dụng.',
  'auth.benefit1': 'Hơn 1.000 gợi ý đã được kiểm chứng qua thực chiến',
  'auth.benefit2': 'Trình tối ưu hóa lời nhắc được hỗ trợ bởi AI',
  'auth.benefit3': 'Kỹ năng & Gói, chỉ cần một lần cài đặt.',
  // Forms
  'forms.required': 'Trường này là bắt buộc',
  'forms.invalidEmail': 'Email không hợp lệ',
  'forms.passwordTooShort': 'Mật khẩu phải có ít nhất 8 ký tự',
  'forms.passwordMismatch': 'Mật khẩu không khớp',
  // Hero / Landing
  'hero.title': 'Biến prompt thô thành sản phẩm chất lượng cao',
  'hero.subtitle': 'Tối ưu prompt theo framework chuyên nghiệp (CO-STAR, CRISPE, RISEN, APE). Hỗ trợ song ngữ Việt–Anh, đánh giá 5 chiều, test ngay với model thật.',
  'hero.cta': 'Dùng thử miễn phí',
  'hero.secondary': 'Xem templates',
  'hero.badge': 'Được tin dùng bởi 1,200+ người dùng',
  'hero.line1': 'Từ prompt sơ sài —',
  'hero.line2': 'thành prompt xuất sắc',
  'hero.feature1': 'Kết quả trong 5 giây',
  'hero.feature2': 'Tiếng Việt + English',
  'hero.feature3': 'Bảo mật prompt của bạn',
  'hero.subtitleFull': 'Paste prompt ngắn gọn của bạn, AI sẽ phân tích, tái cấu trúc và viết lại thành prompt chi tiết, sẵn sàng cho {brands}. Giải thích từng thay đổi để bạn học cách viết prompt tốt hơn.',
  // Features
  'features.title': 'Tại sao chọn PrompTesseract',
  'features.subtitle': 'Mọi thứ bạn cần để viết prompt chuyên nghiệp',
  'features.frameworks.title': '4 frameworks chuẩn',
  'features.frameworks.desc': 'CO-STAR, CRISPE, RISEN, APE — đã được tinh chỉnh cho output tốt nhất.',
  'features.bilingual.title': 'Song ngữ Việt–Anh',
  'features.bilingual.desc': 'Hiểu ngữ cảnh tiếng Việt và tiếng Anh, tối ưu văn phong tự nhiên.',
  'features.scoring.title': 'Đánh giá 5 chiều',
  'features.scoring.desc': 'Clarity, Specificity, Completeness, Structure, Effectiveness — số liệu cụ thể.',
  'features.test.title': 'Test ngay với model thật',
  'features.test.desc': 'Không cần chuyển tab. Test prompt với Claude, GPT-4, Gemini ngay trong app.',
  // How it works
  'how.title': 'Hoạt động thế nào',
  'how.step1.title': 'Paste prompt thô',
  'how.step1.desc': 'Dán prompt hiện tại của bạn vào ô nhập liệu.',
  'how.step2.title': 'Chọn framework',
  'how.step2.desc': 'CO-STAR, CRISPE, RISEN, APE hoặc để AI tự chọn (auto).',
  'how.step3.title': 'Nhận prompt tối ưu',
  'how.step3.desc': 'Nhận prompt được viết lại với đánh giá 5 chiều và giải thích từng thay đổi.',
  // Footer
  'footer.product': 'Sản phẩm',
  'footer.resources': 'Tài nguyên',
  'footer.company': 'Công ty',
  'footer.legal': 'Pháp lý',
  'footer.terms': 'Điều khoản',
  'footer.privacy': 'Chính sách bảo mật',
  'footer.copyright': 'Bản quyền © {year} PrompTesseract. Mọi quyền được bảo lưu.',
  'footer.madeWith': 'Được tạo với ❤️ tại Việt Nam',
  // Enhance
  'enhance.title': 'Tối ưu prompt',
  'enhance.placeholder': 'Paste prompt của bạn ở đây…\nVí dụ: viết bài về AI cho doanh nghiệp',
  'enhance.result': 'Prompt tối ưu',
  'enhance.test': 'Test prompt này',
  'enhance.refine': 'Magic Refine',
  'enhance.copy': 'Sao chép prompt',
  'enhance.copied': 'Đã sao chép vào clipboard',
  // Gallery
  'gallery.title': 'Gallery',
  'gallery.empty': 'Chưa có prompt công khai nào. Hãy là người đầu tiên!',
  'gallery.view': 'Xem chi tiết',
  'gallery.copy': 'Sao chép',
  // Dashboard
  'dashboard.title': 'Dashboard',
  'dashboard.empty': 'Bạn chưa lưu prompt nào',
  'dashboard.trash': 'Thùng rác',
  'dashboard.folders': 'Folders',
  'dashboard.tags': 'Tags',
  'dashboard.newPrompt': 'Prompt mới',
  'dashboard.allPrompts': 'Tất cả prompt',
  // Errors
  'error.network': 'Lỗi mạng, vui lòng thử lại',
  'error.unauthorized': 'Vui lòng đăng nhập',
  'error.quota': 'Đã hết quota, vui lòng thử lại sau',
  'error.notFound': 'Không tìm thấy',
  'error.serverError': 'Lỗi máy chủ, vui lòng thử lại sau',
  'error.invalidInput': 'Dữ liệu nhập không hợp lệ',
};

const EN: Dict = {
  // Common
  'common.loading': 'Loading…',
  'common.cancel': 'Cancel',
  'common.save': 'Save',
  'common.delete': 'Delete',
  'common.confirm': 'Confirm',
  'common.search': 'Search…',
  'common.next': 'Next',
  'common.back': 'Back',
  'common.refresh': 'Refresh',
  'common.total': 'Total',
  'common.tryFree': 'Try free',
  'common.getStarted': 'Get started',
  'common.viewAll': 'View all',
  'common.docs': 'Docs',
  'common.pricing': 'Pricing',
  'common.copy': 'Copy',
  'common.copied': 'Copied!',
  'common.submit': 'Submit',
  'common.close': 'Close',
  'common.edit': 'Edit',
  // Navigation
  'nav.templates': 'Templates',
  'nav.gallery': 'Gallery',
  'nav.market': 'Market',
  'nav.teams': 'Teams',
  'nav.batch': 'Batch',
  'nav.docs': 'Docs',
  'nav.pricing': 'Pricing',
  'nav.about': 'About',
  // Auth
  'auth.signin': 'Sign in',
  'auth.signup': 'Sign up',
  'auth.signout': 'Sign out',
  'auth.email': 'Email',
  'auth.password': 'Password',
  'auth.name': 'Name',
  'auth.signinTitle': 'Sign in to your account',
  'auth.signupTitle': 'Create a new account',
  'auth.signinSubtitle': 'Welcome back! Please sign in to continue.',
  'auth.signupSubtitle': 'Start optimizing prompts in seconds.',
  'auth.forgotPassword': 'Forgot password?',
  'auth.noAccount': "Don't have an account?",
  'auth.hasAccount': 'Already have an account?',
  'auth.or': 'or',
  'auth.brandTagline': 'PROMPTESSERACT · YOUR PROMPT WORKSPACE',
  'auth.brandLoginHeadline': 'Welcome back!',
  'auth.brandLoginDesc': 'Sign in to continue with your suggestions, Skills and Bundles.',
  'auth.brandSignupHeadline': 'Get started in 30 seconds',
  'auth.brandSignupDesc': 'Create a free account. No credit card required.',
  'auth.benefit1': 'Over 1,000 battle-tested suggestions',
  'auth.benefit2': 'AI-powered prompt optimizer',
  'auth.benefit3': 'Skills & Bundles, set up once.',
  // Forms
  'forms.required': 'This field is required',
  'forms.invalidEmail': 'Invalid email',
  'forms.passwordTooShort': 'Password must be at least 8 characters',
  'forms.passwordMismatch': 'Passwords do not match',
  // Hero / Landing
  'hero.title': 'Turn rough prompts into production-ready ones',
  'hero.subtitle': 'Optimize prompts with industry frameworks (CO-STAR, CRISPE, RISEN, APE). Bilingual VI–EN, 5-dimension scoring, test against real models.',
  'hero.cta': 'Try free',
  'hero.secondary': 'See templates',
  'hero.badge': 'Trusted by 1,200+ users',
  'hero.line1': 'From rough prompts —',
  'hero.line2': 'to excellent ones',
  'hero.feature1': 'Results in 5 seconds',
  'hero.feature2': 'Vietnamese + English',
  'hero.feature3': 'Your prompt is secure',
  'hero.subtitleFull': 'Paste your short prompt, AI will analyze, restructure and rewrite it into a detailed prompt, ready for {brands}. Every change is explained so you learn to write better prompts.',
  // Features
  'features.title': 'Why PrompTesseract',
  'features.subtitle': 'Everything you need to write professional prompts',
  'features.frameworks.title': '4 standard frameworks',
  'features.frameworks.desc': 'CO-STAR, CRISPE, RISEN, APE — fine-tuned for the best output.',
  'features.bilingual.title': 'Bilingual VI–EN',
  'features.bilingual.desc': 'Understands Vietnamese and English context, optimizes natural phrasing.',
  'features.scoring.title': '5-dimension scoring',
  'features.scoring.desc': 'Clarity, Specificity, Completeness, Structure, Effectiveness — quantified.',
  'features.test.title': 'Test with real models',
  'features.test.desc': 'No tab switching. Test the prompt with Claude, GPT-4, Gemini in-app.',
  // How it works
  'how.title': 'How it works',
  'how.step1.title': 'Paste your rough prompt',
  'how.step1.desc': 'Drop your current prompt into the input box.',
  'how.step2.title': 'Choose a framework',
  'how.step2.desc': 'CO-STAR, CRISPE, RISEN, APE, or let AI pick (auto).',
  'how.step3.title': 'Get an optimized prompt',
  'how.step3.desc': 'Receive a rewritten prompt with 5-dimension scoring and per-change explanations.',
  // Footer
  'footer.product': 'Product',
  'footer.resources': 'Resources',
  'footer.company': 'Company',
  'footer.legal': 'Legal',
  'footer.terms': 'Terms',
  'footer.privacy': 'Privacy',
  'footer.copyright': 'Copyright © {year} PrompTesseract. All rights reserved.',
  'footer.madeWith': 'Made with ❤️ in Vietnam',
  // Enhance
  'enhance.title': 'Optimize prompt',
  'enhance.placeholder': 'Paste your prompt here…\nExample: write a blog about AI',
  'enhance.result': 'Optimized prompt',
  'enhance.test': 'Test this prompt',
  'enhance.refine': 'Magic Refine',
  'enhance.copy': 'Copy prompt',
  'enhance.copied': 'Copied to clipboard',
  // Gallery
  'gallery.title': 'Gallery',
  'gallery.empty': 'No public prompts yet. Be the first!',
  'gallery.view': 'View detail',
  'gallery.copy': 'Copy',
  // Dashboard
  'dashboard.title': 'Dashboard',
  'dashboard.empty': "You haven't saved any prompts yet",
  'dashboard.trash': 'Trash',
  'dashboard.folders': 'Folders',
  'dashboard.tags': 'Tags',
  'dashboard.newPrompt': 'New prompt',
  'dashboard.allPrompts': 'All prompts',
  // Errors
  'error.network': 'Network error. Please try again.',
  'error.unauthorized': 'Please sign in',
  'error.quota': 'Quota exceeded, please try again later',
  'error.notFound': 'Not found',
  'error.serverError': 'Server error. Please try again later.',
  'error.invalidInput': 'Invalid input',
};

const DICTS: Record<Locale, Dict> = { vi: VI, en: EN };

/** Get translation by key + locale. Falls back to key. */
export function translate(key: string, locale: Locale): string {
  return DICTS[locale]?.[key] ?? DICTS.vi[key] ?? key;
}

/** React hook for translations. Reads locale from localStorage and
 *  listens for the `langchange` CustomEvent so all components that
 *  call useT() update together when the LanguageSwitcher fires. */
export function useT() {
  const [locale, setLocaleState] = useState<Locale>('vi');

  useEffect(() => {
    const read = () => {
      const v = localStorage.getItem('lang');
      setLocaleState(v === 'en' ? 'en' : 'vi');
    };
    read();
    const onChange = (e: Event) => {
      const next = (e as CustomEvent<Locale>).detail;
      setLocaleState(next === 'en' ? 'en' : 'vi');
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'lang') read();
    };
    window.addEventListener('langchange', onChange as (e: Event) => void);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('langchange', onChange as (e: Event) => void);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const t = useCallback(
    (key: string) => translate(key, locale),
    [locale],
  );

  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l);
    if (typeof window !== 'undefined') {
      localStorage.setItem('lang', l);
      window.dispatchEvent(new CustomEvent('langchange', { detail: l }));
    }
  }, []);

  return { t, locale, setLocale };
}
