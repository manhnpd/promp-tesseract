import type { LucideIcon } from 'lucide-react';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

interface CheckoutProviderCardProps {
  /** Unique ID for the radio input, e.g. 'vnpay' / 'momo' / 'sepay' / 'stripe'. */
  value: string;
  /** Display name, e.g. 'VNPay'. */
  label: string;
  /** Short description under the label, e.g. 'Chuyển khoản ngân hàng VN'. */
  sublabel: string;
  /** Bullet of features supported (e.g. ['QR', 'ATM', 'Visa']). */
  bullets?: string[];
  /** Card icon (lucide-react). */
  icon: LucideIcon;
  /** Tailwind color tokens matching each provider's existing button scheme:
   *  - stripe: indigo (default primary)
   *  - vnpay:  sky-500
   *  - momo:   pink-500
   *  - sepay:  sky-400
   *  Pass full class strings — Tailwind JIT inlines them at build time.
   */
  accent: { ring: string; bg: string; text: string; badgeBg: string };
  /** Currently selected value (parent owns state). */
  selectedValue: string;
  /** Triggered when the user picks this card. Disabled cards don't fire. */
  onSelect: (_value: string) => void;
  /** Disable interaction when, e.g., currency unsupported. */
  disabled?: boolean;
  /** Tooltip / caption shown when disabled. */
  disabledReason?: string;
}

/**
 * One radio card in the checkout picker. The whole card is the click target;
 * the actual `<input type="radio">` is visually hidden but still focusable
 * for keyboard users (Card → Space/Enter to select).
 */
export function CheckoutProviderCard({
  value,
  label,
  sublabel,
  bullets,
  icon: Icon,
  accent,
  selectedValue,
  onSelect,
  disabled = false,
  disabledReason,
}: CheckoutProviderCardProps) {
  const isSelected = selectedValue === value;

  return (
    <label
      className={cn(
        'group relative flex cursor-pointer flex-col gap-2 rounded-xl border p-4 transition',
        'focus-within:outline-none focus-within:ring-2 focus-within:ring-ring',
        isSelected
          ? cn('border-2', accent.ring, accent.bg)
          : 'border-border bg-secondary/30 hover:border-border/80 hover:bg-secondary/60',
        disabled && 'cursor-not-allowed opacity-50 hover:bg-secondary/30',
      )}
    >
      <input
        type="radio"
        name="checkout-provider"
        value={value}
        checked={isSelected}
        onChange={() => onSelect(value)}
        disabled={disabled}
        className="sr-only"
        aria-describedby={disabled && disabledReason ? `${value}-reason` : undefined}
      />
      {/* `${value}` referenced above — kept in destructure to avoid warning. */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Icon className={cn('h-5 w-5', isSelected ? accent.text : 'text-muted-foreground')} />
          <span className="text-base font-semibold">{label}</span>
        </div>
        {isSelected && !disabled ? (
          <span
            className={cn(
              'flex h-5 w-5 items-center justify-center rounded-full text-white',
              accent.badgeBg,
            )}
            aria-hidden
          >
            <Check className="h-3 w-3" />
          </span>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground">{sublabel}</p>
      {bullets && bullets.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5 pt-1">
          {bullets.map((b) => (
            <li
              key={b}
              className="rounded-full border border-border/60 bg-background/40 px-2 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground"
            >
              {b}
            </li>
          ))}
        </ul>
      ) : null}
      {disabled && disabledReason ? (
        <p
          id={`${value}-reason`}
          className="rounded-md border border-amber-500/30 bg-amber-500/5 px-2 py-1 text-xs text-amber-700 dark:text-amber-300"
        >
          {disabledReason}
        </p>
      ) : null}
    </label>
  );
}
