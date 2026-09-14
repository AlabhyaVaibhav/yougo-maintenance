import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isValidTaskStatusTransition, type TaskStatus } from '@/lib/domain/jobCard';

// A plain Route Handler (not a Server Action), same reasoning as
// /api/auth/login: a Server Action form is intercepted client-side via
// fetch(), so a click on its submit button resolves before the network
// round trip completes. When nothing downstream waits on that (e.g. a
// second browser context reloading a page that depends on this status
// change), it can read stale data because the update hasn't committed yet.
// A classic <form method="POST"> is a single real navigation that this
// redirect() chains through, so the click doesn't "finish" until the
// update has actually been applied.
//
// Server Actions get CSRF protection for free (Next.js checks Origin vs
// Host). A Route Handler doesn't, so — exactly as with /api/auth/login —
// we check it explicitly here too, since this endpoint mutates data.
export async function POST(request: Request) {
  const origin = request.headers.get('origin');
  const host = request.headers.get('host');
  if (!origin || new URL(origin).host !== host) {
    return NextResponse.json({ error: 'Invalid origin' }, { status: 403 });
  }

  const formData = await request.formData();
  const taskId = String(formData.get('taskId'));
  const currentStatus = String(formData.get('currentStatus')) as TaskStatus;
  const newStatus = String(formData.get('newStatus')) as TaskStatus;

  if (!isValidTaskStatusTransition(currentStatus, newStatus)) {
    return NextResponse.json({ error: `Cannot move task from ${currentStatus} to ${newStatus}` }, { status: 400 });
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc('update_own_task_status', {
    p_task_id: taskId,
    p_status: newStatus,
  });
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.redirect(new URL('/shopfloor/my-tasks', request.url), 303);
}
