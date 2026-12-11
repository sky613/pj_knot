import { Linking } from 'react-native';
import { contacts } from '../src/support';
import { Button, Label, Screen, Title, useTask } from '../src/ui';

export default function Help() {
  const task = useTask();
  return <Screen>
    <Title>도움말 · 위기 지원</Title>
    <Label>매듭은 의료 서비스가 아니에요. 지금 위험하거나 긴급한 도움이 필요하면 아래 연락처를 이용해 주세요.</Label>
    {contacts.map(({ label, number }) => <Button key={number} label={label + ' ' + number} disabled={task.busy}
      onPress={() => task.run(() => Linking.openURL('tel:' + number))} />)}
  </Screen>;
}
