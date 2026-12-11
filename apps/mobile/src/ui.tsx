import { useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, useColorScheme, View, type TextInputProps } from 'react-native';
import { router } from 'expo-router';
import Animated, { cancelAnimation, useAnimatedProps, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { accent, darkText, motion, radius, spacing, themes } from '@knot/design-tokens';
import { localString, type Color, type Status } from '@knot/domain';
import { ko } from '@knot/localization';
import { useApp } from './store';

export function usePalette() {
  const preference = useApp((state) => state.settings?.theme ?? 'system');
  const scheme = useColorScheme();
  return themes[(preference === 'system' ? scheme : preference) === 'dark' ? 'dark' : 'light'];
}

export function useReducedMotion() {
  const preference = useApp((state) => state.settings?.reduced_motion);
  const [system, setSystem] = useState(true);
  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => { if (active) setSystem(value); });
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setSystem);
    return () => { active = false; listener.remove(); };
  }, []);
  return system || Boolean(preference);
}

export function Label({ children, size = 16 }: { children: ReactNode; size?: number }) {
  const palette = usePalette();
  return <Text style={{ color: palette.text, fontSize: size, lineHeight: Math.ceil(size * 1.45) }}>{children}</Text>;
}

export function Title({ children }: { children: ReactNode }) {
  const palette = usePalette();
  return <Text accessibilityRole="header" style={{ color: palette.text, fontSize: 32, fontWeight: '700' }}>{children}</Text>;
}

export function Screen({ children, help = false }: { children: ReactNode; help?: boolean }) {
  const palette = usePalette();
  return <View style={[styles.screen, { backgroundColor: palette.background }]}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
      {children}
    </ScrollView>
    {help && <View style={styles.footer}>
      <Pressable accessibilityRole="link" style={styles.helpLink} onPress={() => router.push('/help')}>
        <Text style={{ color: palette.link, fontSize: 14, textDecorationLine: 'underline' }}>{ko.help}</Text>
      </Pressable>
    </View>}
  </View>;
}

export function Card({ children }: { children: ReactNode }) {
  const palette = usePalette();
  return <View style={[styles.card, { backgroundColor: palette.surface }]}>{children}</View>;
}

export function Button({ label, onPress, primary = false, disabled = false, selected }: {
  label: string; onPress: () => void; primary?: boolean; disabled?: boolean; selected?: boolean;
}) {
  const palette = usePalette();
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled, selected }} disabled={disabled}
    onPress={onPress} style={({ pressed }) => [styles.button, {
      backgroundColor: primary || selected ? accent.sage : palette.surface,
      borderColor: palette.border, opacity: disabled || pressed ? 0.68 : 1,
    }]}>
    <Text style={{ textAlign: 'center', color: primary || selected ? darkText : palette.link, fontSize: 16, fontWeight: '600' }}>
      {selected ? '✓ ' : ''}{label}
    </Text>
  </Pressable>;
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const palette = usePalette();
  return <View style={styles.field}>
    <Label>{label}</Label>
    <TextInput accessibilityLabel={label} placeholderTextColor={palette.link} {...props}
      style={[styles.input, { backgroundColor: palette.surface, borderColor: palette.border, color: palette.text }, props.style]} />
  </View>;
}

export function Options<T extends string>({ options, value, onChange }: {
  options: readonly (readonly [T, string])[]; value: T; onChange: (option: T) => void;
}) {
  return <View style={styles.options}>
    {options.map(([key, label]) => <Button key={key} label={label} selected={key === value} onPress={() => onChange(key)} />)}
  </View>;
}

const shapes: Record<Status, string> = {
  held: 'M8 61 C30 58 71 23 64 17 C51 0 20 26 37 51 C56 81 84 58 70 39 C52 14 18 28 21 45 C24 64 62 80 88 65',
  acting: 'M8 62 C30 60 77 25 64 17 C48 5 23 25 37 51 C54 80 85 58 70 41 C50 21 21 28 20 44 C19 64 56 77 88 63',
  released: 'M8 64 C31 66 60 24 53 17 C47 10 30 23 34 40 C40 64 64 68 88 60',
  resolved: 'M8 62 C27 64 33 32 51 35 C66 37 62 63 88 58',
};
const AnimatedPath = Animated.createAnimatedComponent(Path);
const pathNumbers = (path: string) => path.match(/\d+/g)?.map(Number) ?? [];
const morphShape = {
  acting: pathNumbers(shapes.acting),
  resolved: pathNumbers('M8 62 C27 64 33 32 51 35 C60 37 60 47 64 53 C67 59 73 61 78 60 C81 60 84 59 86 59 C87 59 87 58 88 58'),
};

