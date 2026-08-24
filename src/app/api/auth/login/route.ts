import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

// A plain Route Handler (not a Server Action) so the login <form> submits via a
// real browser navigation instead of Next's client-side fetch-based form-action
// interception. That matters because a fetch-based submission resolves the
// button click before the network round-trip (and its Set-Cookie) completes,
// so anything that navigates immediately after the click can race ahead of
// the session cookie being set and land unauthenticated. A real form POST is a
// single browser-level navigation that redirect() can chain through, so the
// click doesn't "finish" until the destination page — with cookies applied —
// has loaded.
export async function POST(request: Request) {
  const formData = await request.formData();
  const email = String(formData.get('email'));
  const password = String(formData.get('password'));

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    return NextResponse.redirect(new URL(`/login?error=${encodeURIComponent(error.message)}`, request.url), 303);
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user!.id).single();

  const destination = profile?.role === 'workshop_manager' ? '/dashboard/inspections' : '/shopfloor/scan';
  return NextResponse.redirect(new URL(destination, request.url), 303);
}
