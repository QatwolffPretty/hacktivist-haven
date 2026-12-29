import Link from 'next/link';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { startSocialAuth } from '@/app/auth/oauth-actions';
import { SubmitButton } from '@/components/submit-button';

const messages: Record<string, string> = {
  oauth: 'Social sign-in could not be started. Try again or use your registered email and password.',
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

export function SocialAuth({ registration = false }: { registration?: boolean }) {
  return (
    <div style={{marginBlock: '1.5rem'}}>
      <form className="auth-form" action={startSocialAuth}>
        <input type="hidden" name="intent" value={registration ? 'register' : 'login'} />
        <p className="auth-small">Use the same verified email as your existing HH account, Stripe payment or approved invitation. Social sign-in does not grant programme access by itself.</p>
        <label className="auth-check">
          <input type="checkbox" name="adult" value="yes" required />
          I am at least 18 years old and using my own account.
        </label>
        <p className="auth-small">By continuing, you acknowledge our <Link href="/privacy-policy">Privacy Policy</Link> and <Link href="/terms-of-service">Terms of Service</Link>.</p>
        <button className="btn secondary" name="provider" value="google" type="submit" style={{display:'flex',alignItems:'center',justifyContent:'center',gap:12,width:'100%',textTransform:'none'}}>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 48 48"><path fill="#4285F4" d="M46.1 24.5c0-1.5-.1-3-.4-4.5H24v8.5h12.4a10.6 10.6 0 0 1-4.6 7l7 5.4c4.1-3.8 7.3-9.4 7.3-16.4Z"/><path fill="#34A853" d="M24 46c6.2 0 11.4-2 15.2-5.5l-7-5.4c-2 1.4-4.6 2.3-8.2 2.3-6.1 0-11.2-4.1-13-9.7l-7.2 5.6A23 23 0 0 0 24 46Z"/><path fill="#FBBC05" d="M11 27.7a14 14 0 0 1 0-8.9l-7.2-5.6a23 23 0 0 0 0 20.1Z"/><path fill="#EA4335" d="M24 10c3.4 0 6.4 1.2 8.8 3.5l6.3-6.3A23 23 0 0 0 3.8 13.2l7.2 5.6A13.7 13.7 0 0 1 24 10Z"/></svg>
          Continue with Google
        </button>
        <button className="btn secondary" name="provider" value="github" type="submit" style={{display:'flex',alignItems:'center',justifyContent:'center',gap:12,width:'100%',textTransform:'none'}}>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M12 .75a11.25 11.25 0 0 0-3.56 21.92c.56.1.77-.24.77-.54v-2.1c-3.13.68-3.79-1.33-3.79-1.33-.51-1.3-1.25-1.65-1.25-1.65-1.02-.7.08-.68.08-.68 1.13.08 1.73 1.16 1.73 1.16 1 1.72 2.63 1.22 3.27.93.1-.73.39-1.22.71-1.5-2.5-.29-5.13-1.25-5.13-5.56 0-1.23.44-2.23 1.16-3.02-.12-.29-.5-1.43.11-2.98 0 0 .95-.3 3.1 1.15a10.8 10.8 0 0 1 5.64 0c2.15-1.46 3.1-1.15 3.1-1.15.61 1.55.23 2.69.11 2.98.72.79 1.16 1.79 1.16 3.02 0 4.32-2.63 5.27-5.14 5.55.4.35.76 1.03.76 2.08v3.1c0 .3.2.65.77.54A11.25 11.25 0 0 0 12 .75Z"/></svg>
          Continue with GitHub
        </button>
      </form>
      <p className="auth-small" style={{textAlign:'center',borderTop:'1px solid currentColor',paddingTop:12,marginTop:20}}>OR CONTINUE WITH EMAIL</p>
    </div>
  );
}
