import { useCallback, useEffect, useState } from 'react';
import { router } from 'expo-router';
import { type Category, type Filter } from '@knot/domain';
import { ko } from '@knot/localization';
import { worries } from '../../src/repository';
import { useData } from '../../src/use-data';
import { Button, Card, Field, Knot, Label, Options, Screen, Title, categoryOptions, displayDate } from '../../src/ui';

const filters = [['all', '전체'], ['held', '맡겨둔'], ['due', '다시 볼'], ['acting', '작은 행동'], ['finished', '풀어낸']] as const;

export default function Knots() {
  const [filter, setFilter] = useState<Filter>('all');
  const [category, setCategory] = useState<Category | ''>('');
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [ascending, setAscending] = useState(false);
  const [visual, setVisual] = useState(false);
  const [archived, setArchived] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSearch(query), 180);
    return () => clearTimeout(timer);
  }, [query]);
  const load = useCallback(() => worries.list({ filter, category: category || undefined, query: search, ascending, archived }),
    [filter, category, search, ascending, archived]);
  const { value, retry } = useData(load);
  useEffect(() => {
    const timer = setInterval(retry, 15000);
    return () => clearInterval(timer);
  }, [retry]);
  return <Screen>
    <Title>매듭함</Title>
    <Field label="걱정 검색" value={query} onChangeText={setQuery} />
    <Options options={filters} value={filter} onChange={setFilter} />
    <Options options={[[ '', '모든 분류' ], ...categoryOptions] as const} value={category} onChange={setCategory} />
    <Options options={[[ 'recent', '최근 작성순' ], ['old', '오래된 작성순']] as const} value={ascending ? 'old' : 'recent'}
      onChange={(option) => setAscending(option === 'old')} />
    <Options options={[[ 'list', '텍스트 목록' ], ['visual', '매듭 보기']] as const} value={visual ? 'visual' : 'list'}
      onChange={(option) => setVisual(option === 'visual')} />
    <Options options={[[ 'active', '매듭함' ], ['archived', '보관함']] as const} value={archived ? 'archived' : 'active'}
      onChange={(option) => setArchived(option === 'archived')} />
    {!value?.length && <Label>{value ? '표시할 매듭이 없어요.' : '매듭을 불러오는 중이에요.'}</Label>}
    {value?.map((item) => <Card key={item.id}>
      {visual && <Knot color={item.color} status={item.status} size={88} />}
      <Button label={item.content} onPress={() => router.push({ pathname: '/knot/[id]', params: { id: item.id } })} />
      <Label>{item.status === 'held' && item.review_at_utc <= new Date().toISOString()
        ? '다시 볼 매듭' : ko.statuses[item.status]}{item.category ? ' · ' + ko.categories[item.category] : ''}</Label>
      <Label>{displayDate(item.status === 'held' ? item.review_at_utc : item.created_at)}</Label>
    </Card>)}
  </Screen>;
}
