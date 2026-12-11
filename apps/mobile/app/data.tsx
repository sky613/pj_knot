import { Alert } from 'react-native';
import { router } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { exportData } from '../src/repository';
import { resetData } from '../src/notifications';
import { loadSettings, useApp } from '../src/store';
import { Button, Label, Screen, Title, useTask } from '../src/ui';
import { newExportFile, removeExportFiles } from '../src/export-files';

export default function DataScreen() {
  const task = useTask();

  function share() {
    Alert.alert('평문 JSON을 내보낼까요?', '파일에 걱정 원문과 기록이 들어 있어요. 선택한 앱이나 상대가 내용을 읽을 수 있어요.', [
      { text: '취소', style: 'cancel' },
      { text: '내보내기', onPress: () => task.run(async () => {
        if (!(await Sharing.isAvailableAsync())) {
          Alert.alert('이 기기에서 파일을 공유할 수 없어요.');
          return;
        }
        const data = await exportData();
        const file = newExportFile();
        try {
          file.create();
          file.write(JSON.stringify(data, null, 2));
          await Sharing.shareAsync(file.uri, { mimeType: 'application/json', UTI: 'public.json', dialogTitle: '매듭 기록 내보내기' });
        } finally {
          if (file.exists) file.delete();
        }
      }) },
    ]);
  }

  function erase() {
    Alert.alert('모든 기록을 삭제할까요?', '매듭, 작은 행동, 호흡 기록, 설정과 예약 알림이 사라져요. 삭제한 데이터는 되돌릴 수 없어요.', [
      { text: '취소', style: 'cancel' },
      { text: '전체 삭제', style: 'destructive', onPress: () => task.run(async () => {
        await resetData();
        removeExportFiles();
        await loadSettings();
        useApp.setState(({ epoch, revision }) => ({ epoch: epoch + 1, revision: revision + 1 }));
        router.dismissAll();
        router.replace('/onboarding');
      }) },
    ]);
  }

  return <Screen>
    <Title>데이터 · 개인정보</Title>
    <Label>기록은 이 기기에 암호화하여 저장해요. 앱을 삭제하면 저장된 기록이 사라져요.</Label>
    <Button label="개별 매듭 삭제 또는 보관" onPress={() => router.push('/knots')} />
    <Button label="JSON 내보내기" disabled={task.busy} onPress={share} />
    <Button label="전체 삭제" disabled={task.busy} onPress={erase} />
  </Screen>;
}
