'use client';

import { useFormStatus } from 'react-dom';

// For forms whose action is a Server Action. useFormStatus tracks the real
// pending lifecycle (true on submit, false when the action resolves) even
// when the action just revalidates in place instead of navigating away —
// a manually-toggled boolean would stay stuck "pending" in that case.
export function SubmitButton({
  children,
  pendingLabel,
  className,
}: {
  children: React.ReactNode;
  pendingLabel: string;
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={className} aria-busy={pending}>
      {pending ? pendingLabel : children}
    </button>
  );
}
