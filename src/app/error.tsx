'use client';

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mx-auto mt-20 flex max-w-sm flex-col gap-3 p-4 text-center">
      <h1 className="text-xl font-semibold">Something went wrong</h1>
      <p className="text-sm text-gray-600">
        That action couldn&apos;t be completed. Nothing was saved. Try again, or go back and check your input.
      </p>
      <button onClick={reset} className="bg-black p-2 text-white">
        Try again
      </button>
    </main>
  );
}
