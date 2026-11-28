import { useSignUp } from '@clerk/expo';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { AuthButton, AuthField, AuthMessage } from '@/components/auth/AuthField';
import { AuthShell } from '@/components/auth/AuthShell';
import { getClerkErrorMessage, validateEmail, validatePassword, validateVerificationCode } from '@/lib/auth-validation';
import { posthog } from '@/lib/posthog';

type SignUpStep = 'details' | 'verify';

export default function SignUpScreen() {
  const { signUp, fetchStatus } = useSignUp();
  const [step, setStep] = useState<SignUpStep>('details');
  const [firstName, setFirstName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [code, setCode] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [emailError, setEmailError] = useState<string>();
  const [passwordError, setPasswordError] = useState<string>();
  const [confirmPasswordError, setConfirmPasswordError] = useState<string>();
  const [codeError, setCodeError] = useState<string>();
  const [message, setMessage] = useState('');
  const [resendSeconds, setResendSeconds] = useState(0);

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = setInterval(() => setResendSeconds((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => clearInterval(timer);
  }, [resendSeconds]);

  const completeSignUp = async () => {
    const { error } = await signUp.finalize();
    if (error) {
      setMessage(getClerkErrorMessage(error, 'Your account is ready, but we could not finish signing you in. Please try again.'));
      return;
    }
    posthog?.capture('sign_up_completed', { sign_up_flow: step });
    posthog?.logger.info('sign up completed', { sign_up_flow: step });
    router.replace('/(tabs)');
  };

  const handleCreateAccount = async () => {
    setMessage('');
    const nextEmailError = validateEmail(email);
    const nextPasswordError = validatePassword(password);
    const nextConfirmError = password !== confirmPassword ? 'Your passwords do not match.' : undefined;
    setEmailError(nextEmailError);
    setPasswordError(nextPasswordError);
    setConfirmPasswordError(nextConfirmError);
    if (nextEmailError || nextPasswordError || nextConfirmError) return;

    const { error } = await signUp.password({
      emailAddress: email.trim(),
      password,
      ...(firstName.trim() ? { firstName: firstName.trim() } : {}),
    });
    if (error) {
      setMessage(getClerkErrorMessage(error, 'We could not create your account. Please check your details and try again.'));
      return;
    }

    if (signUp.status === 'complete') {
      await completeSignUp();
      return;
    }

    const { error: codeErrorResponse } = await signUp.verifications.sendEmailCode();
    if (codeErrorResponse) {
      setMessage(getClerkErrorMessage(codeErrorResponse, 'We could not send a verification code. Please try again.'));
      return;
    }
    setCode('');
    setStep('verify');
    setResendSeconds(30);
  };

  const handleVerifyEmail = async () => {
    setMessage('');
    const nextCodeError = validateVerificationCode(code);
    setCodeError(nextCodeError);
    if (nextCodeError) return;

    const { error } = await signUp.verifications.verifyEmailCode({ code: code.trim() });
    if (error) {
      setMessage(getClerkErrorMessage(error, 'That code could not be verified. Check it and try again.'));
      return;
    }
    if (signUp.status === 'complete') {
      await completeSignUp();
    } else {
      setMessage('Your email is verified, but a required account detail is still missing. Please review your sign-up settings.');
    }
  };

  const resendCode = async () => {
    if (resendSeconds > 0 || fetchStatus === 'fetching') return;
    setMessage('');
    const { error } = await signUp.verifications.sendEmailCode();
    if (error) {
      setMessage(getClerkErrorMessage(error, 'We could not send another code. Please try again.'));
    } else {
      setResendSeconds(30);
    }
  };

  const changeEmail = async () => {
    await signUp.reset();
    setStep('details');
    setCode('');
    setMessage('');
    setResendSeconds(0);
  };

  return (
    <AuthShell
      title={step === 'verify' ? 'Verify your email' : 'Make room for clarity'}
      subtitle={step === 'verify'
        ? 'Enter the secure code we sent to finish setting up your account.'
        : 'Create your account and see every recurring charge in one place.'}
      footer={(
        <View className="auth-link-row">
          <Text className="auth-link-copy">Already have an account?</Text>
          <Pressable onPress={() => router.replace('/(auth)/signin')} accessibilityRole="link">
            <Text className="auth-link">Sign in</Text>
          </Pressable>
        </View>
      )}
    >
      {message ? <AuthMessage>{message}</AuthMessage> : null}

      {step === 'details' ? (
        <View className="auth-form">
          <AuthField
            label="First name (optional)"
            value={firstName}
            onChangeText={setFirstName}
            placeholder="How should we greet you?"
            autoCapitalize="words"
            autoComplete="given-name"
            textContentType="givenName"
            returnKeyType="next"
          />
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
            placeholder="At least 8 characters"
            secureTextEntry={!passwordVisible}
            autoComplete="new-password"
            textContentType="newPassword"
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
          <AuthField
            label="Confirm password"
            value={confirmPassword}
            onChangeText={(value) => { setConfirmPassword(value); setConfirmPasswordError(undefined); setMessage(''); }}
            error={confirmPasswordError}
            placeholder="Re-enter your password"
            secureTextEntry={!passwordVisible}
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="go"
            onSubmitEditing={handleCreateAccount}
          />
          <Text className="auth-helper">Choose a password with at least 8 characters. Stronger requirements may apply.</Text>
          <AuthButton title="Create account" loading={fetchStatus === 'fetching'} onPress={handleCreateAccount} />
          <View nativeID="clerk-captcha" />
        </View>
      ) : (
        <View className="auth-form">
          <Text className="auth-code-email">Sent to {email.trim()}</Text>
          <AuthField
            label="Email verification code"
            value={code}
            onChangeText={(value) => { setCode(value); setCodeError(undefined); setMessage(''); }}
            error={codeError}
            placeholder="Enter your 6-digit code"
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            maxLength={8}
            returnKeyType="go"
            onSubmitEditing={handleVerifyEmail}
          />
          <AuthButton title="Verify email" loading={fetchStatus === 'fetching'} onPress={handleVerifyEmail} />
          <Pressable
            disabled={resendSeconds > 0 || fetchStatus === 'fetching'}
            onPress={resendCode}
            accessibilityRole="button"
            className="items-center py-2"
          >
            <Text className={resendSeconds > 0 ? 'auth-helper' : 'auth-link'}>
              {resendSeconds > 0 ? `Send another code in ${resendSeconds}s` : 'Send a new code'}
            </Text>
          </Pressable>
          <Pressable onPress={changeEmail} accessibilityRole="button" className="items-center py-1">
            <Text className="auth-helper">Change email address</Text>
          </Pressable>
        </View>
      )}
    </AuthShell>
  );
}