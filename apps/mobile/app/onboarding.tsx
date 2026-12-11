import { useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Field, Knot, Label, Screen, Title, timePattern, usePalette, useTask } from '../src/ui';
import { changeSettings } from '../src/store';

const pages = [
  ['걱정을 잠시 맡겨두세요', '마음에 걸리는 일을 적고, 나중에 다시 살펴볼 시간을 정해요.'],
  ['지금은 숨을 쉬어도 좋아요', '1분 동안 천천히 숨을 쉬어 보세요. 원할 때 언제든 멈출 수 있어요.'],
  ['언제 다시 볼까요?', '새 매듭의 기본 확인 시간은 다음 날 이 시각이에요.'],
] as const;

export default function Onboarding() {
  const [step, setStep] = useState(0);
  const [time, setTime] = useState('09:00');
  const task = useTask();
  const palette = usePalette();
  return <SafeAreaView style={{ flex: 1, backgroundColor: palette.background }}>
    <Screen>
      <Knot animate color={step === 1 ? 'lavender' : 'sage'} size={152} />
      <Title>{pages[step][0]}</Title>
      <Label>{pages[step][1]}</Label>
      {step === 2 && <Field label="기본 확인 시각 (HH:mm)" value={time} onChangeText={setTime} maxLength={5} />}
      {step < 2 ? <Button primary label="다음" onPress={() => setStep(step + 1)} /> :
        <Button primary label="시작하기" disabled={!timePattern.test(time) || task.busy}
          onPress={() => task.run(() => changeSettings({ default_review_time: time, onboarding_completed_at: new Date().toISOString() }))} />}
      {step > 0 && <Button label="이전" onPress={() => setStep(step - 1)} />}
    </Screen>
  </SafeAreaView>;
}
