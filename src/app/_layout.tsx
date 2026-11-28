import '@/global.css';
import { ClerkProvider, useAuth, useUser } from '@clerk/expo';
import { tokenCache } from '@clerk/expo/token-cache';
import { useFonts } from "expo-font";
import { SplashScreen, Stack, usePathname } from "expo-router";
import { Text, View } from 'react-native';
import { useEffect, useRef } from 'react';
import { PostHogErrorBoundary, PostHogProvider, usePostHog } from 'posthog-react-native';

import { posthog } from '@/lib/posthog';

const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY!;

if (!publishableKey) {
  throw new Error('Add EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY to your environment.');
}

export const unstable_settings = {
  anchor: "(tabs)",
};

SplashScreen.preventAutoHideAsync();

function ScreenTracker() {
  const pathname = usePathname();
  const client = usePostHog();
  const previousPathname = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (previousPathname.current !== pathname) {
      client.screen(pathname);
      previousPathname.current = pathname;
    }
  }, [client, pathname]);

  return null;
}

function IdentityTracker() {
  const { isLoaded, user } = useUser();
  const client = usePostHog();
  const previousUserId = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    if (!isLoaded) return;

    if (!user) {
      if (previousUserId.current !== null) {
        client.reset();
        previousUserId.current = null;
      }
      return;
    }

    if (previousUserId.current === user.id) return;

    if (previousUserId.current) {
      client.reset();
    }

    client.identify(user.id, {
      ...(user.primaryEmailAddress?.emailAddress ? { email: user.primaryEmailAddress.emailAddress } : {}),
      ...(user.fullName ? { name: user.fullName } : {}),
    });
    previousUserId.current = user.id;
  }, [client, isLoaded, user]);

  return null;
}

function ErrorFallback() {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <Text>Something went wrong. Please restart the app.</Text>
    </View>
  );
}

function AppContent({ fontsReady }: { fontsReady: boolean }) {
  const { isLoaded: authReady } = useAuth();

  useEffect(() => {
    if (fontsReady && authReady) {
      void SplashScreen.hideAsync();
    }
  }, [fontsReady, authReady]);

  if (!fontsReady || !authReady) return null;

  return <Stack screenOptions={{ headerShown: false }} />;
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    'sans-regular': require('@/assets/fonts/PlusJakartaSans-Regular.ttf'),
    'sans-bold': require('@/assets/fonts/PlusJakartaSans-Bold.ttf'),
    'sans-semibold': require('@/assets/fonts/PlusJakartaSans-SemiBold.ttf'),
    'sans-medium': require('@/assets/fonts/PlusJakartaSans-Medium.ttf'),
    'sans-extrabold': require('@/assets/fonts/PlusJakartaSans-ExtraBold.ttf'),
    'sans-light': require('@/assets/fonts/PlusJakartaSans-Light.ttf'),
  });
  const fontsReady = fontsLoaded || Boolean(fontError);

  const content = <AppContent fontsReady={fontsReady} />;

  return (
    <ClerkProvider publishableKey={publishableKey} tokenCache={tokenCache}>
      {posthog ? (
        <PostHogProvider
          client={posthog}
          autocapture={{ captureScreens: false, captureTouches: true, propsToCapture: ['testID'] }}
        >
          <PostHogErrorBoundary fallback={ErrorFallback}>
            <IdentityTracker />
            <ScreenTracker />
            {content}
          </PostHogErrorBoundary>
        </PostHogProvider>
      ) : (
        content
      )}
    </ClerkProvider>
  );
}
