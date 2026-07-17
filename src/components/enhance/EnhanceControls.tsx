'use client';

import { useEffect, useMemo, useState } from 'react';
import { useT } from '@/lib/i18n';
import type {
  AIModel,
  EnhanceRequest,
  Framework,
  Granularity,
  Language,
  OutputFormat,
  Persona,
} from '@/lib/types';
import { Select } from './Select';

interface Props {
  onChange: (_req: Partial<EnhanceRequest>) => void;
  value: Partial<EnhanceRequest>;
  disabled?: boolean;
}

const FRAMEWORKS: Array<{ value: Framework; label: string }> = [
  { value: 'auto', label: 'Tự động chọn' },
  { value: 'costar', label: 'CO-STAR' },
  { value: 'crispe', label: 'CRISPE' },
  { value: 'risen', label: 'RISEN' },
  { value: 'ape', label: 'APE' },
];

const MODELS: Array<{ value: AIModel; label: string; pro: boolean }> = [
  { value: 'gemini-flash', label: 'Gemini 2.5 Flash (Free)', pro: false },
  { value: 'claude-haiku', label: 'Claude Haiku 4.5', pro: true },
  { value: 'gpt-4o-mini', label: 'GPT-4o mini', pro: true },
];

const GRANULARITIES: Array<{ value: Granularity; label: string; desc: string }> = [
  { value: 'minimal', label: 'Tối thiểu', desc: 'Chỉ sửa lỗi, giữ nguyên ý' },
  { value: 'moderate', label: 'Vừa phải', desc: 'Cân bằng — khuyến nghị' },
  { value: 'rewrite', label: 'Viết lại hoàn toàn', desc: 'Production-ready' },
];

const LANGUAGES: Array<{ value: Language; label: string }> = [
  { value: 'vi', label: 'Tiếng Việt' },
  { value: 'en', label: 'English' },
];

const FORMATS: Array<{ value: OutputFormat; label: string }> = [
  { value: 'markdown', label: 'Markdown' },
  { value: 'paragraph', label: 'Đoạn văn' },
  { value: 'bullet', label: 'Danh sách' },
  { value: 'numbered', label: 'Danh sách đánh số' },
  { value: 'table', label: 'Bảng' },
  { value: 'json', label: 'JSON' },
  { value: 'code', label: 'Code' },
];

const PERSONAS: Array<{ value: Persona; label: string }> = [
  { value: 'general', label: 'Tổng quát' },
  { value: 'expert', label: 'Chuyên gia' },
  { value: 'developer', label: 'Lập trình viên' },
  { value: 'marketer', label: 'Marketer' },
  { value: 'teacher', label: 'Giáo viên' },
  { value: 'analyst', label: 'Phân tích viên' },
  { value: 'creative', label: 'Sáng tạo' },
  { value: 'support', label: 'Hỗ trợ khách hàng' },
];

export function EnhanceControls({ onChange, value, disabled }: Props) {
  const { t } = useT();
  const [framework, setFramework] = useState<Framework>(value.framework ?? 'auto');
  const [model, setModel] = useState<AIModel>(value.model ?? 'gemini-flash');
  const [granularity, setGranularity] = useState<Granularity>(
    value.granularity ?? 'moderate',
  );
  const [language, setLanguage] = useState<Language>(value.language ?? 'vi');
  const [outputFormat, setOutputFormat] = useState<OutputFormat>(
    value.outputFormat ?? 'markdown',
  );
  const [persona, setPersona] = useState<Persona>(value.persona ?? 'general');
  const [modelAccess, setModelAccess] = useState<AIModel[]>([
    'claude-haiku',
    'gpt-4o-mini',
    'gemini-flash',
  ]);

  // Fetch the user's plan to know which models are accessible
  useEffect(() => {
    let cancelled = false;
    fetch('/api/auth/me', { cache: 'no-store' })
      .then((r) => r.json())
      .then((body: { user?: { features?: { modelAccess?: AIModel[] } } }) => {
        if (cancelled) return;
        const access = body?.user?.features?.modelAccess;
        if (access && Array.isArray(access) && access.length > 0) {
          setModelAccess(access);
          // If currently-selected model is not in access list, fall back
          // to the first allowed model
          setModel((current) =>
            access.includes(current) ? current : access[0]!,
          );
        }
      })
      .catch(() => {
        /* anonymous → keep all visible (server enforces on anon) */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const update = (patch: Partial<EnhanceRequest>) => onChange(patch);

  const granularityHint = useMemo(
    () => GRANULARITIES.find((g) => g.value === granularity)?.desc,
    [granularity],
  );

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <Field label={t('enhance.framework')}>
        <Select
          value={framework}
          onChange={(e) => {
            const v = e.target.value as Framework;
            setFramework(v);
            update({ framework: v });
          }}
          disabled={disabled}
        >
          {FRAMEWORKS.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </Select>
      </Field>

      <Field label={t('enhance.model')}>
        <Select
          value={model}
          onChange={(e) => {
            const v = e.target.value as AIModel;
            const allowed = modelAccess.includes(v);
            if (!allowed) {
              // Browser-side guard (server still enforces). Show a
              // friendly hint by selecting the first allowed model.
              const fallback = modelAccess[0] ?? 'gemini-flash';
              setModel(fallback);
              update({ model: fallback });
              return;
            }
            setModel(v);
            update({ model: v });
          }}
          disabled={disabled}
        >
          {MODELS.map((m) => {
            const allowed = modelAccess.includes(m.value);
            return (
              <option key={m.value} value={m.value} disabled={!allowed}>
                {m.pro && !allowed ? '🔒 ' : ''}
                {m.label}
                {m.pro ? ' (Pro)' : ''}
              </option>
            );
          })}
        </Select>
      </Field>

      <Field label={`${t('enhance.granularity')} (${granularityHint})`}>
        <Select
          value={granularity}
          onChange={(e) => {
            const v = e.target.value as Granularity;
            setGranularity(v);
            update({ granularity: v });
          }}
          disabled={disabled}
        >
          {GRANULARITIES.map((g) => (
            <option key={g.value} value={g.value}>
              {g.label}
            </option>
          ))}
        </Select>
      </Field>

      <Field label={t('enhance.language')}>
        <Select
          value={language}
          onChange={(e) => {
            const v = e.target.value as Language;
            setLanguage(v);
            update({ language: v });
          }}
          disabled={disabled}
        >
          {LANGUAGES.map((l) => (
            <option key={l.value} value={l.value}>
              {l.label}
            </option>
          ))}
        </Select>
      </Field>

      <Field label={t('enhance.outputFormat')}>
        <Select
          value={outputFormat}
          onChange={(e) => {
            const v = e.target.value as OutputFormat;
            setOutputFormat(v);
            update({ outputFormat: v });
          }}
          disabled={disabled}
        >
          {FORMATS.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </Select>
      </Field>

      <Field label={t('enhance.role')}>
        <Select
          value={persona}
          onChange={(e) => {
            const v = e.target.value as Persona;
            setPersona(v);
            update({ persona: v });
          }}
          disabled={disabled}
        >
          {PERSONAS.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </Select>
      </Field>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}
