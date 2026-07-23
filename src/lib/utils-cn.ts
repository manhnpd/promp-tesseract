/**
 * Lightweight class-name combiner — uses `clsx` only, no `tailwind-merge`.
 *
 * Use this in **layout chrome** (the Header / ThemeToggle / LanguageSwitcher
 * group) so `tailwind-merge` (~13 kB) doesn't get pulled into the layout
 * chunk that ships on every page. Tailwind's source-order rule applies
 * regardless; we only need the explicit merge behaviour for components
 * that conditionally swap between conflicting Tailwind utilities.
 *
 * For arbitrary conditional class concat, prefer this over `cn`.
 */
import { type ClassValue, clsx } from 'clsx';

export function cnLite(...inputs: ClassValue[]) {
  return clsx(inputs);
}
