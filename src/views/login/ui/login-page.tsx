import { LoginForm } from '@/features/auth';

export function LoginPage({ denied }: { denied: boolean }) {
  return (
    <main>
      <h1>GDG 부산 편집실</h1>
      <LoginForm denied={denied} />
    </main>
  );
}
