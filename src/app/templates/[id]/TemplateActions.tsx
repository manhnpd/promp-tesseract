'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Copy, Check, Sparkles, ArrowRight } from 'lucide-react';
import { useToast } from '@/components/ui/Toast';
import { addRecentlyUsed, type Template } from './recently-used';

interface Props {
  template: Template;
}

export function TemplateActions({ template }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(template.prompt);
      setCopied(true);
      toast.success('Đã copy prompt vào clipboard');
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error('Không thể copy — vui lòng copy thủ công');
    }
  }

  function use() {
    // Record this template in the user's recent-use list (cross-page
    // shared via localStorage). Redirect into the enhance workspace with
    // the prompt pre-filled.
    addRecentlyUsed(template.id);
    router.push(`/?example=${encodeURIComponent(template.prompt)}&autorun=1`);
  }

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={copy}
        className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-3 py-1.5 text-xs font-medium hover:bg-secondary"
      >
        {copied ? (
          <Check className="h-3 w-3 text-emerald-500" />
        ) : (
          <Copy className="h-3 w-3 text-muted-foreground" />
        )}
        {copied ? 'Đã copy' : 'Copy prompt'}
      </button>
      <button
        type="button"
        onClick={use}
        className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
      >
        <Sparkles className="h-3 w-3" />
        Dùng template
        <ArrowRight className="h-3 w-3" />
      </button>
    </div>
  );
}
