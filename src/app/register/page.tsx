import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { authConfig } from '@/lib/auth/config';

import {
  AuthForm,
  AuthShell,
  EmailField,
  PasswordField,
} from '@/components/auth-form';

import { signUp } from '@/app/auth/actions';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Registration',
  robots: { index: false, follow: false },
};

export default async function Register({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  if (!authConfig()?.signup) {
    notFound();
  }

  return (
    <AuthShell
      title="CREATE ACCOUNT."
      description="Adult learners can request a learner account. Guardian and staff access are assigned separately by Hacktivist Haven after verification."
      notice={(await searchParams).notice}
    >

      <AuthForm
        action={signUp}
        submit="CREATE ACCOUNT →"
      >
        <EmailField />
        <PasswordField fresh />
        <PasswordField fresh confirm />

        <p className="auth-small">
          Use at least 12 characters; maximum 72 UTF-8
          bytes. Do not reuse a password.
        </p>

        <label className="auth-check">
          <input
            type="checkbox"
            name="adult"
            value="yes"
            required
          />
          I am at least 18 years old and creating
          my own account.
        </label>
      </AuthForm>

      <p className="auth-small">
        Kids must not register directly. A guardian
        should contact HH to arrange authorised access.
        Student eligibility and any purchases are
        verified separately.
      </p>

      <div className="auth-links">
        <Link href="/login">
          Already have an account? Sign in
        </Link>
      </div>

    </AuthShell>
  );
}
