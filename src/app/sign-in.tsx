import { router, useLocalSearchParams } from 'expo-router';
import { Eye, EyeOff, LogIn, Mail, UserPlus } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { Button, Screen } from '@/components';
import { resendConfirmation, sendPasswordReset, signInWithPassword, signUpWithPassword, type AuthResult } from '@/services/auth';
import { useSignInLockStore } from '@/state/signInLockStore';
import { syncUsername } from '@/state/usernameStore';
import { isValidEmail, suggestEmail } from '@/shared/auth/email';
import { lockRemainingS, triesLeft } from '@/shared/auth/signInLock';
import { PASSWORD_MIN_LENGTH, SIGNIN_LOCK_S } from '@/shared/config';
import { strings } from '@/strings';
import { makeStyles, MIN_TOUCH_TARGET, radii, spacing, useTheme } from '@/theme';

const ICON_SIZE = spacing.md + spacing.xs;
const TICK_MS = 1000;

// Supabase's answer in plain words where one is known, else its own message
function authMessage(result: AuthResult & { ok: false }): string {
  switch (result.code) {
    case 'email_not_confirmed':
      return strings.signIn.notConfirmed;
    case 'email_address_invalid':
      return strings.signIn.invalidEmail;
    case 'over_email_send_rate_limit':
      return strings.signIn.emailLimit;
    case 'over_request_rate_limit':
      return strings.signIn.serverLimit;
    default:
      return result.message;
  }
}

type Mode = 'signIn' | 'signUp';

