import Link from 'next/link';
import type { Metadata } from 'next';

import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { enquiry } from '@/lib/programmes';
import { previewsEnabled } from '@/lib/preview';
import { authConfig } from '@/lib/auth/config';

import {
  AuthForm,
  AuthShell,
  EmailField,
  PasswordField,
  SocialAuth,
} from '@/components/auth-form';

import {
  signIn,
  signOut,
} from '@/app/auth/actions';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Account login',
  robots: { index: false, follow: false },
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  const config = authConfig();

  if (config) {
    const { notice } = await searchParams;

    return (
      <AuthShell
        title="ACCOUNT LOGIN."
        description="Sign in to your Hacktivist Haven account. Your verified role determines which workspace you can access."
        notice={notice}
      >

        {config.signup && <SocialAuth />}

        <AuthForm action={signIn} submit="SIGN IN →">
          <EmailField />
          <PasswordField />
        </AuthForm>

        <div className="auth-links">
          <Link href="/forgot-password">
            Forgot your password?
          </Link>

          {config.signup && (
            <Link href="/register">
              Create an account
            </Link>
          )}
        </div>

        {(notice === 'logout-failed' ||
          notice === 'reset-warning') && (
          <form action={signOut}>
            <button
              className="btn secondary"
              type="submit"
            >
              RETRY SIGN OUT
            </button>
          </form>
        )}

        <p className="auth-small">
          Tutor, administrator, student and guardian access
          use the same secure sign-in. Roles cannot be
          selected during login.
        </p>

      </AuthShell>
    );
  }

  const preview = previewsEnabled();

  return (
    <>
      <Header preview={preview} />

      <main id="main-content" className="login-main grid-bg">
        <div className="wrap">
          <section className="login-card">

            <p className="eyebrow">ACCOUNT ACCESS</p>

            <h1>
              STUDENT
              <br />
              <span className="outline">LOGIN.</span>
            </h1>

            <p>
              Account registration and sign-in are not
              active yet. The Hacktivist Haven database
              and authentication setup still require
              verification.
            </p>

            <p>
              Do not enter passwords, payment receipts
              or personal details into a development
              preview.
            </p>

            <div className="actions">

              <Link className="btn secondary" href="/">
                BACK TO WEBSITE
              </Link>

              <a
                className="btn primary"
                href={enquiry('Account access enquiry')}
              >
                CONTACT HH ↗
              </a>

            </div>

            {preview && (
              <p style={{ marginTop: 24 }}>
                <Link
                  href="/preview/student"
                  className="btn secondary"
                >
                  VIEW STUDENT DASHBOARD PREVIEW →
                </Link>
              </p>
            )}

          </section>
        </div>
      </main>

      <Footer />
    </>
  );
}
