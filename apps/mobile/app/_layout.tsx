import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, StyleSheet, View } from 'react-native';
import { Stack, router, useRootNavigationState, useSegments } from 'expo-router';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import * as Notifications from 'expo-notifications';
import * as LocalAuthentication from 'expo-local-authentication';
import { enableAppSwitcherProtectionAsync, preventScreenCaptureAsync } from 'expo-screen-capture';
import { Button, Title, showError, usePalette } from '../src/ui';
import { loadSettings, invalidate, useApp } from '../src/store';
import { watchReminders } from '../src/notifications';
import { worries } from '../src/repository';
import { removeExportFiles } from '../src/export-files';

void SplashScreen.preventAutoHideAsync().catch(() => {});
export const unstable_settings = { initialRouteName: '(tabs)' };

export default function RootLayout() {
  const settings = useApp((state) => state.settings);
  const epoch = useApp((state) => state.epoch);
  const [failed, setFailed] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [covered, setCovered] = useState(AppState.currentState !== 'active');
  const [pending, setPending] = useState<string>();
  const [authBusy, setAuthBusy] = useState(false);
  const authentication = useRef(false);
  const autoPrompt = useRef(true);
  const handled = useRef('');
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const navigation = useRootNavigationState();
  const segments = useSegments();
  const segment = segments.at(0);
  const lockEnabled = Boolean(settings?.app_lock_enabled);
  const locked = lockEnabled && !unlocked;
  const onboarded = Boolean(settings?.onboarding_completed_at);

  const initialize = useCallback(async () => {
    setFailed(false);
    try {
      if (Platform.OS === 'android') await preventScreenCaptureAsync('knot-privacy');
      if (Platform.OS === 'ios') await enableAppSwitcherProtectionAsync(1);
      removeExportFiles();
      await loadSettings();
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => { void initialize(); }, [initialize]);
  useEffect(() => {
    if (settings || failed) void SplashScreen.hideAsync().catch(() => {});
  }, [settings, failed]);
  useEffect(() => {
    if (onboarded && !locked) return watchReminders(invalidate, showError);
  }, [onboarded, locked, epoch]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      setCovered(state !== 'active');
      if (state !== 'active' && !authentication.current) {
        autoPrompt.current = true;
        setUnlocked(false);
      }
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    function receive(response: Notifications.NotificationResponse | null) {
      const id = response?.notification.request.content.data?.worryId;
      const token = response?.notification.request.identifier;
      if (typeof id !== 'string' || !token || handled.current === token) return;
      handled.current = token;
      setPending(id);
    }
    const listener = Notifications.addNotificationResponseReceivedListener(receive);
    receive(Notifications.getLastNotificationResponse());
    return () => listener.remove();
  }, []);

  useEffect(() => {
    if (!navigation?.key || !settings || covered || locked) return;
    if (!onboarded && segment !== 'onboarding') router.replace('/onboarding');
    if (onboarded && segment === 'onboarding') router.replace('/');
    if (!onboarded || !pending) return;
    let current = true;
    const id = pending;
    void worries.get(id).then((worry) => {
      if (!current) return;
      if (worry && !worry.archived_at) router.push({ pathname: '/knot/[id]', params: { id } });
      Notifications.clearLastNotificationResponse();
      setPending(undefined);
    }).catch(showError);
    return () => { current = false; };
  }, [navigation?.key, settings, covered, locked, onboarded, segment, pending]);

  const authenticate = useCallback(async () => {
    if (authentication.current) return;
    authentication.current = true;
    autoPrompt.current = false;
    setAuthBusy(true);
    try {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: '매듭 잠금 해제', cancelLabel: '취소', disableDeviceFallback: true,
      });
      if (result.success) setUnlocked(true);
    } catch {
      showError();
    } finally {
      authentication.current = false;
      setAuthBusy(false);
    }
  }, []);
  useEffect(() => {
    if (locked && !covered && autoPrompt.current) void authenticate();
    if (!lockEnabled) autoPrompt.current = true;
  }, [authenticate, covered, lockEnabled, locked]);

  const hideContent = !settings || locked || (!onboarded && segment !== 'onboarding');
  return <GestureHandlerRootView style={{ flex: 1 }}>
    <StatusBar style={palette.background === '#151A2E' ? 'light' : 'dark'} />
    <View style={{ flex: 1 }} importantForAccessibility={hideContent || covered ? 'no-hide-descendants' : 'auto'}>
      <Stack screenOptions={{
        headerStyle: { backgroundColor: palette.surface }, headerTintColor: palette.text,
        contentStyle: { backgroundColor: palette.background }, headerBackTitle: '뒤로',
      }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="onboarding" options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="write" options={{ title: '걱정 맡겨두기' }} />
        <Stack.Screen name="knot/[id]" options={{ title: '매듭 살펴보기' }} />
        <Stack.Screen name="action" options={{ title: '작은 행동' }} />
        <Stack.Screen name="resolve" options={{ title: '지금 해결해 보기' }} />
        <Stack.Screen name="breathing" options={{ title: '1분 호흡', gestureEnabled: false }} />
        <Stack.Screen name="data" options={{ title: '데이터 · 개인정보' }} />
        <Stack.Screen name="help" options={{ title: '도움말 · 위기 지원' }} />
      </Stack>
    </View>
    {(hideContent || (Platform.OS === 'ios' && covered)) &&
      <View accessibilityViewIsModal style={[StyleSheet.absoluteFill, {
        padding: 24, paddingTop: insets.top + 24, justifyContent: 'center', gap: 20, backgroundColor: palette.background,
      }]}>
        <Title>매듭</Title>
        {failed && <Button label="다시 열기" onPress={() => { void initialize(); }} />}
        {!covered && locked && <Button primary label="잠금 해제" disabled={authBusy} onPress={() => { void authenticate(); }} />}
      </View>}
  </GestureHandlerRootView>;
}
