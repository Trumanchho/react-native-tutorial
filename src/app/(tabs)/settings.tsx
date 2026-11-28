import { useClerk, useUser } from '@clerk/expo';
import { router } from 'expo-router';
import { styled } from "nativewind";
import { useState } from 'react';
import { ActivityIndicator, Image, Pressable, Text, View } from 'react-native';
import { SafeAreaView as RNSafeAreaView } from "react-native-safe-area-context";

import { posthog } from '@/lib/posthog';
const SafeAreaView = styled(RNSafeAreaView);

const Settings = () => {
  const clerk = useClerk();
  const { user } = useUser();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [error, setError] = useState('');
  const displayName = user?.fullName || user?.primaryEmailAddress?.emailAddress || 'Your account';
  const initials = displayName.slice(0, 1).toUpperCase();

  const handleSignOut = async () => {
    setIsSigningOut(true);
    setError('');
    posthog?.capture('sign_out_started');
    try {
      await clerk.signOut();
      router.replace('/(auth)/signin');
    } catch {
      setError('We could not sign you out. Please try again.');
    } finally {
      setIsSigningOut(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-background p-5">
      <Text className="mb-6 text-3xl font-sans-bold text-primary">Settings</Text>
      <View className="rounded-3xl border border-border bg-card p-5">
        <Text className="mb-4 text-sm font-sans-semibold uppercase tracking-wide text-muted-foreground">Account</Text>
        <View className="mb-5 flex-row items-center gap-4">
          {user?.imageUrl ? (
            <Image
              accessibilityLabel={`${displayName}'s profile picture`}
              source={{ uri: user.imageUrl }}
              resizeMode="cover"
              className="size-14 rounded-full"
            />
          ) : (
            <View className="size-14 items-center justify-center rounded-full bg-accent">
              <Text className="text-xl font-sans-bold text-white">{initials}</Text>
            </View>
          )}
          <View className="min-w-0 flex-1">
            <Text className="text-base font-sans-bold text-primary">{displayName}</Text>
            {user?.primaryEmailAddress?.emailAddress ? (
              <Text className="mt-1 text-sm font-sans-medium text-muted-foreground">
                {user.primaryEmailAddress.emailAddress}
              </Text>
            ) : null}
          </View>
        </View>
        {error ? <Text accessibilityRole="alert" className="mb-3 text-sm font-sans-medium text-destructive">{error}</Text> : null}
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: isSigningOut, busy: isSigningOut }}
          className="items-center rounded-2xl border border-border py-4"
          disabled={isSigningOut}
          onPress={handleSignOut}
        >
          {isSigningOut ? (
            <ActivityIndicator color="#081126" />
          ) : (
            <Text className="font-sans-bold text-primary">Sign out</Text>
          )}
        </Pressable>
      </View>
    </SafeAreaView>
  )
}

export default Settings