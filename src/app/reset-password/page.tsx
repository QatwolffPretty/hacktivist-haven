import { notFound, redirect } from 'next/navigation';
import type { Metadata } from 'next';

import { authConfig } from '@/lib/auth/config';
import { createClient } from '@/lib/supabase/server';
import { validRecovery } from '@/lib/auth/recovery';

import {
  AuthForm,
  AuthShell,
  PasswordField,
} from '@/components/auth-form';

import { resetPassword } from '@/app/auth/actions';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Set new password',
  robots: { index: false, follow: false },
};

export default async function ResetPassword({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  if (!authConfig()) notFound();

  let verified = false;

  try {
    verified = await validRecovery(
      await createClient()
    );
  } catch {}

  if (!verified) {
    redirect('/forgot-password?notice=link');
  }

  return (
    <AuthShell
      title="NEW PASSWORD."
      description="Your recovery link is verified. Choose a new password for your own account."
      notice={(await searchParams).notice}
    >

      <AuthForm
        action={resetPassword}
        submit="UPDATE PASSWORD →"
      >
        <PasswordField fresh />
        <PasswordField fresh confirm />

        <p className="auth-small">
          Choose at least 12 characters and no more
          than 72 UTF-8 bytes.
        </p>
      </AuthForm>

    </AuthShell>
  );
}
