'use client';

import { useState, useMemo } from 'react';
import { Search, Filter } from 'lucide-react';
import { Card } from '@/components/enhance/Select';
import { RelativeTime } from '@/components/ui/RelativeTime';
import type { AdminUserRow } from '@/lib/admin-queries';

interface Props {
  users: AdminUserRow[];
}

export function UsersClient({ users }: Props) {
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<'newest' | 'oldest' | 'most-prompts' | 'most-views'>('newest');

  const filtered = useMemo(() => {
    let result = users;
    if (search) {
      const s = search.toLowerCase();
      result = result.filter(
        (u) => u.email.toLowerCase().includes(s) || (u.name?.toLowerCase().includes(s) ?? false),
      );
    }
    result = [...result].sort((a, b) => {
      if (sort === 'newest') return b.created_at.localeCompare(a.created_at);
      if (sort === 'oldest') return a.created_at.localeCompare(b.created_at);
      if (sort === 'most-prompts') return b.prompt_count - a.prompt_count;
      return b.total_views - a.total_views;
    });
    return result;
  }, [users, search, sort]);

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo email hoặc tên..."
            className="w-full rounded-lg border border-input bg-background py-2 pl-9 pr-3 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
        </div>
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-muted-foreground" />
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as typeof sort)}
            className="rounded-lg border border-input bg-background px-3 py-2 text-sm"
          >
            <option value="newest">Mới nhất</option>
            <option value="oldest">Cũ nhất</option>
            <option value="most-prompts">Nhiều prompts nhất</option>
            <option value="most-views">Nhiều views nhất</option>
          </select>
        </div>
        <span className="text-sm text-muted-foreground">
          {filtered.length} / {users.length} users
        </span>
      </div>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-secondary/40 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-2 text-left">Email</th>
                <th className="px-4 py-2 text-left">Tên</th>
                <th className="px-4 py-2 text-right">Tổng</th>
                <th className="px-4 py-2 text-right">Public</th>
                <th className="px-4 py-2 text-right">Private</th>
                <th className="px-4 py-2 text-right">Views</th>
                <th className="px-4 py-2 text-right">Đăng ký</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                    Không tìm thấy user nào.
                  </td>
                </tr>
              ) : (
                filtered.map((u) => (
                  <tr key={u.id} className="border-t border-border/40 hover:bg-secondary/30">
                    <td className="px-4 py-2 font-mono text-xs">{u.email}</td>
                    <td className="px-4 py-2">{u.name ?? '—'}</td>
                    <td className="px-4 py-2 text-right font-medium">{u.prompt_count}</td>
                    <td className="px-4 py-2 text-right text-emerald-600 dark:text-emerald-400">
                      {u.public_count}
                    </td>
                    <td className="px-4 py-2 text-right text-amber-600 dark:text-amber-400">
                      {u.private_count}
                    </td>
                    <td className="px-4 py-2 text-right">{u.total_views}</td>
                    <td className="px-4 py-2 text-right text-xs text-muted-foreground">
                      <RelativeTime from={u.created_at} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
