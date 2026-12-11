import { useCallback, useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { tomorrowAt } from '@knot/domain';
import { ko } from '@knot/localization';
import { deviceSchedule, requestFirstReminder } from '../src/notifications';
import { currentAction, rescheduleAction, worries } from '../src/repository';
import { syncChanges } from '../src/changes';
import { useApp } from '../src/store';
import { useData } from '../src/use-data';
import { Button, DateFields, Field, Label, Screen, Title, isFutureLocal, showError, useTask } from '../src/ui';

export default function ActionScreen() {
  const { id, reschedule } = useLocalSearchParams<{ id: string; reschedule?: string }>();
  const time = useApp((state) => state.settings?.default_review_time ?? '09:00');
  const [allowed, setAllowed] = useState(false);
  const [content, setContent] = useState('');
  const [local, setLocal] = useState(() => tomorrowAt(time));
  const load = useCallback(() => Promise.all([worries.get(id), currentAction(id)]), [id]);
  const { value } = useData(load);
  const task = useTask();
  const [item, action] = value ?? [];
  useEffect(() => { if (reschedule && action) setLocal(action.scheduled_local); }, [reschedule, action]);

  function save() {
    if (!isFutureLocal(local)) return Alert.alert('지금 이후의 날짜와 시각을 입력해 주세요.');
    if (!reschedule && !content.trim()) return Alert.alert('작은 행동 한 가지를 적어 주세요.');
    task.run(async () => {
      if (reschedule && action) await rescheduleAction(action.id, deviceSchedule(local));
      else await worries.move(id, 'plan', undefined, { content, schedule: deviceSchedule(local) });
      try {
        if (!(await requestFirstReminder())) Alert.alert('알림이 꺼져 있어요.', '매듭함에서 예약을 확인할 수 있어요.');
      } catch { showError(); }
      await syncChanges();
      router.back();
    });
  }

  if (!item || (reschedule ? !action : item.status !== 'held')) {
    return <Screen><Label>{value ? '이 매듭의 작은 행동을 변경할 수 없어요.' : '매듭을 불러오는 중이에요.'}</Label></Screen>;
  }
  return <Screen>
    {!allowed && !reschedule ? <>
      <Title>내가 바꿀 수 있는 부분이 있나요?</Title>
      <Button primary label="예" onPress={() => setAllowed(true)} />
      <Button label="아니요" onPress={() => router.back()} />
    </> : <>
      <Title>{reschedule ? '행동 시간 변경' : '할 수 있는 한 가지'}</Title>
      {reschedule && action ? <Label>{action.content}</Label> : <>
        <Button label={'예시 사용 · ' + ko.examples[item.category ?? 'other']}
          onPress={() => setContent(ko.examples[item.category ?? 'other'])} />
        <Field label="작은 행동" multiline maxLength={300} value={content} onChangeText={setContent} />
      </>}
      <DateFields value={local} onChange={setLocal} />
      <Button primary label="예약 저장" disabled={task.busy} onPress={save} />
    </>}
  </Screen>;
}
