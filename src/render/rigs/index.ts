/**
 * 리그 등록소. 폴더에 파일을 두면 실린다. 이 파일은 고치지 않는다.
 *
 *   creatures/<id>.ts  밤손님 몸      → creatureRigs[id]   (CharacterDef.rig)
 *   weapons/<id>.ts    손에 든 연장    → heldRigs[id]       (WeaponDef.held)
 *   props/<id>.ts      싸움터 소품    → propRigs[id]       (PropDef.rig)
 *   allies/<id>.ts     아군          → allyRigs[id]       (AllyDef.rig)
 *   bosses/<id>.ts     우두머리 덧그림 → bossOverlays[id]   (BossDef.overlay)
 *
 * 파일 이름이 곧 이름이다. 리그는 `export default` 하거나 `export const rig` 로 내보낸다.
 * 이름이 _ 로 시작하는 파일은 여러 리그가 함께 쓰는 도우미라 싣지 않는다.
 */
import type { AllyRig, BossOverlayRig, CreatureRig, HeldRig, PropRig } from './api';

interface RigModule<T> {
  default?: T;
  rig?: T;
}

function collect<T>(modules: Record<string, RigModule<T>>): Record<string, T> {
  const out: Record<string, T> = {};
  for (const path of Object.keys(modules).sort()) {
    const mod = modules[path]!;
    const rig = mod.default ?? mod.rig;
    if (!rig) continue;
    out[path.slice(path.lastIndexOf('/') + 1).replace(/\.ts$/, '')] = rig;
  }
  return out;
}

export const creatureRigs: Record<string, CreatureRig> = collect(
  import.meta.glob<RigModule<CreatureRig>>(['./creatures/*.ts', '!./creatures/_*.ts'], { eager: true }),
);

export const heldRigs: Record<string, HeldRig> = collect(
  import.meta.glob<RigModule<HeldRig>>(['./weapons/*.ts', '!./weapons/_*.ts'], { eager: true }),
);

export const propRigs: Record<string, PropRig> = collect(
  import.meta.glob<RigModule<PropRig>>(['./props/*.ts', '!./props/_*.ts'], { eager: true }),
);

export const allyRigs: Record<string, AllyRig> = collect(
  import.meta.glob<RigModule<AllyRig>>(['./allies/*.ts', '!./allies/_*.ts'], { eager: true }),
);

/** 우두머리 덧그림. 우두머리를 짓는 쪽이 bosses/ 에 파일을 더해 채운다 */
export const bossOverlays: Record<string, BossOverlayRig> = collect(
  import.meta.glob<RigModule<BossOverlayRig>>(['./bosses/*.ts', '!./bosses/_*.ts'], { eager: true }),
);
