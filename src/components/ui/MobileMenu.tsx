'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Menu, X } from 'lucide-react';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { AccountMenu } from '@/components/auth/AccountMenu';

const LINKS = [
  { href: '/', label: 'Trang chủ' },
  { href: '/gallery', label: 'Gallery' },
  { href: '/batch', label: 'Batch' },
  { href: '/prompts/image', label: 'Image' },
  { href: '/prompts/chain', label: 'Chain' },
  { href: '/for/marketers', label: 'Marketing' },
  { href: '/for/developers', label: 'Developers' },
  { href: '/about', label: 'About' },
];

export function MobileMenu() {
  const [open, setOpen] = useState(false);

  return (
    <div className="md:hidden">
      <button
        onClick={() => setOpen(!open)}
        aria-label="Menu"
        className="flex h-9 w-9 items-center justify-center rounded-md border border-border hover:bg-secondary"
      >
        {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
      </button>
      {open ? (
        <>
          <button
            className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm"
            aria-label="Close menu"
            onClick={() => setOpen(false)}
          />
          <nav className="fixed inset-y-0 right-0 z-50 w-72 overflow-y-auto bg-background p-4 shadow-2xl animate-fade-in">
            <div className="mb-6 flex items-center justify-between">
              <span className="font-semibold">Menu</span>
              <button
                onClick={() => setOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-md border border-border hover:bg-secondary"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mb-4 flex items-center gap-2">
              <ThemeToggle />
              <AccountMenu />
            </div>
            <ul className="flex flex-col gap-1 text-sm">
              {LINKS.map((l) => (
                <li key={l.href}>
                  <Link
                    href={l.href}
                    onClick={() => setOpen(false)}
                    className="block rounded-md px-3 py-2 hover:bg-secondary"
                  >
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </>
      ) : null}
    </div>
  );
}