export function Knot({ status = 'held', color = 'sage', size = 96, animate = false, transition }: {
  status?: Status; color?: Color; size?: number; animate?: boolean; transition?: 'tie' | 'untie';
}) {
  const reduced = useReducedMotion();
  const drift = useSharedValue(0);
  const progress = useSharedValue(1);
  useEffect(() => {
    if (animate && !reduced) drift.value = withRepeat(withTiming(1, { duration: motion.drift }), -1, true);
    return () => { cancelAnimation(drift); drift.value = 0; };
  }, [animate, drift, reduced]);
  useEffect(() => {
    if (transition && !reduced) {
      progress.value = 0;
      progress.value = withTiming(1, { duration: motion.settle });
    }
    return () => { cancelAnimation(progress); progress.value = 1; };
  }, [transition, progress, reduced]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: -5 * drift.value }, { scale: 1 + 0.035 * drift.value }] }));
  const morph = useAnimatedProps(() => {
    const start = morphShape.acting;
    const end = morphShape.resolved;
    const point = (index: number) => start[index] + (end[index] - start[index]) * progress.value;
    let d = `M${point(0)} ${point(1)}`;
    for (let i = 2; i < start.length; i += 6) {
      d += ` C${point(i)} ${point(i + 1)} ${point(i + 2)} ${point(i + 3)} ${point(i + 4)} ${point(i + 5)}`;
    }
    return { d };
  });
  const draw = useAnimatedProps(() => ({ strokeDashoffset: 260 * (1 - progress.value) }));
  const appearance = { stroke: accent[color], strokeWidth: 5.5, strokeLinecap: 'round' as const, fill: 'none' };
  return <Animated.View style={[styles.knot, style]} accessible accessibilityLabel={ko.statuses[status]}>
    <Svg width={size} height={size} viewBox="0 0 96 80">
      {transition === 'untie' && !reduced ? <AnimatedPath {...appearance} d={shapes.acting} animatedProps={morph} /> :
        transition === 'tie' && !reduced ? <AnimatedPath {...appearance} d={shapes[status]} strokeDasharray={[260, 260]} animatedProps={draw} /> :
          <Path {...appearance} d={shapes[status]} />}
    </Svg>
  </Animated.View>;
}

export const categoryOptions = Object.entries(ko.categories) as [keyof typeof ko.categories, string][];
export const colorOptions = [['sage', '세이지'], ['lavender', '라벤더'], ['sand', '모래'], ['rose', '장미']] as const;
export const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

export function DateFields({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [date = '', time = ''] = value.split('T');
  return <>
    <Field label="날짜 (YYYY-MM-DD)" value={date} onChangeText={(next) => onChange(next + 'T' + time)} maxLength={10} />
    <Field label="시각 (HH:mm)" value={time} onChangeText={(next) => onChange(date + 'T' + next)} maxLength={5} />
  </>;
}

export function isFutureLocal(value: string) {
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) && localString(parsed) === value && parsed.getTime() > Date.now();
}

export function displayDate(value: string) {
  return new Date(value).toLocaleString('ko-KR', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export function showError() {
  Alert.alert(ko.error);
}

export function useTask() {
  const [busy, setBusy] = useState(false);
  const [lock] = useState(() => ({ active: false }));
  function run(task: () => Promise<void>) {
    if (lock.active) return;
    lock.active = true;
    setBusy(true);
    void task().catch(showError).finally(() => { lock.active = false; setBusy(false); });
  }
  return { busy, run };
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { padding: spacing.large, gap: spacing.medium, width: '100%', maxWidth: 680, alignSelf: 'center' },
  footer: { paddingHorizontal: spacing.large, paddingBottom: spacing.medium },
  helpLink: { minHeight: 44, alignSelf: 'flex-start', justifyContent: 'center' },
  card: { padding: spacing.medium, borderRadius: radius.card, gap: spacing.small },
  button: { minHeight: 48, paddingVertical: 12, paddingHorizontal: 14, borderRadius: radius.control, borderWidth: 1, justifyContent: 'center' },
  field: { gap: 6 },
  input: { minHeight: 48, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderRadius: radius.control, fontSize: 16 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.small },
  knot: { alignSelf: 'center' },
});
