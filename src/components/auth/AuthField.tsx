import { clsx } from 'clsx';
import type { ReactNode } from 'react';
import type { TextInputProps } from 'react-native';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';

type AuthFieldProps = TextInputProps & {
  label: string;
  error?: string;
  action?: ReactNode;
};

export function AuthField({ label, error, action, ...inputProps }: AuthFieldProps) {
  return (
    <View className="auth-field">
      <Text className="auth-label">{label}</Text>
      <View className={clsx('auth-input-wrap', error && 'auth-input-error')}>
        <TextInput
          {...inputProps}
          accessibilityLabel={label}
          className="auth-input"
          placeholderTextColor="#697386"
          autoCorrect={false}
        />
        {action}
      </View>
      {error ? <Text className="auth-error">{error}</Text> : null}
    </View>
  );
}

export function AuthButton({
  title,
  loading,
  disabled,
  onPress,
}: {
  title: string;
  loading?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled || loading), busy: Boolean(loading) }}
      className={clsx('auth-button', (disabled || loading) && 'auth-button-disabled')}
      disabled={disabled || loading}
      onPress={onPress}
    >
      {loading ? (
        <ActivityIndicator color="#081126" />
      ) : (
        <Text className="auth-button-text">{title}</Text>
      )}
    </Pressable>
  );
}

export function AuthMessage({ children }: { children: string }) {
  return (
    <View accessibilityRole="alert" className="mb-4 rounded-xl bg-destructive/10 px-4 py-3">
      <Text className="auth-error">{children}</Text>
    </View>
  );
}