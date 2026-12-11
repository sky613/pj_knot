import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { tomorrowAt } from '@knot/domain';
import { firstScheduledAction, worries } from '../../src/repository';
import { useData } from '../../src/use-data';
import { Button, Card, Knot, Label, Screen, Title, displayDate } from '../../src/ui';

async function homeData() {
  const tomorrow = tomorrowAt('09:00').slice(0, 10);
  const [due, first] = await Promise.all([worries.list({ filter: 'due' }), firstScheduledAction(tomorrow)]);
  return { due, first };
}

export default function Today() {
  const [hour, setHour] = useState(() => new Date().getHours());
  const { value, retry } = useData(homeData);
  useEffect(() => {
    const timer = setInterval(() => {
      setHour(new Date().getHours());
      retry();
    }, 30000);
    return () => clearInterval(timer);
  }, [retry]);
  const greeting = hour >= 5 && hour < 11 ? '아침에 들러주셨네요' : hour >= 11 && hour < 18
    ? '잠깐 쉬어가는 오후' : '오늘 마음을 내려놓을 시간';
  return <Screen>
    <Title>{greeting}</Title>
    <Knot animate size={164} />
    <Button primary label="걱정 맡겨두기" onPress={() => router.push('/write')} />
    <Button label="지금 1분 쉬기" onPress={() => router.push('/breathing')} />
    <Card>
      <Label size={19}>다시 살펴볼 매듭</Label>
      {value?.due.length ? value.due.slice(0, 3).map((item) =>
        <Button key={item.id} label={item.content} onPress={() => router.push({ pathname: '/knot/[id]', params: { id: item.id } })} />
      ) : <Label>지금 다시 볼 매듭이 없어요.</Label>}
    </Card>
    <Card>
      <Label size={19}>내일의 첫 행동</Label>
      {value?.first ? <>
        <Label>{displayDate(value.first.scheduled_at_utc)}</Label>
        <Button label={value.first.content} onPress={() => router.push({ pathname: '/knot/[id]', params: { id: value.first.worry_id } })} />
      </> : <Label>내일 예약된 행동이 없어요.</Label>}
    </Card>
  </Screen>;
}
