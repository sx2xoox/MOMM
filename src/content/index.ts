/**
 * 콘텐츠 자동 등록.
 * 이 폴더 아래에 .ts 파일을 두면 게임에 들어간다. 이 파일은 고치지 않는다.
 * 이름이 _ 로 시작하는 파일과 폴더(_lib/ 같은 것)는 여러 콘텐츠가 함께 쓰는 도우미다.
 * 자동 등록 대상이 아니니 필요한 쪽에서 import 한다.
 */
const modules = import.meta.glob(['./**/*.ts', '!./index.ts', '!./**/_*.ts', '!./**/_*/**'], { eager: true });

export const contentFiles: string[] = Object.keys(modules).sort();
