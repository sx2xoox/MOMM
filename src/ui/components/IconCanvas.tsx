import type { IconSpec } from '@/render/look';
import { icons } from '../icons';
import { useCanvas } from './useCanvas';

interface Props {
  icon: IconSpec;
  class?: string;
  /** 칸에서 그림이 차지하는 비율 (기본 1) */
  fill?: number;
}

/** 도안 하나를 칸 크기에 맞춰 그린다. 도안 묶음(IconApi)이 바뀌면 다시 그린다. */
export function IconCanvas({ icon, class: cls, fill = 1 }: Props) {
  const api = icons.value;
  const ref = useCanvas(
    (g, w, h) => {
      api.draw(g, icon, w / 2, h / 2, Math.min(w, h) * fill);
    },
    [api, icon.motif, icon.variant, icon.tint, fill],
  );
  return <canvas ref={ref} class={`icon-canvas ${cls ?? ''}`} aria-hidden="true" />;
}
