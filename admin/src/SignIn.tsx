import type { SupabaseClient } from '@supabase/supabase-js';
import { useState } from 'react';

import { strings } from '@/strings';

import { Icon } from './Icon';
import { SecretInput } from './SecretInput';

const text = strings.adminConsole;

// The admin account's email and password (D4: one account, made in Supabase; admin/README.md)
// notice: why the console signed out (2026-11-22: after ADMIN_IDLE_SIGNOUT_MIN without activity)
export function SignIn({ client, notice = null }: { client: SupabaseClient; notice?: string | null }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  // 2026-12-01 (owner): a reset link to the admin email. The link opens this console; the two-factor
  // code is still asked before a new password can be set. The console's address must be in Supabase's
  // Redirect URLs (admin/README.md).
  async function forgot() {
    setSent(false);
    if (email.trim().length === 0) return setError(text.signIn.forgotNeedsEmail);
    setBusy(true);
    setError(null);
    try {
      const redirectTo = `${window.location.origin}${window.location.pathname}`;
      const { error: refused } = await client.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo });
      if (refused) setError(refused.code === 'over_email_send_rate_limit' ? text.signIn.emailLimit : text.failed(refused.message));
      else setSent(true);
    } catch {
      setError(text.offline);
    }
    setBusy(false);
  }

  async function signIn() {
    setSent(false);
    setBusy(true);
    setError(null);
    try {
      const { error: refused } = await client.auth.signInWithPassword({ email: email.trim(), password });
      if (refused) {
        if (refused.code === 'invalid_credentials') setError(text.signIn.wrong);
        else if (refused.name === 'AuthRetryableFetchError') setError(text.offline);
        else setError(text.failed(refused.message));
      }
    } catch {
      setError(text.offline);
    }
    setBusy(false);
  }

  return (
    <main className="signin-page">
      <div className="signin">
        <div className="signin-brand">
          <span className="logo large">
            <Icon name="vehicle" size={28} />
          </span>
          <h1>{text.title}</h1>
          <p className="muted">{text.signIn.place}</p>
        </div>
        <form
          className="card form-card"
          onSubmit={(event) => {
            event.preventDefault();
            void signIn();
          }}>
          <div>
            <h2>{text.signIn.heading}</h2>
            <p className="muted">{text.signIn.body}</p>
          </div>
          {notice && !error && (
            <p className="notice warning" role="status">
              <Icon name="info" />
              {notice}
            </p>
          )}
          {error && (
            <p className="notice error" role="alert">
              <Icon name="error" />
              {error}
            </p>
          )}
          {sent && !error && (
            <p className="notice ok" role="status">
              <Icon name="info" />
              {text.signIn.resetSent}
            </p>
          )}
          <div className="field">
            <label htmlFor="email">{text.signIn.email}</label>
            <input id="email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="password">{text.signIn.password}</label>
            <SecretInput
              id="password"
              autoComplete="current-password"
              required
              value={password}
              showLabel={text.signIn.showPassword}
              hideLabel={text.signIn.hidePassword}
              onChange={(event) => setPassword(event.target.value)}
            />
          </div>
          <button type="submit" className="button primary block" disabled={busy}>
            {busy ? text.signIn.busy : text.signIn.submit}
          </button>
          <button type="button" className="button text block" disabled={busy} onClick={() => void forgot()}>
            {text.signIn.forgot}
          </button>
        </form>
      </div>
    </main>
  );
}
