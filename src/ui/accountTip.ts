import { tx } from '@/i18n';
import { t } from '@/i18n/ko';
import { accountTotalsAt } from '@/meta/account';
import type { TipContent } from './components/Tooltip';
import { comma } from './logic/codex';
import { meta } from './meta';

/**
 * 밤눈 풍선 (굴의 장부 머리와 판 결과가 같이 쓴다): 이름 + "57/116 모으면 체력 +2" 한 줄,
 * 더 보기에 지금까지 는 것. 밤눈은 천천히 차오르니 다음 단계까지 얼마 남았는지를 숫자로 보인다.
 */
export function accountTip(): TipContent {
  const info = meta.accountInfo();
  const next = meta.accountGainLines(info.level + 1)[0];
  const totals = accountTotalsAt(info.level).map((l) => tx(l));
  return {
    name: t('home.accountLevel', { n: info.level }),
    desc: next ? t('res.accountNext', { a: comma(info.into), b: comma(info.need), gain: next }) : t('res.accountTip'),
    detail: totals.length > 0 ? totals : [t('res.accountTip')],
  };
}
