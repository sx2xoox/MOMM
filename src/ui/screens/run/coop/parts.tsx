/**
 * 판 안 덧판의 함께하기 몫. 혼자 판이면(coopView 가 null) 아무것도 그리지 않는다.
 *
 *  WaitingFor   고르기를 마친 뒤: 아직 고르는 밤손님의 이름
 *  WishMarks    지도: 동무가 바라는 길목 위의 작은 얼굴 (손님이 누르면 방장에게 알린다)
 *  mapHint      지도 아래 한 줄 (방장이 길을 정한다 / 동무가 바라는 길목에 표가 뜬다)
 *  TeamTally    결과: 함께한 밤손님마다 잡은 닭
 *  inCoop       함께하기 판인가 (결과의 단추를 고른다)
 */
import type { JSX } from 'preact';
import { session } from '@/game/session';
import { waitingOn } from '@/game/state';
import { tx } from '@/i18n';
import { t } from '@/i18n/ko';
import { coopView, type CoopView } from '@/net';
import { Characters } from '@/sim/registry';
import { IconCanvas, tipProps } from '@/ui/components';
import { openHub } from '@/ui/state';
import './coop.css';

type Seat = CoopView['players'][number];

/** 결과에서: 판을 닫고 굴의 함께하기 장으로 */
export function toLobby(): void {
  openHub('lobby');
  session.toHub();
}

/** 둘 이상이 함께 연 판인가 */
export function inCoop(): boolean {
  const v = coopView.value;
  return v !== null && v.players.length > 1;
}

function seatOf(v: CoopView | null, slot: number): Seat | undefined {
  return v?.players.find((p) => p.slot === slot);
}

/** 고르기를 마친 뒤 기다리는 판: 아직 고르는 이의 얼굴과 이름 */
export function WaitingFor() {
  const v = coopView.value;
  const who = waitingOn.value.map((s) => seatOf(v, s)).filter((p): p is Seat => p !== undefined);
  return (
    <div class="cwait" aria-live="polite">
      <p class="cwait__line">{t('coop.run.waiting')}</p>
      {who.length > 0 && (
        <ul class="cwait__who">
          {who.map((p) => (
            <li key={p.slot}>
              <span class="cwait__face">
                <IconCanvas icon={{ motif: p.charId }} fill={0.96} />
              </span>
              <span>{t('coop.run.choosing', { name: p.name })}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** 지도 아래 한 줄: 함께하기면 누가 길을 정하는지 (혼자면 null → 지도가 제 줄을 쓴다) */
export function mapHint(): string | null {
  const v = coopView.value;
  if (v === null || v.players.length < 2) return null;
  return v.isHost ? t('coop.run.mapHost') : t('coop.run.mapGuest');
}

/**
 * 동무가 바라는 길목 위에 얼굴을 찍는다. spot(id) 는 지도 칸 안의 길목 자리(px).
 * 한 길목에 여럿이면 옆으로 늘어선다.
 */
export function WishMarks({ spot, stamp }: { spot: (id: number) => { x: number; y: number } | undefined; stamp: number }) {
  const v = coopView.value;
  if (v === null) return null;
  const byNode = new Map<number, Seat[]>();
  for (const [slot, id] of Object.entries(v.wishes)) {
    const p = seatOf(v, Number(slot));
    if (!p || !p.here) continue;
    const list = byNode.get(id) ?? [];
    list.push(p);
    byNode.set(id, list);
  }
  const out: JSX.Element[] = [];
  for (const [id, list] of byNode) {
    const at = spot(id);
    if (!at) continue;
    out.push(
      <span
        key={id}
        class="cwish"
        style={{ left: `${at.x + stamp * 0.42}px`, top: `${at.y - stamp * 0.62}px` }}
        data-wish={id}
        {...tipProps({ name: list.map((p) => p.name).join(' · '), desc: t('coop.run.wish') })}
      >
        {list.map((p) => (
          <span key={p.slot} class={`cwish__face ${p.slot === v.slot ? 'is-me' : ''}`}>
            <IconCanvas icon={{ motif: p.charId }} fill={0.96} />
          </span>
        ))}
      </span>,
    );
  }
  return <>{out}</>;
}

/** 결과: 함께한 밤손님 줄. 자리마다 얼굴 · 이름 · 잡은 닭 (먼저 떠난 이는 그렇다고) */
export function TeamTally() {
  const v = coopView.value;
  if (v === null || v.players.length < 2) return null;
  return (
    <div class="cteam">
      <h3 class="rres__sub">{t('coop.run.team')}</h3>
      <ul class="cteam__list">
        {v.players.map((p) => {
          const name = tx(Characters.find(p.charId)?.name);
          return (
            <li key={p.slot} class={`${p.slot === v.slot ? 'is-me' : ''} ${p.here ? '' : 'is-gone'}`} tabIndex={0} {...tipProps({ name: p.name, desc: name })}>
              <span class="cteam__face">
                <IconCanvas icon={{ motif: p.charId }} fill={0.96} />
              </span>
              <span class="cteam__name">{p.name}</span>
              <span class="cteam__val num">{p.here || p.slot === v.slot ? t('coop.run.kills', { n: p.kills }) : t('coop.run.gone')}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
