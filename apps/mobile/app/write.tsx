import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useController, useForm } from 'react-hook-form';
import { z } from 'zod';
import { categories, colors, tomorrowAt } from '@knot/domain';
import { deviceSchedule, reconcileReminders, requestFirstReminder } from '../src/notifications';
import { worries } from '../src/repository';
import { invalidate, useApp } from '../src/store';
import { useData } from '../src/use-data';
import { Button, DateFields, Field, Knot, Label, Options, Screen, Title, categoryOptions, colorOptions, isFutureLocal, showError, useReducedMotion, useTask } from '../src/ui';

const schema = z.object({
  content: z.string().trim().min(1).max(300),
  category: z.union([z.enum(categories), z.literal('')]),
  intensity: z.enum(['', '1', '2', '3', '4', '5']),
  local: z.string(),
  color: z.enum(colors),
});
type Form = z.infer<typeof schema>;

export default function Write() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const time = useApp((state) => state.settings?.default_review_time ?? '09:00');
  const [saved, setSaved] = useState<Form['color']>();
  const [notificationOff, setNotificationOff] = useState(false);
  const task = useTask();
  const reduced = useReducedMotion();
  const loadedId = useRef<string>(undefined);
  const get = useCallback(() => id ? worries.get(id) : Promise.resolve(null), [id]);
  const { value: item } = useData(get);
  const { control, handleSubmit, reset } = useForm<Form>({ defaultValues: {
    content: '', category: '', intensity: '', local: tomorrowAt(time), color: 'sage',
  } });
  const content = useController({ control, name: 'content' }).field;
  const category = useController({ control, name: 'category' }).field;
  const intensity = useController({ control, name: 'intensity' }).field;
  const local = useController({ control, name: 'local' }).field;
  const color = useController({ control, name: 'color' }).field;
  useEffect(() => {
    if (!item || loadedId.current === item.id) return;
    loadedId.current = item.id;
    reset({
      content: item.content, category: item.category ?? '', intensity: String(item.intensity ?? '') as Form['intensity'],
      local: item.review_local, color: item.color,
    });
  }, [item, reset]);
  useEffect(() => {
    if (!saved || id || notificationOff) return;
    const timer = setTimeout(() => router.replace('/'), reduced ? 1000 : 1700);
    return () => clearTimeout(timer);
  }, [saved, reduced, id, notificationOff]);

  function submit(values: Form) {
    const parsed = schema.safeParse(values);
    if (!parsed.success) return Alert.alert('걱정을 1~300자로 적어 주세요.');
    if (parsed.data.local !== item?.review_local && !isFutureLocal(parsed.data.local)) {
      return Alert.alert('지금 이후의 날짜와 시각을 입력해 주세요.');
    }
    task.run(async () => {
      const { content: text, category: group, intensity: scale, local: date, color: thread } = parsed.data;
      const review = item && date === item.review_local
        ? { local: date, tz: item.review_tz, utc: item.review_at_utc } : deviceSchedule(date);
      await worries.save({ content: text, category: group || null, intensity: scale ? Number(scale) : null, color: thread }, review, id);
      try {
        if (!id && !(await requestFirstReminder())) setNotificationOff(true);
        await reconcileReminders();
      } catch {
        showError();
      }
      invalidate();
      setSaved(thread);
    });
  }
  if (id && item === undefined) return <Screen help><Label>매듭을 불러오는 중이에요.</Label></Screen>;
  if (id && !item) return <Screen help><Label>이 매듭을 찾을 수 없어요.</Label></Screen>;
  if (saved) return <Screen help>
    <Knot transition={id ? undefined : 'tie'} color={saved} size={170} />
    <Title>{id ? '수정했어요.' : '지금 당장 답을 찾지 않아도 괜찮아요.'}</Title>
    {notificationOff && <Label>알림이 꺼져 있어요. 매듭함에서 예약을 확인할 수 있어요.</Label>}
    <Button primary label={id ? '돌아가기' : '오늘로 돌아가기'} onPress={() => id ? router.back() : router.replace('/')} />
  </Screen>;

  return <Screen help>
    <Title>{id ? '매듭 수정' : '무엇이 마음에 걸리나요?'}</Title>
    <Field label="걱정 (최대 300자)" multiline value={content.value} onChangeText={content.onChange} maxLength={300}
      textAlignVertical="top" style={{ minHeight: 124 }} />
    <Label>분류 (선택)</Label>
    <Options options={[[ '', '선택 안 함' ], ...categoryOptions] as const} value={category.value} onChange={category.onChange} />
    <Label>정도 (선택)</Label>
    <Options options={[[ '', '선택 안 함' ], ['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'], ['5', '5']] as const}
      value={intensity.value} onChange={intensity.onChange} />
    <DateFields value={local.value} onChange={local.onChange} />
    <Label>실 색 (선택)</Label>
    <Options options={colorOptions} value={color.value} onChange={color.onChange} />
    <Knot color={color.value} />
    <Button primary label="저장" disabled={task.busy} onPress={() => { void handleSubmit(submit)(); }} />
  </Screen>;
}
