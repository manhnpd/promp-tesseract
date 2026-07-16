/**
 * Lightweight i18n — Vietnamese (default) + English.
 * Use `t('key.path')` to translate.
 */

import { useEffect, useState, useCallback } from 'react';

export type Locale = 'vi' | 'en';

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
  // Auth
  'auth.signin': 'Đăng nhập',
  'auth.signup': 'Đăng ký',
  'auth.signout': 'Đăng xuất',
  'auth.email': 'Email',
  'auth.password': 'Mật khẩu',
  'auth.name': 'Tên',
  // Enhance
  'enhance.title': 'Tối ưu prompt',
  'enhance.placeholder': 'Paste prompt của bạn ở đây…\nVí dụ: viết bài về AI cho doanh nghiệp',
  'enhance.result': 'Prompt tối ưu',
  'enhance.test': 'Test prompt này',
  'enhance.refine': 'Magic Refine',
  // Gallery
  'gallery.title': 'Gallery',
  'gallery.empty': 'Chưa có prompt công khai nào. Hãy là người đầu tiên!',
  // Dashboard
  'dashboard.title': 'Dashboard',
  'dashboard.empty': 'Bạn chưa lưu prompt nào',
  'dashboard.trash': 'Thùng rác',
  'dashboard.folders': 'Folders',
  'dashboard.tags': 'Tags',
  // Errors
  'error.network': 'Lỗi mạng, vui lòng thử lại',
  'error.unauthorized': 'Vui lòng đăng nhập',
  'error.quota': 'Đã hết quota, vui lòng thử lại sau',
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
  // Auth
  'auth.signin': 'Sign in',
  'auth.signup': 'Sign up',
  'auth.signout': 'Sign out',
  'auth.email': 'Email',
  'auth.password': 'Password',
  'auth.name': 'Name',
  // Enhance
  'enhance.title': 'Optimize prompt',
  'enhance.placeholder': 'Paste your prompt here…\nExample: write a blog about AI',
  'enhance.result': 'Optimized prompt',
  'enhance.test': 'Test this prompt',
  'enhance.refine': 'Magic Refine',
  // Gallery
  'gallery.title': 'Gallery',
  'gallery.empty': 'No public prompts yet. Be the first!',
  // Dashboard
  'dashboard.title': 'Dashboard',
  'dashboard.empty': 'You haven\'t saved any prompts yet',
  'dashboard.trash': 'Trash',
  'dashboard.folders': 'Folders',
  'dashboard.tags': 'Tags',
  // Errors
  'error.network': 'Network error. Please try again.',
  'error.unauthorized': 'Please sign in',
  'error.quota': 'Quota exceeded, please try again later',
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
