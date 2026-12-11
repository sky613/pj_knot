import { Tabs } from 'expo-router';
import { ko } from '@knot/localization';
import { usePalette } from '../../src/ui';

export default function TabsLayout() {
  const palette = usePalette();
  return <Tabs screenOptions={{
    headerStyle: { backgroundColor: palette.surface }, headerTintColor: palette.text,
    tabBarStyle: { backgroundColor: palette.surface }, tabBarActiveTintColor: palette.link,
    tabBarInactiveTintColor: palette.text, tabBarLabelStyle: { fontSize: 14 },
  }}>
    <Tabs.Screen name="index" options={{ title: ko.tabs.today }} />
    <Tabs.Screen name="knots" options={{ title: ko.tabs.knots }} />
    <Tabs.Screen name="minute" options={{ title: ko.tabs.breathe }} />
    <Tabs.Screen name="space" options={{ title: ko.tabs.space }} />
  </Tabs>;
}
