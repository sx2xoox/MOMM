/**
 * 함께하기의 부축 알림. 싸움 위에 떠서 누름을 흘려보낸다(data-pass).
 *  - 내가 쓰러졌으면: 동무가 곁에 서면 일어선다는 한 줄
 *  - 동무가 쓰러졌으면: 누가 쓰러졌는지와 곁에 서 있으면 부축한다는 한 줄 (쓰러진 자리는 화면 가장자리 화살표가 가리킨다)
 *  - [손님] 방장의 편지가 끊겼으면: 닭이 멈춰 선다는 한 줄 (방장의 탭이 오래 가려졌다)
 * 쓰러짐은 coopView(0.2초마다)를 읽는다. 혼자 판에는 뜨지 않는다.
 */
import { phase } from '@/game/state';
import { t } from '@/i18n/ko';
import { coopView } from '@/net';
import { IconCanvas } from '../../../components';
import { ORDER, defineOverlay } from '../overlay';
import '../coop/coop.css';

function Revive() {
  const v = coopView.value;
  if (v === null) return null;
  const me = v.players.find((p) => p.slot === v.slot);
  const others = v.players.filter((p) => p.slot !== v.slot && p.here && p.down);
  return (
    <div class="crev" data-pass role="status" aria-live="polite">
      {v.hostAway && (
        <p class="crev__note" data-host-away>
          {t('coop.toast.hostAway')}
        </p>
      )}
      {me?.down ? (
        <p class="crev__note crev__note--me">{t('coop.run.downMe')}</p>
      ) : (
        others.map((p) => (
          <p key={p.slot} class="crev__note" data-down={p.slot}>
            <span class="crev__face">
              <IconCanvas icon={{ motif: p.charId }} fill={0.96} />
            </span>
            <b>{t('coop.run.downOther', { name: p.name })}</b>
            <span>{t('coop.run.downOtherDo')}</span>
          </p>
        ))
      )}
    </div>
  );
}

defineOverlay({
  id: 'revive',
  order: ORDER.guide - 1,
  when: () => phase.value === 'combat' && (coopView.value?.hostAway === true || (coopView.value?.players.some((p) => p.down && p.here) ?? false)),
  Component: Revive,
});
