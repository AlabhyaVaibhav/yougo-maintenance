import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { ScanClient } from './ScanClient';

// Only intake_inspector can actually create an intake (enforced by RLS on the
// `intakes` table) — a technician who reaches this page would hit a raw RLS
// error on submit instead of a friendly message. The ShopfloorLayout allows
// both roles onto /shopfloor/*, so this page guards itself rather than
// relying only on the login redirect sending technicians elsewhere.
export default async function ScanPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user!.id).single();

  if (profile?.role !== 'intake_inspector') redirect('/shopfloor/my-tasks');

  return <ScanClient />;
}
