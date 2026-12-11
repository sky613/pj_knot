export const ko = {
  tabs: { today: '오늘', knots: '매듭함', breathe: '1분', space: '나의 공간' },
  categories: { work: '일', relationship: '관계', health: '건강', money: '돈', future: '미래', mistake: '실수', other: '기타' },
  examples: {
    work: '가장 먼저 확인할 파일 하나 열기',
    relationship: '전하고 싶은 말 한 문장 적기',
    health: '궁금한 점 한 가지 적어두기',
    money: '확인할 지출 한 건 살펴보기',
    future: '내일 확인할 정보 하나 정하기',
    mistake: '다음에 바꿀 수 있는 부분 한 가지 적기',
    other: '5분 안에 할 수 있는 일 한 가지 정하기',
  },
  statuses: { held: '맡겨둔 매듭', acting: '작은 행동', released: '놓아준 매듭', resolved: '정리된 매듭' },
  notification: '맡겨두었던 매듭을 살펴볼 시간이에요.',
  help: '도움말 · 위기 지원',
  error: '작업을 마치지 못했어요. 다시 시도해 주세요.',
};
export type TranslationKeys = typeof ko;
export const en: Partial<Record<keyof TranslationKeys, unknown>> = {};
