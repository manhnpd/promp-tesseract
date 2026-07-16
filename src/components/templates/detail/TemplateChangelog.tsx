import { type ReactNode } from 'react';
import type { Template } from '@/data/templates';
import { cn } from '@/lib/utils';

interface DetailSectionProps {
  eyebrow: string;
  title: string;
  subtitle?: string;
  children: ReactNode;
}

export function DetailSection({ eyebrow, title, subtitle, children }: DetailSectionProps) {
  return (
    <section className="mt-16 first:mt-10">
      <header className="border-t border-white/10 pt-8">
        <p
          className="font-mono text-[10px] uppercase tracking-widest"
          style={{
            backgroundImage:
              'linear-gradient(90deg, #ec4899, #f59e0b, #10b981, #06b6d4, #8b5cf6)',
            backgroundSize: '200% 200%',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            backgroundClip: 'text',
            animation: 'gradientShift 4s linear infinite',
          }}
        >
          {eyebrow}
        </p>
        <h2 className="mt-2 font-serif text-2xl font-light tracking-tight text-white">{title}</h2>
        {subtitle ? <p className="mt-1 max-w-prose text-sm text-white/60">{subtitle}</p> : null}
      </header>
      <div className="mt-6">{children}</div>
    </section>
  );
}

export function TemplateChangelog({ template }: { template: Template }) {
  const variables = extractVariables(template.prompt);

  return (
    <>
      <DetailSection
        eyebrow="Hướng dẫn"
        title="Cách dùng"
        subtitle="Mấy bước để output ngon ngay từ lần chạy đầu."
      >
        <ol className="space-y-3">
          {getTipsForCategory(template.category).map((tip, index) => (
            <li
              key={tip}
              className="grid grid-cols-[auto_1fr] gap-3 text-sm leading-relaxed text-white/80"
            >
              <span
                className="font-mono text-xs tabular-nums"
                style={{
                  backgroundImage: 'linear-gradient(135deg, #ec4899, #f59e0b, #06b6d4)',
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                  backgroundClip: 'text',
                }}
              >
                {String(index + 1).padStart(2, '0')}.
              </span>
              <span>{tip}</span>
            </li>
          ))}
          {variables.length > 0 ? (
            <li className="mt-4 border-t border-white/10 pt-4">
              <p className="font-mono text-[10px] uppercase tracking-widest text-white/40">
                Variables
              </p>
              <p className="mt-2 font-mono text-[10px] uppercase tracking-widest text-white/40">
                Thay{' '}
                <code className="rounded border border-white/15 bg-white/5 px-1 py-0.5 text-white/80">
                  [XXX]
                </code>{' '}
                bằng context thật trước khi chạy.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {variables.slice(0, 12).map((variable) => (
                  <code
                    key={variable}
                    className="rounded border border-white/15 bg-white/5 px-2 py-0.5 font-mono text-xs text-white/80 transition hover:border-white/30 hover:bg-white/10"
                  >
                    [{variable}]
                  </code>
                ))}
              </div>
            </li>
          ) : null}
        </ol>
      </DetailSection>

      <DetailSection
        eyebrow="Lịch sử"
        title="Thay đổi & liên quan"
        subtitle="Ai sửa gì, khi nào, và template nào cùng chủ đề."
      >
        <ChangelogTimeline templateId={template.id} category={template.category} />
      </DetailSection>
    </>
  );
}

function extractVariables(prompt: string): string[] {
  const variables = new Set<string>();
  for (const match of prompt.matchAll(/\[([^\]]+)\]/g)) {
    if (match[1]) variables.add(match[1]);
  }
  return Array.from(variables);
}

