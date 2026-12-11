import { useEffect, useState } from 'react';
import { Alert, Linking } from 'react-native';
import { router } from 'expo-router';
import * as LocalAuthentication from 'expo-local-authentication';
import { changeSettings, useApp } from '../../src/store';
import { summary } from '../../src/repository';
import { reconcileReminders } from '../../src/notifications';
import { breathingTool } from '../../src/tools';
import { useData } from '../../src/use-data';
import { Button, Card, Field, Label, Options, Screen, Title, displayDate, timePattern, useTask } from '../../src/ui';

const themes = [['system', '시스템'], ['light', '낮'], ['dark', '밤']] as const;
const toggles = [['sound_enabled', '호흡 소리'], ['haptic_enabled', '호흡 진동'], ['reduced_motion', '모션 감소'], ['notification_enabled', '예약 알림']] as const;
const statuses = { scheduled: '예약됨', done: '완료', skipped: '하지 않기로 함' };

export default function Space() {
  const settings = useApp((state) => state.settings);
  const [time, setTime] = useState(settings?.default_review_time ?? '09:00');
  const { value } = useData(summary);
  const task = useTask();
  useEffect(() => { if (settings) setTime(settings.default_review_time); }, [settings?.default_review_time]);
  if (!settings) return null;

  function toggleLock() {
    task.run(async () => {
      if (!(await LocalAuthentication.hasHardwareAsync()) || !(await LocalAuthentication.isEnrolledAsync())) {
        Alert.alert('기기에 등록된 생체인증이 필요해요.');
        return;
      }
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: '앱 잠금 설정 변경', cancelLabel: '취소', disableDeviceFallback: true,
      });
      if (result.success) await changeSettings({ app_lock_enabled: settings?.app_lock_enabled ? 0 : 1 });
    });
  }

  return <Screen help>
    <Title>나의 공간</Title>
    <Card>
      <Label size={20}>저장한 매듭</Label>
      {value && <Label>{value.count}개</Label>}
    </Card>
    <Card>
      <Label size={20}>최근 사용한 도구</Label>
      {value?.sessions.length === 0 && <Label>저장된 기록이 없어요.</Label>}
      {value?.sessions.map((item) => <Label key={item.id}>{breathingTool.name} · {displayDate(item.ended_at)} · {item.active_seconds}초</Label>)}
    </Card>
    <Card>
      <Label size={20}>작은 행동 기록</Label>
      {value?.actions.length === 0 && <Label>저장된 기록이 없어요.</Label>}
      {value?.actions.map((item) => <Button key={item.id} label={statuses[item.status] + ' · ' + item.content}
        onPress={() => router.push({ pathname: '/knot/[id]', params: { id: item.worry_id } })} />)}
    </Card>
    <Label size={20}>설정</Label>
    <Label>테마</Label>
    <Options options={themes} value={settings.theme} onChange={(theme) => task.run(() => changeSettings({ theme }))} />
    <Field label="기본 확인 시각 (HH:mm)" value={time} onChangeText={setTime} maxLength={5} />
    <Button label="기본 시각 저장" disabled={task.busy || !timePattern.test(time)} onPress={() => task.run(() => changeSettings({ default_review_time: time }))} />
    {toggles.map(([key, label]) => <Button key={key} label={label + (settings[key] ? ' 켜짐' : ' 꺼짐')}
      disabled={task.busy} onPress={() => task.run(async () => {
        await changeSettings({ [key]: settings[key] ? 0 : 1 });
        if (key === 'notification_enabled') await reconcileReminders();
      })} />)}
    <Label>알림이 몇 분 늦을 수 있어요.</Label>
    <Button label="기기의 알림 설정 열기" onPress={() => task.run(() => Linking.openSettings())} />
    <Button label={settings.app_lock_enabled ? '앱 잠금 켜짐' : '앱 잠금 꺼짐'} disabled={task.busy} onPress={toggleLock} />
    <Button label="데이터 · 개인정보" onPress={() => router.push('/data')} />
  </Screen>;
}
