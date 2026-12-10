import { t } from '@/i18n/ko';

/**
 * 함께하기가 들어올 자리. 지금은 중계 서버 없이는 열리지 않는다는 것만 말한다.
 * 함께하기 작업이 이 파일을 방 만들기·들어가기 화면으로 바꾼다.
 */
export function Lobby() {
  return (
    <div class="lobby">
      <p>{t('lobby.line1')}</p>
      <p>{t('lobby.line2')}</p>
    </div>
  );
}
