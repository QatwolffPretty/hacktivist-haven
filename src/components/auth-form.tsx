import Link from 'next/link';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { SubmitButton } from '@/components/submit-button';

const messages: Record<string, string> = {
  invalid: 'Unable to continue. Check your details and try again.',
  disabled: 'Account access is currently unavailable. Contact Hacktivist Haven.',
  email: 'If the account is eligible, follow the instructions sent to your email. Check your spam folder or contact HH if no message arrives.',
  link: 'This link could not be verified. Request a new link and open it in the same browser.',
  reset: 'Your password was updated. Sign in with your new password.',
  'reset-warning': 'Password updated, but sign-out could not be confirmed. Sign out again and contact HH if the problem persists.',
  logout: 'You have been signed out.',
  'logout-failed': 'We could not confirm sign-out. Try again, or close this browser session.',
  forbidden: 'Your account cannot access this portal. Contact Hacktivist Haven.',
  unavailable: 'The account service is temporarily unavailable. Please try again later.',
};

export function AuthShell({
  title,
  description,
  notice,
  children,
}: {
  title: string;
  description: string;
  notice?: string;
  children: React.ReactNode;
}) {
  const message =
    notice && Object.hasOwn(messages, notice)
      ? messages[notice]
      : undefined;

  return (
    <>
      <Header />

      <main id="main-content" className="login-main grid-bg">
        <div className="wrap">
          <section className="login-card auth-card">

            <p className="eyebrow">
              HACKTIVIST HAVEN / ACCOUNT ACCESS
            </p>

            <h1>{title}</h1>
            <p>{description}</p>

            {message && (
              <p
                className="auth-notice"
                role="status"
                aria-live="polite"
              >
                {message}
              </p>
            )}

            {children}

            <Link className="auth-home" href="/">
              ← PUBLIC WEBSITE
            </Link>

          </section>
        </div>
      </main>

      <Footer />
    </>
  );
}

export function EmailField() {
  return (
    <label className="auth-field">
      Email address

      <input
        name="email"
        type="email"
        autoComplete="email"
        required
        maxLength={254}
        placeholder="you@example.com"
      />
    </label>
  );
}

export function PasswordField({
  fresh = false,
  confirm = false,
}: {
  fresh?: boolean;
  confirm?: boolean;
}) {
  return (
    <label className="auth-field">
      {confirm
        ? 'Confirm password'
        : fresh
          ? 'New password'
          : 'Password'}

      <input
        name={confirm ? 'confirm' : 'password'}
        type="password"
        required
        autoComplete={
          fresh ? 'new-password' : 'current-password'
        }
        minLength={fresh ? 12 : undefined}
        maxLength={fresh ? 72 : 256}
      />
    </label>
  );
}

export function AuthForm({
  action,
  children,
  submit,
}: {
  action: (form: FormData) => Promise<void>;
  children: React.ReactNode;
  submit: string;
}) {
  return (
    <form className="auth-form" action={action}>
      {children}
      <SubmitButton>{submit}</SubmitButton>
    </form>
  );
}
