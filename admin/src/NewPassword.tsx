import type { SupabaseClient } from '@supabase/supabase-js';
import { useState } from 'react';

import { PASSWORD_MIN_LENGTH } from '@/shared/config';
import { strings } from '@/strings';

import { Icon } from './Icon';
import { SecretInput } from './SecretInput';

const text = strings.adminConsole;
const t = text.newPassword;

// Admin password reset, last step (owner, 2026-12-01). The reset email's link signed this browser in;
// the two-factor code was asked first (TwoFactorGate), so the email alone cannot change the password.
// onDone: the console opens.
export function NewPassword({ client, onDone }: { client: SupabaseClient; onDone: () => void }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 2026-12-01: both boxes turn green when the confirmation matches and red when it does not, once
  // something is typed in the confirmation
  const match = confirm.length === 0 ? null : confirm === password ? 'match' : 'mismatch';

  async function save() {
    if (password.length < PASSWORD_MIN_LENGTH) return setError(t.tooShort(PASSWORD_MIN_LENGTH));
    if (password !== confirm) return setError(t.mismatch);
    setBusy(true);
    setError(null);
    try {
      const { error: refused } = await client.auth.updateUser({ password });
      setBusy(false);
      if (refused) {
        if (refused.code === 'same_password') setError(t.samePassword);
        else if (refused.code === 'weak_password') setError(t.weak(PASSWORD_MIN_LENGTH));
        else setError(text.failed(refused.message));
        return;
      }
      onDone();
    } catch {
      setBusy(false);
      setError(text.offline);
    }
  }

  return (
    <main className="signin-page">
      <div className="signin">
        <form
          className="card form-card"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}>
          <div>
            <h2>{t.heading}</h2>
            <p className="muted">{t.body(PASSWORD_MIN_LENGTH)}</p>
          </div>
          {error && (
            <p className="notice error" role="alert">
              <Icon name="error" />
              {error}
            </p>
          )}
          <div className="field">
            <label htmlFor="new-password">{t.password}</label>
            <SecretInput
              id="new-password"
              autoComplete="new-password"
              className={match ?? undefined}
              required
              minLength={PASSWORD_MIN_LENGTH}
              value={password}
              showLabel={text.signIn.showPassword}
              hideLabel={text.signIn.hidePassword}
              onChange={(event) => setPassword(event.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="confirm-password">{t.confirm}</label>
            <SecretInput
              id="confirm-password"
              autoComplete="new-password"
              className={match ?? undefined}
              aria-invalid={match === 'mismatch'}
              aria-describedby={match ? 'confirm-note' : undefined}
              required
              value={confirm}
              showLabel={text.signIn.showPassword}
              hideLabel={text.signIn.hidePassword}
              onChange={(event) => setConfirm(event.target.value)}
            />
            {match && (
              <p id="confirm-note" className={`field-note ${match}`} aria-live="polite">
                {match === 'match' ? t.matches : t.mismatch}
              </p>
            )}
          </div>
          <button type="submit" className="button primary block" disabled={busy}>
            {busy ? t.busy : t.submit}
          </button>
          <button type="button" className="button text block" onClick={() => void client.auth.signOut()}>
            {text.signOut}
          </button>
        </form>
      </div>
    </main>
  );
}
