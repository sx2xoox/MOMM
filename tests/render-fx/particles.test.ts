import { describe, expect, it } from 'vitest';
import { PARTICLE_CAP, Particles, PKind, secondTone } from '@/render/particles';

const SPEC = { speed: [40, 120], up: [60, 160], z: [4, 12] } as const;

describe('입자 통', () => {
  it('자리 수를 넘겨 뿌려도 넘치지 않는다', () => {
    const p = new Particles();
    for (let i = 0; i < 40; i++) p.burst('feather', 0, 0, 200, SPEC, '#f3ead8');
    expect(p.count).toBe(PARTICLE_CAP);
    expect(p.load).toBe(1);
    // 꽉 찬 뒤의 부스러기는 버려진다
    expect(p.spawn(PKind.dust, 0, 0, 0, 0, 0, 0, 1, 4, '#ffffff')).toBe(-1);
    // 고리 같은 큰 꼴은 부스러기를 밀어내고 들어간다
    p.ring(0, 0, 80, '#ffffff');
    expect(p.count).toBe(PARTICLE_CAP);
  });

  it('수명이 다하면 자리를 내준다', () => {
    const p = new Particles(64);
    p.burst('spark', 0, 0, 20, { speed: [10, 20], life: [0.1, 0.2] }, '#ffffff');
    expect(p.count).toBe(20);
    for (let i = 0; i < 10; i++) p.update(1 / 60);
    expect(p.count).toBeGreaterThan(0);
    for (let i = 0; i < 10; i++) p.update(1 / 60);
    expect(p.count).toBe(0);
  });

  it('늦게 나타나는 입자는 기다리는 동안 수명이 줄지 않는다', () => {
    const p = new Particles(16);
    p.burst('spark', 0, 0, 1, { life: [0.1, 0.1], delay: [0.5, 0.5] }, '#ffffff');
    for (let i = 0; i < 30; i++) p.update(1 / 60);
    expect(p.count).toBe(1);
    for (let i = 0; i < 8; i++) p.update(1 / 60);
    expect(p.count).toBe(0);
  });

  it('먹방울은 바닥에 닿으면 자국을 남기고 사라진다', () => {
    const p = new Particles(32);
    const splats: number[] = [];
    p.onSplat = (x) => splats.push(x);
    p.burst('ink', 5, 0, 6, { speed: [0, 0], up: [40, 80], z: [4, 8], life: [3, 3] }, '#15110f');
    for (let i = 0; i < 120; i++) p.update(1 / 60);
    expect(splats.length).toBe(6);
    expect(p.count).toBe(0);
  });

  it('깃털은 내려앉아 잠깐 머문 뒤 사라진다', () => {
    const p = new Particles(32);
    p.burst('feather', 0, 0, 8, SPEC, '#b5713a');
    for (let i = 0; i < 30; i++) p.update(1 / 60);
    expect(p.count).toBe(8);
    for (let i = 0; i < 300; i++) p.update(1 / 60);
    expect(p.count).toBe(0);
  });

  it('통을 오래 굴려도 자리 수는 그대로다', () => {
    const p = new Particles(256);
    for (let f = 0; f < 600; f++) {
      if (f % 3 === 0) p.burst('feather', f, 0, 12, SPEC, f % 2 ? '#f3ead8' : '#2a2522');
      if (f % 7 === 0) p.ring(0, 0, 60, '#e2472b', { hard: true });
      p.update(1 / 60);
      expect(p.count).toBeLessThanOrEqual(256);
    }
    expect(p.cap).toBe(256);
  });

  it('그늘빛: 밝은 색은 어두워지고 어두운 색은 밝아진다', () => {
    const lum = (c: string): number => parseInt(c.slice(1, 3), 16) + parseInt(c.slice(3, 5), 16) + parseInt(c.slice(5, 7), 16);
    expect(lum(secondTone('#f3ead8'))).toBeLessThan(lum('#f3ead8'));
    expect(lum(secondTone('#2a2522'))).toBeGreaterThan(lum('#2a2522'));
    expect(secondTone('rgba(0,0,0,1)')).toBe('rgba(0,0,0,1)');
  });
});
