/**
 * 연출의 문. 이 폴더의 연출 파일을 전부 읽어 등록한다.
 *
 * 새 연출: 이 폴더에 파일 하나를 더하고 defineFx 를 부른다. 이 파일은 고치지 않는다.
 * (_ 로 시작하는 파일은 연출끼리 같이 쓰는 도구라서 건너뛴다.)
 */
import.meta.glob(['./*.ts', '!./_*.ts', '!./api.ts', '!./registry.ts', '!./system.ts', '!./index.ts'], { eager: true });

export { LAYER } from './api';
export type { DecalKind, DecalOpts, FxHost, RenderLayer } from './api';
export { defineFx, findFx, fxKinds, hasFx } from './registry';
export type { FxApi, FxHandler, FxOptions, FxRandom } from './registry';
export { createFx } from './system';
export type { FxStats, FxSystem, FxSystemOptions } from './system';
