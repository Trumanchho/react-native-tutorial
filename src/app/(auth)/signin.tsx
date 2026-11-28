import { useSignIn } from '@clerk/expo';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { AuthButton, AuthField, AuthMessage } from '@/components/auth/AuthField';
import { AuthShell } from '@/components/auth/AuthShell';
import { getClerkErrorMessage, validateEmail, validatePassword, validateVerificationCode } from '@/lib/auth-validation';
import { posthog } from '@/lib/posthog';

type SignInStep = 'credentials' | 'verification' | 'reset-code' | 'reset-password';
type VerificationFlow = 'mfa' | 'device-trust';
type FactorStrategy = 'email_code' | 'phone_code' | 'totp' | 'backup_code';

const factorPriority: FactorStrategy[] = ['email_code', 'phone_code', 'totp', 'backup_code'];

export default function SignInScreen() {
  const { signIn, fetchStatus } = useSignIn();
  const [step, setStep] = useState<SignInStep>('credentials');
  const [verificationFlow, setVerificationFlow] = useState<VerificationFlow>('mfa');
  const [factor, setFactor] = useState<FactorStrategy | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [newPasswordVisible, setNewPasswordVisible] = useState(false);
  const [emailError, setEmailError] = useState<string>();
  const [passwordError, setPasswordError] = useState<string>();
  const [codeError, setCodeError] = useState<string>();
  const [confirmPasswordError, setConfirmPasswordError] = useState<string>();
  const [message, setMessage] = useState('');
  const [resendSeconds, setResendSeconds] = useState(0);

  const availableFactors = useMemo(
    () => factorPriority.filter((strategy) =>
      signIn.supportedSecondFactors.some((supportedFactor) => supportedFactor.strategy === strategy),
    ),
    [signIn.supportedSecondFactors],
  );

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = setInterval(() => setResendSeconds((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => clearInterval(timer);
  }, [resendSeconds]);

  const completeSignIn = async () => {
    const { error } = await signIn.finalize();
    if (error) {
      setMessage(getClerkErrorMessage(error, 'We could not finish signing you in. Please try again.'));
      return;
    }
    posthog?.capture('sign_in_completed', {
      sign_in_flow: step,
      ...(factor ? { verification_factor: factor } : {}),
    });
    posthog?.logger.info('sign in completed', {
      sign_in_flow: step,
      ...(factor ? { verification_factor: factor } : {}),
    });
    router.replace('/(tabs)');
  };

  const chooseVerification = async (flow: VerificationFlow) => {
    const preferred = flow === 'device-trust'
      ? availableFactors.find((item) => item === 'email_code' || item === 'phone_code')
      : availableFactors[0];

    setVerificationFlow(flow);
    setFactor(preferred ?? null);
    setCode('');
    setCodeError(undefined);
    setStep('verification');

    if (!preferred) {
      setMessage(flow === 'device-trust'
        ? 'This sign-in needs a trusted-device check. Enable email or SMS verification for this account, then try again.'
        : 'Choose a verification method enabled for your account, or contact support for help signing in.');
      return;
    }

    await sendFactorCode(preferred);
  };

  const sendFactorCode = async (strategy: FactorStrategy) => {
    setMessage('');
    let error = null;
    if (strategy === 'email_code') {
      ({ error } = await signIn.mfa.sendEmailCode());
    } else if (strategy === 'phone_code') {
      ({ error } = await signIn.mfa.sendPhoneCode());
    }
    if (error) {
      setMessage(getClerkErrorMessage(error, 'We could not send a verification code. Please try again.'));
      return;
    }
    if (strategy === 'email_code' || strategy === 'phone_code') setResendSeconds(30);
  };

  const handleSignIn = async () => {
    setMessage('');
    const nextEmailError = validateEmail(email);
    const nextPasswordError = validatePassword(password);
    setEmailError(nextEmailError);
    setPasswordError(nextPasswordError);
    if (nextEmailError || nextPasswordError) return;

    const { error } = await signIn.password({ emailAddress: email.trim(), password });
    if (error) {
      setMessage(getClerkErrorMessage(error, 'We could not sign you in with those details. Please check them and try again.'));
      return;
    }

    if (signIn.status === 'complete') {
      await completeSignIn();
    } else if (signIn.status === 'needs_second_factor') {
      await chooseVerification('mfa');
    } else if (signIn.status === 'needs_client_trust') {
      await chooseVerification('device-trust');
    } else {
      setMessage('We need one more step to finish signing you in. Please try again or choose another sign-in method.');
    }
  };

  const handleVerify = async () => {
    setMessage('');
    const nextCodeError = factor === 'backup_code'
      ? (code.trim() ? undefined : 'Enter one of your backup codes.')
      : validateVerificationCode(code);
    setCodeError(nextCodeError);
    if (nextCodeError || !factor) return;

    let error = null;
    if (factor === 'email_code') {
      ({ error } = await signIn.mfa.verifyEmailCode({ code: code.trim() }));
    } else if (factor === 'phone_code') {
      ({ error } = await signIn.mfa.verifyPhoneCode({ code: code.trim() }));
    } else if (factor === 'totp') {
      ({ error } = await signIn.mfa.verifyTOTP({ code: code.trim() }));
    } else {
      ({ error } = await signIn.mfa.verifyBackupCode({ code: code.trim() }));
    }

    if (error) {
      setMessage(getClerkErrorMessage(error, 'That code could not be verified. Check it and try again.'));
      return;
    }
    if (signIn.status === 'complete') {
      await completeSignIn();
    } else {
      setMessage('Verification is not complete yet. Please try again.');
    }
  };

  const startPasswordReset = async () => {
    setMessage('');
    const nextEmailError = validateEmail(email);
    setEmailError(nextEmailError);
    if (nextEmailError) return;

    await signIn.reset();
    const { error: createError } = await signIn.create({ identifier: email.trim() });
    if (createError) {
      setMessage(getClerkErrorMessage(createError, 'We could not start a password reset. Please try again.'));
      return;
    }
    const { error } = await signIn.resetPasswordEmailCode.sendCode();
    if (error) {
      setMessage(getClerkErrorMessage(error, 'We could not send a reset code. Check your email and try again.'));
      return;
    }
    setCode('');
    setStep('reset-code');
    setResendSeconds(30);
  };

  const handleResetCode = async () => {
    setMessage('');
    const nextCodeError = validateVerificationCode(code);
    setCodeError(nextCodeError);
    if (nextCodeError) return;

    const { error } = await signIn.resetPasswordEmailCode.verifyCode({ code: code.trim() });
    if (error) {
      setMessage(getClerkErrorMessage(error, 'That reset code could not be verified. Check it and try again.'));
      return;
    }
    if (signIn.status === 'needs_new_password') {
      setStep('reset-password');
      setCodeError(undefined);
    } else {
      setMessage('We could not verify that reset code. Please request a new one.');
    }
  };

  const handleNewPassword = async () => {
    setMessage('');
    const nextPasswordError = validatePassword(newPassword);
    const nextConfirmError = newPassword !== confirmPassword ? 'Your passwords do not match.' : undefined;
    setPasswordError(nextPasswordError);
    setConfirmPasswordError(nextConfirmError);
    if (nextPasswordError || nextConfirmError) return;

    const { error } = await signIn.resetPasswordEmailCode.submitPassword({ password: newPassword });
    if (error) {
      setMessage(getClerkErrorMessage(error, 'We could not update your password. Please try again.'));
      return;
    }
    if (signIn.status === 'complete') {
      await completeSignIn();
    } else {
      setMessage('Your password was updated, but we could not complete sign-in. Please sign in with your new password.');
      setStep('credentials');
    }
  };

  const resendVerification = async () => {
    if (resendSeconds > 0 || !factor || (factor !== 'email_code' && factor !== 'phone_code')) return;
    await sendFactorCode(factor);
  };

  const title = step === 'verification'
    ? 'One last check'
    : step === 'reset-code'
      ? 'Check your inbox'
      : step === 'reset-password'
        ? 'Choose a new password'
        : 'Welcome back';
  const subtitle = step === 'verification'
    ? verificationFlow === 'device-trust'
      ? 'Confirm this is a device you trust to keep your account secure.'
      : 'Complete your extra security check to keep your account secure.'
    : step === 'reset-code'
      ? 'We sent a secure reset code to your email address.'
      : step === 'reset-password'
        ? 'Create a new password to get back to your subscriptions.'
        : 'Sign in to stay on top of every subscription.';

  return (
    <AuthShell
      title={title}
      subtitle={subtitle}
      footer={(
        <View className="auth-link-row">
          <Text className="auth-link-copy">New to Recurly?</Text>
          <Pressable onPress={() => router.push('/(auth)/signup')} accessibilityRole="link">
            <Text className="auth-link">Create an account</Text>
          </Pressable>
        </View>
      )}
    >
      {message ? <AuthMessage>{message}</AuthMessage> : null}

      {step === 'credentials' ? (
        <View className="auth-form">
          <AuthField
            label="Email"
            value={email}
            onChangeText={(value) => { setEmail(value); setEmailError(undefined); setMessage(''); }}
            error={emailError}
            placeholder="you@example.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            returnKeyType="next"
          />
          <AuthField
            label="Password"
            value={password}
            onChangeText={(value) => { setPassword(value); setPasswordError(undefined); setMessage(''); }}
            error={passwordError}
            placeholder="Enter your password"
            secureTextEntry={!passwordVisible}
            autoComplete="current-password"
            textContentType="password"
            returnKeyType="go"
            onSubmitEditing={handleSignIn}
            action={(
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={passwordVisible ? 'Hide password' : 'Show password'}
                onPress={() => setPasswordVisible((visible) => !visible)}
              >
                <Text className="auth-input-action">{passwordVisible ? 'Hide' : 'Show'}</Text>
              </Pressable>
            )}
          />
          <Pressable className="self-end py-1" onPress={startPasswordReset} accessibilityRole="button">
            <Text className="auth-link">Forgot password?</Text>
          </Pressable>
          <AuthButton title="Sign in" loading={fetchStatus === 'fetching'} onPress={handleSignIn} />
        </View>
      ) : null}

      {step === 'verification' ? (
        <View className="auth-form">
          <Text className="auth-code-email">{email.trim()}</Text>
          {availableFactors.length > 1 ? (
            <View className="flex-row flex-wrap gap-2">
              {availableFactors.map((strategy) => {
                const label = strategy === 'email_code'
                  ? 'Email code'
                  : strategy === 'phone_code'
                    ? 'Text message'
                    : strategy === 'totp'
                      ? 'Authenticator'
                      : 'Backup code';
                return (
                  <Pressable
                    key={strategy}
                    accessibilityRole="button"
                    accessibilityState={{ selected: factor === strategy }}
                    className={factor === strategy ? 'picker-option-active rounded-full px-3 py-2' : 'picker-option rounded-full px-3 py-2'}
                    onPress={() => { setFactor(strategy); setCode(''); void sendFactorCode(strategy); }}
                  >
                    <Text className={factor === strategy ? 'picker-option-text-active text-xs font-sans-semibold' : 'picker-option-text text-xs font-sans-semibold'}>
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
          <AuthField
            label={factor === 'totp' ? 'Authenticator code' : factor === 'backup_code' ? 'Backup code' : 'Verification code'}
            value={code}
            onChangeText={(value) => { setCode(value); setCodeError(undefined); setMessage(''); }}
            error={codeError}
            placeholder={factor === 'backup_code' ? 'Enter a backup code' : 'Enter your 6-digit code'}
            keyboardType={factor === 'backup_code' ? 'default' : 'number-pad'}
            autoCapitalize="characters"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            maxLength={factor === 'backup_code' ? 32 : 8}
            returnKeyType="go"
            onSubmitEditing={handleVerify}
          />
          <AuthButton title="Verify and continue" loading={fetchStatus === 'fetching'} onPress={handleVerify} />
          {(factor === 'email_code' || factor === 'phone_code') ? (
            <Pressable
              disabled={resendSeconds > 0 || fetchStatus === 'fetching'}
              onPress={resendVerification}
              accessibilityRole="button"
              className="items-center py-2"
            >
              <Text className={resendSeconds > 0 ? 'auth-helper' : 'auth-link'}>
                {resendSeconds > 0 ? `Send another code in ${resendSeconds}s` : 'Send a new code'}
              </Text>
            </Pressable>
          ) : null}
          <Pressable
            className="items-center py-1"
            onPress={async () => { await signIn.reset(); setStep('credentials'); setFactor(null); setCode(''); setMessage(''); }}
            accessibilityRole="button"
          >
            <Text className="auth-helper">Back to sign in</Text>
          </Pressable>
        </View>
      ) : null}

      {step === 'reset-code' ? (
        <View className="auth-form">
          <Text className="auth-code-email">Sent to {email.trim()}</Text>
          <AuthField
            label="Reset code"
            value={code}
            onChangeText={(value) => { setCode(value); setCodeError(undefined); setMessage(''); }}
            error={codeError}
            placeholder="Enter your 6-digit code"
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            maxLength={8}
            returnKeyType="go"
            onSubmitEditing={handleResetCode}
          />
          <AuthButton title="Continue" loading={fetchStatus === 'fetching'} onPress={handleResetCode} />
          <Pressable
            disabled={resendSeconds > 0 || fetchStatus === 'fetching'}
            onPress={async () => {
              const { error } = await signIn.resetPasswordEmailCode.sendCode();
              if (error) setMessage(getClerkErrorMessage(error, 'We could not send another reset code. Please try again.'));
              else setResendSeconds(30);
            }}
            accessibilityRole="button"
            className="items-center py-2"
          >
            <Text className={resendSeconds > 0 ? 'auth-helper' : 'auth-link'}>
              {resendSeconds > 0 ? `Send another code in ${resendSeconds}s` : 'Send a new code'}
            </Text>
          </Pressable>
          <Pressable
            className="items-center py-1"
            onPress={async () => { await signIn.reset(); setStep('credentials'); setCode(''); setMessage(''); }}
            accessibilityRole="button"
          >
            <Text className="auth-helper">Use a different email</Text>
          </Pressable>
        </View>
      ) : null}

      {step === 'reset-password' ? (
        <View className="auth-form">
          <AuthField
            label="New password"
            value={newPassword}
            onChangeText={(value) => { setNewPassword(value); setPasswordError(undefined); setMessage(''); }}
            error={passwordError}
            placeholder="At least 8 characters"
            secureTextEntry={!newPasswordVisible}
            autoComplete="new-password"
            textContentType="newPassword"
            action={(
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={newPasswordVisible ? 'Hide password' : 'Show password'}
                onPress={() => setNewPasswordVisible((visible) => !visible)}
              >
                <Text className="auth-input-action">{newPasswordVisible ? 'Hide' : 'Show'}</Text>
              </Pressable>
            )}
          />
          <AuthField
            label="Confirm new password"
            value={confirmPassword}
            onChangeText={(value) => { setConfirmPassword(value); setConfirmPasswordError(undefined); setMessage(''); }}
            error={confirmPasswordError}
            placeholder="Re-enter your new password"
            secureTextEntry={!newPasswordVisible}
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="go"
            onSubmitEditing={handleNewPassword}
          />
          <AuthButton title="Update password" loading={fetchStatus === 'fetching'} onPress={handleNewPassword} />
        </View>
      ) : null}
    </AuthShell>
  );
}