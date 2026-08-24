import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { logout } from '@/lib/actions/auth';
import { SubmitButton } from '@/components/SubmitButton';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user!.id).single();

  if (profile?.role !== 'workshop_manager') redirect('/login');

  return (
    <div>
      <header className="flex justify-between border-b p-4">
        <span className="font-semibold">YouGo Workshop Dashboard</span>
        <form action={logout}>
          <SubmitButton pendingLabel="Logging out…">Log out</SubmitButton>
        </form>
      </header>
      <main className="p-4">{children}</main>
    </div>
  );
}
