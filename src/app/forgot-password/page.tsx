import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { authConfig } from '@/lib/auth/config';

import {
  AuthForm,
  AuthShell,
  EmailField,
} from '@/components/auth-form';

import { requestReset } from '@/app/auth/actions';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Password recovery',
  robots: { index: false, follow: false },
};

export default async function ForgotPassword({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  if (!authConfig()) notFound();

  return (
    <AuthShell
      title="RESET ACCESS."
      description="Enter the email you registered with. Open any recovery link in the same browser."
      notice={(await searchParams).notice}
    >

      <AuthForm
        action={requestReset}
        submit="REQUEST RESET LINK →"
      >
        <EmailField />
      </AuthForm>

      <div className="auth-links">
        <Link href="/login">Back to sign in</Link>
      </div>

    </AuthShell>
  );
}
