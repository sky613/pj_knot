import { router } from 'expo-router';
import { Button, Knot, Label, Screen, Title } from '../../src/ui';

export default function Minute() {
  return <Screen>
    <Knot color="lavender" size={152} />
    <Title>1분 호흡</Title>
    <Label>4초 들이쉬고 6초 내쉬는 호흡을 여섯 번 반복해요.</Label>
    <Button primary label="호흡 준비하기" onPress={() => router.push('/breathing')} />
  </Screen>;
}
