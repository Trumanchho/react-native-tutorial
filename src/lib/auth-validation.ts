const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VERIFICATION_CODE_PATTERN = /^\d{4,8}$/;

export function validateEmail(email: string): string | undefined {
  if (!email.trim()) return 'Enter your email address.';
  if (!EMAIL_PATTERN.test(email.trim())) return 'Enter a valid email address.';
  return undefined;
}

export function validatePassword(password: string): string | undefined {
  if (!password) return 'Enter your password.';
  if (password.length < 8) return 'Use at least 8 characters.';
  return undefined;
}

export function validateVerificationCode(code: string): string | undefined {
  if (!code.trim()) return 'Enter the verification code we sent you.';
  if (!VERIFICATION_CODE_PATTERN.test(code.trim())) return 'Enter the 4–8 digit code from your email.';
  return undefined;
}

export function getClerkErrorMessage(
  error: { longMessage?: string } | null | undefined,
  fallback: string,
): string {
  return error?.longMessage || fallback;
}