import { subjectPainter } from '../subjects';
import type { Subject } from '../subjects';
import { reducedMotion } from '../theme';
import { useCanvas } from './useCanvas';

interface Props {
  subject: Subject;
  class?: string;
  /** 살아 움직이게 (기본: 멈춘 한 장) */
  live?: boolean;
}

/** 밤손님·닭·우두머리의 그림 한 칸. 그림은 꽂아 둔 그림꾼(subjects.ts)이 그린다. */
export function SubjectCanvas({ subject, class: cls, live = false }: Props) {
  const paint = subjectPainter.value;
  const ref = useCanvas(
    (g, w, h, t) => {
      paint(g, subject, w, h, live ? t : 0);
    },
    [paint, subject.kind, subject.id],
    live && !reducedMotion(),
  );
  return <canvas ref={ref} class={`subject-canvas ${cls ?? ''}`} aria-hidden="true" />;
}