// Sign in, or create an account with an email and a password (open sign-up, 2026-10-05). ST2-A: no
// notes above the form, the password can be shown, a new password is typed twice, and a reset link
// can be sent. AU1: opened by the account gate (gate=1) it has no way back, and signing in opens the
// app; opened from the introduction it returns there.
// 2026-12-01 (owner): the email's format is checked (with a fix for common misspellings such as
// gmial.com), a new account works only after its confirmation email is opened (Supabase), and 5
// wrong passwords in a row make Sign in wait 1 minute (src/shared/auth/signInLock.ts).
export default function SignInScreen() {
  const styles = useStyles();
  const gated = useLocalSearchParams<{ gate?: string }>().gate === '1';
  const done = () => (gated ? router.replace('/') : router.back());
  const { colors, typography } = useTheme();
  const [mode, setMode] = useState<Mode>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // The email was left or submitted, so a badly formed one is pointed out
  const [emailTouched, setEmailTouched] = useState(false);
  // The address that still needs its confirmation email opened; offers to send it again
  const [unconfirmed, setUnconfirmed] = useState<string | null>(null);
  const lock = useSignInLockStore();
  const [now, setNow] = useState(() => Date.now());
  const lockLeftS = mode === 'signIn' ? lockRemainingS(lock, now) : 0;

  // The cooldown counts down each second while it runs
  useEffect(() => {
    if (lock.lockedUntilMs === null) return undefined;
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, [lock.lockedUntilMs]);

  const emailOk = isValidEmail(email);
  const suggestion = suggestEmail(email);
  const showEmailError = emailTouched && email.trim().length > 0 && !emailOk;
  const mismatch = mode === 'signUp' && confirm.length > 0 && confirm !== password;
  const canSubmit =
    emailOk &&
    !busy &&
    lockLeftS === 0 &&
    (mode === 'signIn' ? password.length > 0 : password.length >= PASSWORD_MIN_LENGTH && confirm === password);

  const submit = async () => {
    setEmailTouched(true);
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    setUnconfirmed(null);
    if (mode === 'signUp') {
      const result = await signUpWithPassword(email, password);
      setBusy(false);
      if (!result.ok) return setError(authMessage(result));
      if (result.confirm) {
        setMode('signIn');
        setPassword('');
        setConfirm('');
        setUnconfirmed(email);
        return setNotice(strings.signIn.checkEmail);
      }
      await syncUsername();
      return done();
    }
    const result = await signInWithPassword(email, password);
    setBusy(false);
    if (!result.ok) {
      if (result.code === 'invalid_credentials') {
        const at = Date.now();
        lock.wrongPassword(at);
        setNow(at);
        const next = useSignInLockStore.getState();
        return setError(
          lockRemainingS(next, at) > 0 ? strings.signIn.locked(SIGNIN_LOCK_S) : strings.signIn.wrongPassword(triesLeft(next), SIGNIN_LOCK_S),
        );
      }
      if (result.code === 'email_not_confirmed') setUnconfirmed(email);
      return setError(authMessage(result));
    }
    lock.clear();
    await syncUsername();
    done();
  };

  const forgot = async () => {
    setNotice(null);
    setUnconfirmed(null);
    if (email.trim().length === 0) return setError(strings.signIn.forgotNeedsEmail);
    if (!emailOk) {
      setEmailTouched(true);
      return setError(null);
    }
    setBusy(true);
    setError(null);
    const result = await sendPasswordReset(email);
    setBusy(false);
    if (!result.ok) return setError(authMessage(result));
    setNotice(strings.signIn.resetSent);
  };

  const resend = async () => {
    if (!unconfirmed) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const result = await resendConfirmation(unconfirmed);
    setBusy(false);
    if (!result.ok) return setError(authMessage(result));
    setNotice(strings.signIn.confirmResent);
  };

  const field = { ...typography.bodyLg, color: colors.textPrimary };

  return (
    <Screen title={mode === 'signIn' ? strings.signIn.title : strings.signIn.createTitle} noBack={gated}>
      <View style={styles.form}>
        <View style={styles.input}>
          <Mail color={colors.textSecondary} size={ICON_SIZE} />
          <TextInput
            style={[field, styles.grow]}
            value={email}
            onChangeText={setEmail}
            onBlur={() => setEmailTouched(true)}
            placeholder={strings.signIn.email}
            placeholderTextColor={colors.textTertiary}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            textContentType="emailAddress"
            accessibilityLabel={strings.signIn.email}
          />
        </View>
        {suggestion ? (
          <Pressable
            style={styles.forgot}
            onPress={() => setEmail(suggestion)}
            accessibilityRole="button"
            accessibilityLabel={strings.signIn.useSuggestion(suggestion)}
          >
            <Text style={[typography.labelLg, styles.linkText]}>{strings.signIn.didYouMean(suggestion)}</Text>
          </Pressable>
        ) : showEmailError ? (
          <Text style={[typography.bodySm, styles.error]}>{strings.signIn.invalidEmail}</Text>
        ) : null}
        <PasswordField
          value={password}
          onChangeText={setPassword}
          placeholder={mode === 'signUp' ? strings.signIn.newPassword(PASSWORD_MIN_LENGTH) : strings.signIn.password}
          label={strings.signIn.password}
          newPassword={mode === 'signUp'}
          onSubmitEditing={mode === 'signIn' ? submit : undefined}
        />
        {mode === 'signUp' ? (
          <PasswordField
            value={confirm}
            onChangeText={setConfirm}
            placeholder={strings.signIn.confirmPassword}
            label={strings.signIn.confirmPassword}
            newPassword
            onSubmitEditing={submit}
          />
        ) : null}
        {mismatch ? <Text style={[typography.bodySm, styles.error]}>{strings.signIn.mismatch}</Text> : null}
        {error ? <Text style={[typography.bodySm, styles.error]}>{error}</Text> : null}
        {notice ? <Text style={[typography.bodySm, styles.notice]}>{notice}</Text> : null}
        {unconfirmed && mode === 'signIn' ? (
          <Pressable style={styles.forgot} onPress={resend} disabled={busy} accessibilityRole="button">
            <Text style={[typography.labelLg, styles.linkText]}>{strings.signIn.resendConfirm}</Text>
          </Pressable>
        ) : null}
        {mode === 'signIn' ? (
          <Pressable style={styles.forgot} onPress={forgot} disabled={busy} accessibilityRole="button">
            <Text style={[typography.labelLg, styles.linkText]}>{strings.signIn.forgot}</Text>
          </Pressable>
        ) : null}
        <Button
          label={
            busy
              ? strings.signIn.submitting
              : lockLeftS > 0
                ? strings.signIn.waitS(lockLeftS)
                : mode === 'signIn'
                  ? strings.signIn.submit
                  : strings.signIn.create
          }
          leadingIcon={mode === 'signIn' ? LogIn : UserPlus}
          onPress={submit}
          disabled={!canSubmit}
        />
        <Pressable
          style={styles.link}
          onPress={() => {
            setMode(mode === 'signIn' ? 'signUp' : 'signIn');
            // Each form starts empty: a sign-in password never becomes the new account's password
            setEmail('');
            setPassword('');
            setConfirm('');
            setError(null);
            setNotice(null);
            setEmailTouched(false);
            setUnconfirmed(null);
          }}
          accessibilityRole="button"
        >
          <Text style={[typography.labelLg, styles.linkText]}>{mode === 'signIn' ? strings.signIn.toCreate : strings.signIn.toSignIn}</Text>
        </Pressable>
      </View>
    </Screen>
  );
}

// A password box with an eye button that shows or hides what was typed
function PasswordField({
  value,
  onChangeText,
  placeholder,
  label,
  newPassword,
  onSubmitEditing,
}: {
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
  label: string;
  newPassword: boolean;
  onSubmitEditing?: () => void;
}) {
  const styles = useStyles();
  const { colors, typography } = useTheme();
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <View style={styles.input}>
      <TextInput
        style={[{ ...typography.bodyLg, color: colors.textPrimary }, styles.grow]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textTertiary}
        autoCapitalize="none"
        autoCorrect={false}
        secureTextEntry={!visible}
        textContentType={newPassword ? 'newPassword' : 'password'}
        accessibilityLabel={label}
        onSubmitEditing={onSubmitEditing}
      />
      <Pressable
        style={styles.eye}
        onPress={() => setVisible(!visible)}
        accessibilityRole="button"
        accessibilityLabel={visible ? strings.signIn.hidePassword : strings.signIn.showPassword}
      >
        <Icon color={colors.textSecondary} size={ICON_SIZE} />
      </Pressable>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  form: {
    gap: spacing.md,
  },
  input: {
    minHeight: MIN_TOUCH_TARGET + spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.outline,
    backgroundColor: colors.card,
  },
  grow: {
    flex: 1,
  },
  eye: {
    minWidth: MIN_TOUCH_TARGET,
    minHeight: MIN_TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -spacing.sm,
  },
  error: {
    color: colors.danger,
  },
  notice: {
    color: colors.success,
  },
  forgot: {
    minHeight: MIN_TOUCH_TARGET,
    alignSelf: 'flex-end',
    justifyContent: 'center',
  },
  link: {
    minHeight: MIN_TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkText: {
    color: colors.primary,
  },
}));
