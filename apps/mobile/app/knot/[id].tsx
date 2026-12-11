import { useCallback, useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { tomorrowAt, type Event } from '@knot/domain';
import { ko } from '@knot/localization';
import { deviceSchedule, requestFirstReminder } from '../../src/notifications';
import { currentAction, worries } from '../../src/repository';
import { syncChanges } from '../../src/changes';
import { useApp } from '../../src/store';
import { useData } from '../../src/use-data';
import { Button, Card, DateFields, Knot, Label, Screen, Title, displayDate, isFutureLocal, showError, useTask } from '../../src/ui';

export default function Detail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const time = useApp((state) => state.settings?.default_review_time ?? '09:00');
  const [mode, setMode] = useState<Event | 'change'>();
  const [local, setLocal] = useState(() => tomorrowAt(time));
  const [untying, setUntying] = useState(false);
  const [now, setNow] = useState(() => new Date().toISOString());
  const task = useTask();
  const load = useCallback(() => Promise.all([worries.get(id), currentAction(id)]), [id]);
  const { value } = useData(load);
  const [item, action] = value ?? [];
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date().toISOString()), 10000);
    return () => clearInterval(timer);
  }, []);
  if (!item) return <Screen help><Label>{value ? '이 매듭을 찾을 수 없어요.' : '매듭을 불러오는 중이에요.'}</Label></Screen>;
  const worry = item;

  function open(next: typeof mode, date = tomorrowAt(time)) {
    setLocal(date);
    setMode(next);
  }

  function apply(event: Event) {
    task.run(async () => {
      await worries.move(id, event);
      if (event === 'complete') setUntying(true);
      await syncChanges();
    });
  }

  function setReview() {
    if (!mode || !isFutureLocal(local)) return Alert.alert('지금 이후의 날짜와 시각을 입력해 주세요.');
    const schedule = deviceSchedule(local);
    task.run(async () => {
      if (mode === 'change') await worries.save(worry, schedule, id);
      else await worries.move(id, mode, schedule);
      setUntying(false);
      setMode(undefined);
      try {
        if (!(await requestFirstReminder())) Alert.alert('알림이 꺼져 있어요.', '매듭함에서 예약을 확인할 수 있어요.');
      } catch { showError(); }
      await syncChanges();
    });
  }

  function remove() {
    Alert.alert('이 매듭을 삭제할까요?', '연결된 작은 행동과 예약도 삭제돼요.', [
      { text: '취소', style: 'cancel' },
      { text: '삭제', style: 'destructive', onPress: () => task.run(async () => {
        await worries.remove(id);
        await syncChanges();
        if (router.canGoBack()) router.back();
        else router.replace('/knots');
      }) },
    ]);
  }
  return <Screen help>
    <Knot status={untying ? 'resolved' : item.status} color={item.color} size={140} transition={untying ? 'untie' : undefined} />
    <Title>{item.content}</Title>
    <Label>{ko.statuses[item.status]}{item.category ? ' · ' + ko.categories[item.category] : ''}</Label>
    {item.intensity !== null && <Label>정도 {item.intensity}/5</Label>}
    {item.status === 'held' && <Label>다시 볼 시각 {displayDate(item.review_at_utc)}</Label>}
    {item.archived_at !== null && <Label>보관함에 있는 매듭이에요.</Label>}
    {item.status === 'held' && <>
      {item.review_at_utc <= now && <Button primary label="나중에 다시 보기" onPress={() => open('postpone')} />}
      <Button label="작은 행동으로 바꾸기" onPress={() => router.push({ pathname: '/action', params: { id } })} />
      <Button label="지금 해결해 보기" onPress={() => router.push({ pathname: '/resolve', params: { id } })} />
      <Button label="그냥 놓아주기" disabled={task.busy} onPress={() => apply('release')} />
      {item.review_at_utc > now && <Button label="확인 시간 변경" onPress={() => open('change', item.review_local)} />}
    </>}
    {item.status === 'acting' && action && <Card>
      <Label>{action.content}</Label>
      <Label>{displayDate(action.scheduled_at_utc)}</Label>
      <Button primary label="행동 완료" disabled={task.busy} onPress={() => apply('complete')} />
      <Button label="행동 시간 변경" onPress={() => router.push({ pathname: '/action', params: { id, reschedule: '1' } })} />
      <Button label="하지 않기로 함" disabled={task.busy} onPress={() => Alert.alert('매듭을 어떻게 할까요?', undefined, [
        { text: '취소', style: 'cancel' }, { text: '다시 맡기기', onPress: () => open('rehold') },
        { text: '놓아주기', onPress: () => apply('skipRelease') },
      ])} />
    </Card>}
    {(item.status === 'released' || item.status === 'resolved') &&
      <Button primary label="다시 꺼내기" onPress={() => open('reopen')} />}
    {mode && <Card>
      <Label>새 확인 시간</Label>
      <DateFields value={local} onChange={setLocal} />
      <Button primary label="예약 저장" disabled={task.busy} onPress={setReview} />
      <Button label="취소" onPress={() => setMode(undefined)} />
    </Card>}
    <Button label="1분 쉬기" onPress={() => router.push({ pathname: '/breathing', params: { id } })} />
    <Button label="수정" onPress={() => router.push({ pathname: '/write', params: { id } })} />
    <Button label={item.archived_at ? '보관 해제' : '보관'} disabled={task.busy}
      onPress={() => task.run(async () => { await worries.archive(id, !worry.archived_at); await syncChanges(); })} />
    <Button label="삭제" disabled={task.busy} onPress={remove} />
  </Screen>;
}
