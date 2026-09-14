import { PostSubmitButton } from '@/components/PostSubmitButton';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return (
    <main className="mx-auto mt-20 max-w-sm p-4">
      <h1 className="mb-4 text-xl font-semibold">YouGo Workshop Login</h1>
      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}
      <form method="POST" action="/api/auth/login" className="flex flex-col gap-3">
        <input name="email" type="email" placeholder="Email" required className="border p-2" />
        <input name="password" type="password" placeholder="Password" required className="border p-2" />
        <PostSubmitButton pendingLabel="Logging in…" className="bg-black p-2 text-white">
          Log in
        </PostSubmitButton>
      </form>
    </main>
  );
}
