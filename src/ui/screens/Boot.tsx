import { t } from '@/i18n/ko';

/**
 * 글꼴을 기다리는 동안: 종이 한 장, 붓으로 긋는 한 줄. 글꼴이 아직 없으니 글은 쓰지 않는다.
 */
export function Boot() {
  return (
    <section class="boot" role="status" aria-label={t('boot.grinding')}>
      <span class="boot__line" />
    </section>
  );
}
