/**
 * 소리 자동 등록.
 * 이 폴더에 .ts 파일을 두고 defineSound 를 부르면 들어간다. 이 파일은 고치지 않는다.
 * 이름이 _ 로 시작하는 파일은 여러 소리가 함께 쓰는 재료다(자동 등록 대상 아님).
 */
const modules = import.meta.glob(['./*.ts', '!./index.ts', '!./_*.ts'], { eager: true });

export const soundFiles: string[] = Object.keys(modules).sort();
