import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useIsFocused } from 'expo-router/react-navigation';
import { useAudioPlayer } from 'expo-audio';
import { randomUUID } from 'expo-crypto';
import * as Haptics from 'expo-haptics';
import { useKeepAwake } from 'expo-keep-awake';
import { breathingAt } from '@knot/breathing-engine';
import { accent } from '@knot/design-tokens';
import { type Category, type Helpfulness } from '@knot/domain';
import { saveFeedback, saveSession, worries } from '../src/repository';
import { changeSettings, invalidate, useApp } from '../src/store';
import { breathingTool } from '../src/tools';
import { useData } from '../src/use-data';
import { Button, Label, Screen, Title, useReducedMotion, useTask } from '../src/ui';

type RunningSession = {
  id: string; startedAt: string; start: number; pausedMs: number; pausedAt: number | null;
  worryId: string | null; category: Category | null;
};
const feedback: [Helpfulness, string][] = [
  ['helped', '도움이 됐어요'], ['unsure', '잘 모르겠어요'], ['not_helped', '도움이 되지 않았어요'],
];

function Awake() {
  useKeepAwake('knot-breathing', { suppressDeactivateWarnings: true });
  return null;
}

export default function Breathing() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const settings = useApp((state) => state.settings);
  const [session, setSession] = useState<RunningSession>();
  const [clock, setClock] = useState(0);
  const [saved, setSaved] = useState<string>();
  const [failed, setFailed] = useState(false);
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const task = useTask();
  const reduced = useReducedMotion();
  const focused = useIsFocused();
  const player = useAudioPlayer(require('../assets/breath-cue.wav'));
  const lastCue = useRef('');
  const load = useCallback(() => id ? worries.get(id) : Promise.resolve(null), [id]);
  const { value: worry } = useData(load);
  const state = session && breathingAt(session.start, session.pausedMs, session.pausedAt ?? clock, breathingTool.pattern);
  const phase = state?.phase;
  const running = Boolean(session && session.pausedAt === null && phase !== 'done');

  const pause = useCallback(() => {
    const now = performance.now();
    setSession((current) => current && current.pausedAt === null ? { ...current, pausedAt: now } : current);
  }, []);

  useEffect(() => {
    const listener = AppState.addEventListener('change', (next) => {
      if (next !== 'active') pause();
      setForeground(next === 'active');
    });
    return () => listener.remove();
  }, [pause]);
  useEffect(() => { if (!focused) pause(); }, [focused, pause]);

  useEffect(() => {
    if (!running || !focused || !foreground) return;
    let frame = 0;
    function tick() {
      setClock(performance.now());
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [running, focused, foreground]);

  useEffect(() => {
    if (!session || !phase || !running || !focused || !foreground) return;
    const cue = session.id + ':' + phase;
    if (cue === lastCue.current) return;
    lastCue.current = cue;
    if (settings?.haptic_enabled) void Haptics.selectionAsync().catch(() => {});
    if (settings?.sound_enabled) void player.seekTo(0).then(() => {
      if (AppState.currentState === 'active') player.play();
    }).catch(() => {});
  }, [session, phase, running, focused, foreground, player, settings?.haptic_enabled, settings?.sound_enabled]);

  const persist = useCallback(async (current: RunningSession, seconds: number, completed: boolean) => {
    await saveSession({
      id: current.id, tool_slug: breathingTool.slug, worry_id: current.worryId, context_category: current.category,
      started_at: current.startedAt, ended_at: new Date().toISOString(), active_seconds: seconds,
      completed: completed ? 1 : 0, helpfulness: null,
    });
    invalidate();
    if (completed) setSaved(current.id);
  }, []);
  useEffect(() => {
    if (!session || phase !== 'done' || failed || saved) return;
    let active = true;
    void persist(session, 60, true).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [session, phase, persist, failed, saved]);

  function start() {
    const now = performance.now();
    setClock(now);
    setSaved(undefined);
    setFailed(false);
    setSession({
      id: randomUUID(), startedAt: new Date().toISOString(), start: now, pausedMs: 0, pausedAt: null,
      worryId: worry?.id ?? null, category: worry?.category ?? null,
    });
  }

  function resume() {
    const now = performance.now();
    setClock(now);
    setSession((current) => current && current.pausedAt !== null
      ? { ...current, pausedAt: null, pausedMs: current.pausedMs + now - current.pausedAt } : current);
  }

  function leave() {
    if (router.canGoBack()) router.back();
    else router.replace('/minute');
  }

  function stop(restart = false) {
    if (!session || !state) return;
    const seconds = Math.floor(state.activeMs / 1000);
    pause();
    task.run(async () => {
      await persist(session, seconds, false);
      if (restart) start();
      else leave();
    });
  }

  if (saved) return <Screen help>
    <Title>조금이라도 도움이 되었나요?</Title>
    {feedback.map(([value, label]) => <Button key={value} label={label} disabled={task.busy} onPress={() => task.run(async () => {
      await saveFeedback(saved, value);
      invalidate();
      leave();
    })} />)}
    <Button label="건너뛰기" onPress={leave} />
  </Screen>;

  const paused = session?.pausedAt != null;
  return <Screen help>
    {running && focused && foreground && <Awake />}
    <Title>1분 호흡</Title>
    <View style={styles.circleFrame} importantForAccessibility="no-hide-descendants">
      <View style={[styles.circle, { transform: [{ scale: reduced ? 1 : 1 + 0.38 * (state?.expansion ?? 0) }] }]} />
    </View>
    <Label size={24}>{phase === 'done' ? '호흡을 마쳤어요.' : paused ? '일시정지' :
      phase === 'inhale' ? '들이쉬기' : phase === 'exhale' ? '내쉬기' : '숨을 고를 준비가 되면 시작해요.'}</Label>
    <Label>남은 시간 {Math.ceil((state?.remainingMs ?? 60_000) / 1000)}초</Label>
    <Label>불편하면 언제든 멈추고 평소처럼 숨 쉬세요.</Label>
    {!session && <Button primary label="호흡 시작" disabled={Boolean(id && worry === undefined)} onPress={start} />}
    {running && <Button label="일시정지" onPress={pause} />}
    {paused && phase !== 'done' && <>
      <Button primary label="이어하기" disabled={task.busy} onPress={resume} />
      <Button label="처음부터" disabled={task.busy} onPress={() => stop(true)} />
    </>}
    {session && phase !== 'done' && <Button label="종료" disabled={task.busy} onPress={() => stop()} />}
    {phase === 'done' && (failed ? <Button label="세션 저장 다시 시도" onPress={() => setFailed(false)} /> : <Label>호흡 기록을 저장하고 있어요.</Label>)}
    <Button label={settings?.haptic_enabled ? '진동 켜짐' : '진동 꺼짐'} disabled={task.busy}
      onPress={() => task.run(() => changeSettings({ haptic_enabled: settings?.haptic_enabled ? 0 : 1 }))} />
    <Button label={settings?.sound_enabled ? '소리 켜짐' : '소리 꺼짐'} disabled={task.busy}
      onPress={() => task.run(() => changeSettings({ sound_enabled: settings?.sound_enabled ? 0 : 1 }))} />
  </Screen>;
}

const styles = StyleSheet.create({
  circleFrame: { minHeight: 170, alignItems: 'center', justifyContent: 'center' },
  circle: { width: 116, height: 116, borderRadius: 58, backgroundColor: accent.lavender },
});
