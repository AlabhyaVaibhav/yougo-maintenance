import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { logout } from '@/lib/actions/auth';

export default async function ShopfloorLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user!.id).single();

  if (profile?.role !== 'intake_inspector' && profile?.role !== 'technician') redirect('/login');

  return (
    <div>
      <header className="flex justify-between border-b p-4">
        <span className="font-semibold">YouGo Workshop</span>
        <form action={logout}>
          <button type="submit">Log out</button>
        </form>
      </header>
      <main className="p-4">{children}</main>
    </div>
  );
}
