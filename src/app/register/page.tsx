import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { authConfig } from '@/lib/auth/config';

import {
  AuthForm,
  AuthShell,
  EmailField,
  PasswordField,
  SocialAuth,
} from '@/components/auth-form';

import { signUp } from '@/app/auth/actions';
import { guestCheckoutStatus } from '@/lib/billing/stripe-live';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Registration',
  robots: { index: false, follow: false },
};

export default async function Register({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; checkout?: string }>;
}) {
  if (!authConfig()?.signup) {
    notFound();
  }

  const query=await searchParams;
  const paymentStatus=query.checkout?await guestCheckoutStatus(query.checkout):null;
  return (
    <AuthShell
      title="CREATE ACCOUNT."
      description="Use the same email as your Stripe payment or an existing HH-approved invitation. Parents and guardians create their own account for Kids."
      notice={query.notice}
    >

      {paymentStatus==='PAID'&&<p role="status">Payment confirmed. Create your account using the email entered in Stripe.</p>}
      {paymentStatus&&paymentStatus!=='PAID'&&<p role="status">Waiting for payment confirmation. Refresh this page shortly; do not pay again.</p>}
      <p className="auth-small">New learner? <Link href="/#programmes">Choose a plan and pay first.</Link></p>
      <SocialAuth registration />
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
        Children must not register directly. A parent or guardian registers using their payment email. Staff will confirm class placement.
      </p>

      <div className="auth-links">
        <Link href="/login">
          Already have an account? Sign in
        </Link>
      </div>

    </AuthShell>
  );
}
