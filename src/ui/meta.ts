/**
 * 굴(저장·밤눈·살림)로 가는 단 하나의 길. 화면은 전부 여기서 meta 를 가져온다.
 * 개발 서버에서 견본을 볼 때(?fixtures, ?save=…)만 저장소를 건드리지 않는 굴로 바꿔 끼운다.
 */
import { meta as real } from '@/meta';
import type { Meta } from '@/meta';
import { sandboxMeta } from './dev/sandbox';

export const meta: Meta = (import.meta.env.DEV ? sandboxMeta() : null) ?? real;
