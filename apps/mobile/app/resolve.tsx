import { useCallback, useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { worries } from '../src/repository';
import { useData } from '../src/use-data';
import { syncChanges } from '../src/changes';
import { Button, Field, Label, Screen, Title, useTask } from '../src/ui';

export default function Resolve() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [note, setNote] = useState('');
  const [end, setEnd] = useState<number>();
  const [clock, setClock] = useState(0);
  const load = useCallback(() => worries.get(id), [id]);
  const { value } = useData(load);
  const task = useTask();
  const seconds = end === undefined ? undefined : Math.max(0, Math.ceil((end - clock) / 1000));
  useEffect(() => {
    if (end === undefined || seconds === 0) return;
    const timer = setInterval(() => setClock(performance.now()), 250);
    return () => clearInterval(timer);
  }, [end, seconds === 0]);

  function start() {
    const now = performance.now();
    setClock(now);
    setEnd(now + 600_000);
  }

  if (value?.status !== 'held') return <Screen help><Label>이 매듭을 지금 정리할 수 없어요.</Label></Screen>;
  return <Screen help>
    <Title>지금 해결해 보기</Title>
    <Label>{value.content}</Label>
    {seconds === undefined ? <Button label="10분 타이머 시작" onPress={start} /> : <>
      <Label size={24}>{String(Math.floor(seconds / 60)).padStart(2, '0')}:{String(seconds % 60).padStart(2, '0')}</Label>
      <Button label={seconds === 0 ? '타이머 다시 시작' : '타이머 끄기'} onPress={seconds === 0 ? start : () => setEnd(undefined)} />
    </>}
    <Field label="생각 메모 (이 화면에서만 사용)" value={note} onChangeText={setNote} multiline />
    <Button primary label="정리됐어요" disabled={task.busy} onPress={() => task.run(async () => {
      await worries.move(id, 'resolve');
      await syncChanges();
      router.back();
    })} />
  </Screen>;
}
