import Link from 'next/link';

export function Footer() {
  return (
    <footer className="border-t border-border/40">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-8 text-sm text-muted-foreground sm:flex-row">
        <div>© {new Date().getFullYear()} Prompt Optimizer · Làm với ☕ và AI</div>
        <div className="flex gap-4">
          <Link href="#features" className="hover:text-foreground">Tính năng</Link>
          <Link href="#how" className="hover:text-foreground">Cách hoạt động</Link>
          <a
            href="https://github.com"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-foreground"
          >
            GitHub
          </a>
        </div>
      </div>
    </footer>
  );
}
