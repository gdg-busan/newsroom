import type { ReactNode } from 'react';
import { AuthGate } from '@/features/auth';
import { AppHeader } from '@/widgets/app-header';

export default function OperatorLayout({ children }: { children: ReactNode }) {
  return (
    <AuthGate>
      <AppHeader />
      <main>{children}</main>
    </AuthGate>
  );
}
