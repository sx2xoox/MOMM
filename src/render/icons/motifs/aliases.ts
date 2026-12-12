/**
 * 다른 이름. 콘텐츠가 id 를 그대로 도안 이름으로 써도 그림이 나오게 한다.
 * 목록(MOTIFS)과 문서의 본이름은 짧은 쪽이다. 여기 이름은 docs/plan/motifs.md 끝에 따로 실린다.
 */
import { aliasMotif } from '../registry';

const also = (target: string, ...names: string[]): void => {
  for (const n of names) aliasMotif(n, target);
};

// 놀이: 긴 이름
also('jwibul', 'jwibulnori');
also('jegi', 'jegichagi');
also('paengi', 'paengichigi');
also('yut', 'yutnori');
also('yeon', 'yeonnalligi');
also('tuho', 'tuhonori');
also('ttakji', 'ttakjichigi');
also('gonggi', 'gongginori');
also('geune', 'geunetagi');
also('gonu', 'gonunori');
also('sseolmae', 'sseolmaetagi');
also('gulleongsoe', 'gulleongsoegulligi');
also('talchum', 'talnori');
also('bulkkot', 'bulkkotnori');
also('chajeon', 'chajeonnori');
also('gossaum', 'gossaumnori');

// 주울 것과 재화: 우리말 소리
also('persimmon', 'hongsi');
also('taffy', 'yeot');
also('firecracker', 'pokjuk');
also('bundle', 'bottari');
also('grain', 'nadal');
also('feather', 'gitteol');
also('goldegg', 'hwanggeumal');
also('sandal', 'jipsin');
also('potlid', 'sotttukkeong');
also('incense', 'hyang');
also('talisman', 'bujeok');
also('lantern', 'chorong');
also('den', 'gul');

// 능력치: 살림과 판 화면이 흔히 쓰는 이름
also('persimmon', 'hp', 'health');
also('fist', 'dmg', 'damage', 'power');
also('sandal', 'speed');
also('potlid', 'shield', 'guard');
also('incense', 'time', 'cooldown');
also('taffy', 'magnet', 'pick');
also('eye', 'crit', 'sight');
also('pouch', 'luck');
also('grain', 'xp');
also('trail', 'footprints');
also('crossedtools', 'tools');
also('sunegg', 'sun');
also('question', 'unknown');
