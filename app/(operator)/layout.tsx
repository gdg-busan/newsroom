import type { ReactNode } from 'react';
import { AuthGate } from '@/features/auth';
import { AppHeader } from '@/widgets/app-header';

export default function OperatorLayout({ children }: { children: ReactNode }) {
  return (
    <AuthGate>
      <AppHeader />
      <main className="px-4 py-10 sm:px-10">{children}</main>
    </AuthGate>
  );
}
