import { useEffect, useRef, useState } from 'preact/hooks';
import { tx } from '@/i18n';
import { t } from '@/i18n/ko';
import { Achievements } from '@/sim/registry';
import { Glyph, Meter, Rich, Seal, TextTabs } from '../../components';
import { byOrder, comma, isSecondsCounter } from '../../logic/codex';
import { meta } from '../../meta';

type Filter = 'all' | 'done' | 'todo';

/**
 * 업적: 장부 한 권. 한 줄에 한 가지 일이 적히고, 해낸 일에는 도장이 찍힌다.
 * 감춰진 일은 해내기 전까지 이름도 적히지 않는다.
 */
export function Feats() {
  const save = meta.save.value;
  // 장부의 차례: AchievementDef.order (없으면 id 순으로 뒤에)
  const defs = byOrder(Achievements.all());
  const [filter, setFilter] = useState<Filter>('all');

  // 이 장을 펴면 새 소식 표시는 본 것으로 친다(이번에 펴 있는 동안은 인장이 남는다)
  const freshAtOpen = useRef(save.fresh.filter((id) => Achievements.has(id)));
  useEffect(() => {
    for (const id of freshAtOpen.current) meta.clearFresh(id);
  }, []);

  if (defs.length === 0) return <p class="page-empty">{t('feats.empty')}</p>;

  const rows = defs.map((def) => ({ def, prog: meta.achievementProgress(def.id) }));
  const doneCount = rows.filter((r) => r.prog.done).length;
  const shown = rows.filter((r) => (filter === 'all' ? true : filter === 'done' ? r.prog.done : !r.prog.done));

  return (
    <div class="feats">
      <header class="feats__bar">
        <TextTabs
          items={[
            { id: 'all', label: t('feats.all') },
            { id: 'done', label: t('feats.done') },
            { id: 'todo', label: t('feats.todo') },
          ]}
          value={filter}
          onChange={setFilter}
          label={t('hub.tab.feats')}
        />
        <p class="feats__count num" aria-label={`${t('feats.done')} ${doneCount} / ${defs.length}`}>
          {t('feats.count', { a: doneCount, b: defs.length })}
        </p>
      </header>

      {shown.length === 0 ? (
        <p class="page-empty">{t(filter === 'done' ? 'feats.noneDone' : 'feats.noneLeft')}</p>
      ) : (
        <ol class="feats__list scroll">
          {shown.map(({ def, prog }) => {
            const masked = !!def.hidden && !prog.done;
            const fresh = freshAtOpen.current.includes(def.id);
            return (
              <li key={def.id} class={`feat ${prog.done ? 'is-done' : ''} ${masked ? 'is-masked' : ''}`} tabIndex={0}>
                <span class="feat__mark">
                  {prog.done ? <Seal label={t('seal.done')} size="sm" cut="line" stampIn={fresh} /> : <i class="feat__box" aria-hidden="true" />}
                </span>
                <div class="feat__text">
                  <strong>{masked ? t('feats.hiddenName') : tx(def.name)}</strong>
                  <span>{masked ? t('feats.hiddenDesc') : <Rich text={tx(def.desc)} />}</span>
                </div>
                <div class="feat__prog">
                  {!prog.done && !masked && prog.goal > 1 && (
                    <>
                      <Meter value={prog.value} max={prog.goal} size="sm" label={tx(def.name)} />
                      <span class="num">
                        {isSecondsCounter(def.goal.counter)
                          ? t('feats.hours', { a: comma(Math.floor(prog.value / 3600)), b: comma(Math.floor(prog.goal / 3600)) })
                          : `${comma(prog.value)} / ${comma(prog.goal)}`}
                      </span>
                    </>
                  )}
                </div>
                <div class="feat__reward num">
                  {!masked && !!def.reward?.feathers && (
                    <span aria-label={`${t('res.feathers')} ${def.reward.feathers}`}>
                      <Glyph name="feather" />
                      {comma(def.reward.feathers)}
                    </span>
                  )}
                  {!masked && !!def.reward?.eggs && (
                    <span aria-label={`${t('res.eggs')} ${def.reward.eggs}`}>
                      <Glyph name="egg" />
                      {comma(def.reward.eggs)}
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