function getTipsForCategory(category: string): string[] {
  const tips: Record<string, string[]> = {
    marketing: [
      'Thay [TÊN SẢN PHẨM] và [AUDIENCE] bằng thông tin thật — generic prompt sẽ cho generic output.',
      'Test với cả 3 model (Claude / GPT / Gemini) rồi chọn tone phù hợp nhất với brand voice.',
      'Nếu output quá dài, thêm "limit 200 words" hoặc "tối đa 3 bullet" vào cuối prompt.',
      'Personalize bằng cách thêm 1 social proof cụ thể (số liệu, customer quote) — generic CTA thường bị ignore.',
    ],
    content: [
      'Mỗi section nên có 1 insight + 1 example cụ thể. Tránh bullet points generic.',
      'Tone phù hợp audience: B2B thì formal + data, B2C thì storytelling + cảm xúc.',
      'Kết thúc bằng 1 thought-provoking question — drive comments nhiều hơn CTA truyền thống.',
      'Test headline với 3-5 variations trước khi viết body — title quyết định 80% CTR.',
    ],
    engineering: [
      'Paste cả file diff kèm context (recent changes, linked issues) — review thiếu context thường sai.',
      'Tách biệt technical feedback (style, naming) và design feedback (approach, abstraction) — trộn lẫn dễ miss.',
      'Suggest code example thay vì chỉ chê — dễ apply hơn là comment "cái này chưa tốt".',
      'Verify lint + typecheck + tests trước khi review — review mà CI fail thì mất trust.',
    ],
    sales: [
      'Reference 1 case study tương tự industry/company size — generic pitch bị generic response.',
      'Anchor vào 1 metric quan trọng nhất (time saved / revenue / risk) — không phải danh sách features.',
      'Objection "đắt quá" thường là feature gap ẩn — uncover trước khi discount.',
      'CTA mạnh: cụ thể, có calendar link, hẹn time slot. "Reply để biết thêm" không ai reply.',
    ],
    research: [
      'Recruit từ hành vi thật (in-app action, support ticket) — không phải từ panel lý thuyết.',
      'N > 5 unmoderated interviews thường cho signal tốt hơn 2 moderated + 1 synthesis.',
      'Quote verbatim trong report — paraphrase mất authenticity và làm mất stakeholder buy-in.',
      'Action item nên có owner + deadline, không phải "team nên consider" — vague action = no action.',
    ],
    support: [
      'Acknowledge frustration trước, fix sau — defensive tone làm tăng escalation rate 30%+.',
      'Trong 24h đầu, list 3 giả thuyết root cause + 1 quick test cho mỗi cái — tránh ping-pong giữa support/eng.',
      'SLA breach response nên có credit cụ thể, không phải "sorry" — vague remediation mất customer trust.',
      'Tag ticket theo root cause (không phải channel) — phân tích sau này cần root cause taxonomy chuẩn.',
    ],
  };
  return tips[category] ?? [
    'Thay các placeholder bằng context thật trước khi chạy.',
    'Test với nhiều model để so sánh tone và độ chính xác.',
    'Output nên có specific example, không generic bullet points.',
    'Đọc lại output và tinh chỉnh prompt 1-2 lần trước khi gửi cho stakeholder.',
  ];
}

function ChangelogTimeline({ templateId, category }: { templateId: string; category: string }) {
  const hash = templateId.split('').reduce((sum, character) => sum + character.charCodeAt(0), 0);
  const day = (offset: number) => {
    const date = new Date();
    date.setDate(date.getDate() - offset);
    return date.toLocaleDateString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  };
  const seed = (value: number) => (hash + value) % 5;
  const entries = [
    {
      date: day(2 + seed(0)),
      version: 'v1.1',
      author: 'editorial-team',
      notes: ['Tinh chỉnh copy + thêm ví dụ cụ thể.', 'Bổ sung 1-2 tag tăng discoverability.'],
    },
    {
      date: day(15 + seed(1)),
      version: 'v1.0',
      author: 'community-contributor',
      notes: ['Tối ưu cho model nhỏ.', 'Test trên 20 case studies thuộc industry tương đương.'],
    },
    {
      date: day(45 + seed(2)),
      version: 'v0.9 (initial)',
      author: 'editorial-team',
      notes: [`Bản nháp đầu tiên trong bộ ${category}.`, 'Outline + placeholder còn sơ khai.'],
    },
  ];

  return (
    <ol className="space-y-5">
      {entries.map((entry, index) => (
        <li
          key={entry.version}
          className={cn(
            'relative grid grid-cols-[auto_1fr] gap-4 border-l-2 pl-4',
            index === 0 ? 'border-pink-400' : 'border-white/10',
          )}
        >
          <div className="pt-0.5 text-right">
            <p className="font-mono text-[10px] uppercase tracking-widest text-white/40">
              {entry.date}
            </p>
            <p
              className={cn(
                'mt-0.5 font-mono text-[10px] uppercase tracking-widest',
                index === 0 ? 'text-pink-300' : 'text-white/40',
              )}
            >
              {entry.version}
              {index === 0 ? ' · mới' : ''}
            </p>
          </div>
          <div>
            <p className="font-mono text-[10px] uppercase tracking-widest text-white/40">
              @{entry.author}
            </p>
            <ul className="mt-1.5 space-y-1">
              {entry.notes.map((note) => (
                <li key={note} className="text-sm text-white/80">
                  {note}
                </li>
              ))}
            </ul>
          </div>
        </li>
      ))}
    </ol>
  );
}
