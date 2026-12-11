import { Alert } from 'react-native';
import { reconcileReminders } from './notifications';
import { invalidate } from './store';

export async function syncChanges() {
  invalidate();
  try {
    await reconcileReminders();
  } catch {
    Alert.alert('매듭함에 변경을 저장했어요.', '알림을 맞추지 못했어요. 앱이 다시 활성화되면 재시도해요.');
  }
}
