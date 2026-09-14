'use client';

import { useState, useTransition } from 'react';

// For classic <form method="POST"> submissions (a real browser navigation,
// not a Server Action), where useFormStatus doesn't apply. These forms
// always end in a full navigation on both success and failure, so a
// disabled state that never resets is correct — the page is about to be
// replaced either way.
//
// The disable must go through startTransition, not a plain setState: a
// submit button that becomes `disabled` synchronously inside its own click
// handler can suppress the browser's native form submission entirely (the
// disable can land before the browser dispatches the submit as the click's
// default action). startTransition defers the re-render to a later, lower
// priority update, so the browser's own submission proceeds first.
export function PostSubmitButton({
  children,
  pendingLabel,
  className,
}: {
  children: React.ReactNode;
  pendingLabel: string;
  className?: string;
}) {
  const [pending, setPending] = useState(false);
  const [, startTransition] = useTransition();
  return (
    <button
      type="submit"
      disabled={pending}
      onClick={() => startTransition(() => setPending(true))}
      className={className}
      aria-busy={pending}
    >
      {pending ? pendingLabel : children}
    </button>
  );
}
