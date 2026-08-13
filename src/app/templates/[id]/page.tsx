import { notFound } from 'next/navigation';
import { getServerLocale, serverT } from '@/lib/i18n-server';
import { findTemplate, TEMPLATES, type Template } from '@/data/templates';
import { dataGetUser } from '@/lib/data';
import { getUserPlan } from '@/lib/repos/subscriptions';
import { TemplateDetailModalClient } from './TemplateDetailModalClient';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: PageProps) {
  const { id } = await params;
  const t = findTemplate(id);
  if (!t) return { title: 'Template không tìm thấy · PrompTesseract' };
  return {
    title: `${t.title} · Template · PrompTesseract`,
    description: t.blurb,
  };
}

export default async function TemplateDetailPage({ params }: PageProps) {
  const { id } = await params;
  const template = findTemplate(id);
  if (!template) notFound();

  // Related: same category, exclude self, max 3
  const related: Template[] = TEMPLATES.filter(
    (t) => t.id !== template.id && t.category === template.category,
  ).slice(0, 3);

  // PRO gate: anyone can browse, but only PRO/Team can "use" the template.
  // Auth state: 'anonymous' | 'free' | 'pro' — drives the CTA inside the
  // modal (Dùng ngay vs Đăng nhập vs Nâng cấp PRO).
  const user = await dataGetUser();
  let authState: 'anonymous' | 'free' | 'pro' = 'anonymous';
  if (user) {
    const plan = await getUserPlan(Number(user.id));
    authState = plan === 'pro' || plan === 'team' ? 'pro' : 'free';
  }

  // Heuristic metrics — promote to a real analytics column later if we
  // start tracking per-template usage in DB.
  const tokens = Math.max(80, Math.round(template.prompt.length / 4));
  const variables = (template.prompt.match(/\[[^\]]+\]/g) ?? []).length;
  const characters = template.prompt.length;
  const testedWith = [
    { name: 'Claude', available: true },
    { name: 'ChatGPT', available: true },
    { name: 'Gemini', available: true },
  ];

  return (
    <TemplateDetailModalClient
      template={template}
      related={related}
      stats={{ tokens, variables, characters, testedWith }}
      authState={authState}
    />
  );
}
