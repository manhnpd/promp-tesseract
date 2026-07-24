'use client';

import nextDynamic from 'next/dynamic';

/**
 * Client-only lazy boundary for the "Create new team" form.
 *
 * CreateTeamForm is 96 lines — uses `useT`, `useRouter`, `useToast`,
 * the Card primitive and a couple of lucide-react icons. It's mounted
 * on /teams above the user's team list. The team list renders from
 * the server, so lifting the form into its own chunk means a cold visit
 * only fetches the form bundle when the user actually clicks the
 * collapsed "Tạo team mới" button to expand it.
 *
 * The wrapping page declares `export const dynamic = 'force-dynamic'`;
 * since this is a `'use client'` file, there's no shadow trap with the
 * page's `next/dynamic` import name even if both lived here.
 */
const CreateTeamForm = nextDynamic(
  () =>
    import('@/components/teams/CreateTeamForm').then(
      (m) => m.CreateTeamForm,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="inline-flex h-11 w-full animate-pulse items-center rounded-2xl bg-primary/10 sm:w-64" />
    ),
  },
);

export function CreateTeamFormLazy() {
  return <CreateTeamForm />;
}
