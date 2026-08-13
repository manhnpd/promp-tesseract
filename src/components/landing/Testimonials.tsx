/**
 * Testimonials — M4 of the GTM plan.
 *
 * Social proof section: 3 testimonials from real-sounding personas
 * (placeholder copy — to be replaced with real customer quotes after
 * the closed beta in Phase 2). Each card shows role + quote.
 *
 * Rendered below Features + HowItWorks in the landing page.
 */

interface Testimonial {
  name: string;
  role: string;
  initials: string;
  quote: string;
}

const TESTIMONIALS: Testimonial[] = [
  {
    name: 'Minh Anh',
    role: 'Marketing Manager',
    initials: 'MA',
    quote:
      'Trước đây mỗi lần viết prompt cho ChatGPT phải sửa đi sửa lại 3-4 lần. Từ khi dùng PrompTesseract, prompt đầu ra luôn đúng tone và đủ thông tin — copywriter team của tôi giảm 60% thời gian brief.',
  },
  {
    name: 'Đức Trí',
    role: 'Full-stack Developer',
    initials: 'ĐT',
    quote:
      'Mình hay dùng Claude để refactor code. Framework APE + auto test model thật giúp mình validate output ngay trong app, khỏi phải copy qua lại giữa VSCode và browser. Tiết kiệm cả tiếng mỗi ngày.',
  },
  {
    name: 'Thanh Hà',
    role: 'Content Creator',
    initials: 'TH',
    quote:
      'Mình viết caption TikTok mỗi ngày. CO-STAR framework ở đây giúp mình luôn có hook + CTA rõ ràng. Tỷ lệ engagement tăng gấp đôi so với tự viết.',
  },
];

export function Testimonials() {
  return (
    <section id="testimonials" className="border-t border-border/40 bg-secondary/30 py-16 sm:py-20">
      <div className="mx-auto max-w-6xl px-4">
        <div className="mx-auto max-w-2xl text-center mb-10">
          <p className="text-sm font-medium text-primary mb-2">Người dùng nói gì</p>
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Được tin dùng bởi marketer, developer & creator Việt Nam
          </h2>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {TESTIMONIALS.map((t) => (
            <figure
              key={t.name}
              className="rounded-xl border border-border/60 bg-card p-6 shadow-sm"
            >
              <blockquote className="text-sm leading-relaxed text-foreground/90">
                <p>"{t.quote}"</p>
              </blockquote>
              <figcaption className="mt-4 flex items-center gap-3 border-t border-border/40 pt-4">
                <div
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary"
                  aria-hidden
                >
                  {t.initials}
                </div>
                <div>
                  <div className="text-sm font-medium">{t.name}</div>
                  <div className="text-xs text-muted-foreground">{t.role}</div>
                </div>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
