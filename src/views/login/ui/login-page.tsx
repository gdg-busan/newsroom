import { LoginForm } from '@/features/auth';

export function LoginPage({ denied }: { denied: boolean }) {
  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <div className="grid w-full max-w-sm gap-6 border-t border-line pt-8">
        <h1>GDG 부산 편집실</h1>
        <LoginForm denied={denied} />
      </div>
    </main>
  );
}
