'use client';

import { useEffect, useRef, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { COLORWAYS } from '@/lib/colorways';
import { MODELS, type ModelId } from '@/lib/models';
import { showName, type Playing } from '@/lib/shows';
import type { Tone } from '@/lib/tone';
import { useStore } from '@/state/store';
import { Button } from './controls';
import { led } from './Preview';
import { useTone } from './tone';

/*
 * A small window that stays on top. It shows what the keys show, but it's there
 * for the browser: a page with a window in view isn't slowed down.
 */

/** Not in TypeScript's list yet. */
interface PictureInPicture {
  requestWindow(size: { width: number; height: number }): Promise<Window>;
}
const pictureInPicture = (): PictureInPicture | undefined => (globalThis as { documentPictureInPicture?: PictureInPicture }).documentPictureInPicture;

export const canPopOut = () => pictureInPicture() !== undefined;

/** Has to come from a click. */
export async function popOut(): Promise<void> {
  const { width, height } = MODELS[useStore.getState().model];
  const wide = 400;
  // Someone may have closed it, or the browser said no. Then it goes on as it was.
  const mini = await pictureInPicture()?.requestWindow({ width: wide, height: Math.round((wide * (height + 1.2)) / (width + 1.2)) + 48 }).catch(() => null);
  if (!mini) return;
  const { head, documentElement: html } = mini.document;
  html.lang = 'en';
  html.className = document.documentElement.className;
  for (const from of document.querySelectorAll<HTMLElement>('link[rel=stylesheet], style')) {
    const copy = mini.document.importNode(from, true);
    if (from instanceof HTMLLinkElement) (copy as HTMLLinkElement).href = from.href;
    head.append(copy);
  }
  mini.addEventListener('pagehide', () => useStore.setState((s) => (s.mini === mini ? { mini: null } : s)));
  useStore.setState({ mini });
}

export function Mini() {
  const { mini, live, model, colorway, device, stopShow } = useStore();
  const tone = useTone();
  // It's about the animation, so it goes with it.
  useEffect(() => {
    if (!live) mini?.close();
  }, [mini, live]);
  useEffect(() => () => useStore.getState().mini?.close(), []);
  if (!mini || !live) return null;
  const look = COLORWAYS[colorway].dim;
  const linked = device.status === 'ready' || device.status === 'writing';
  return createPortal(
    <div className="mini" style={Object.fromEntries(Object.entries(look).map(([k, v]) => [`--${k}`, v])) as CSSProperties}>
      <title>{`${showName(live.id)} on your keyboard`}</title>
      <Lights key={model} at={mini} model={model} show={live.show} tone={tone} />
      <p>
        <strong>{showName(live.id)}</strong>
        {!linked && 'Keyboard not connected'}
        <Button onClick={stopShow}>Stop</Button>
      </p>
    </div>,
    mini.document.body,
  );
}

function Lights({ at, model, show, tone }: { at: Window; model: ModelId; show: Playing; tone: Tone }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current!;
    const ctx = el.getContext('2d')!;
    const { keys, width, height } = MODELS[model];
    let drawn = '';
    const draw = () => {
      const [w, h] = [el.clientWidth, el.clientHeight].map((v) => Math.round(v * at.devicePixelRatio));
      const now = `${show.version} ${w} ${h}`;
      if (!w || !h || now === drawn) return;
      drawn = now;
      if (el.width !== w || el.height !== h) Object.assign(el, { width: w, height: h });
      // With room around it for the light.
      const pitch = Math.min(w / (width + 1.2), h / (height + 1.2));
      const gap = pitch * 0.08;
      const [x0, y0] = [(w - width * pitch) / 2, (h - height * pitch) / 2];
      ctx.clearRect(0, 0, w, h);
      keys.forEach((k, i) => {
        ctx.fillStyle = led(tone, show.out, i);
        ctx.beginPath();
        ctx.roundRect(x0 + k.x * pitch + gap, y0 + k.y * pitch + gap, k.w * pitch - 2 * gap, k.h * pitch - 2 * gap, pitch * 0.16);
        ctx.fill();
      });
      // The light around them, from the same picture.
      ctx.globalCompositeOperation = 'destination-over';
      ctx.filter = `blur(${pitch * 0.35}px) saturate(1.4)`;
      ctx.drawImage(el, 0, 0);
      ctx.filter = 'none';
      ctx.globalCompositeOperation = 'source-over';
    };
    draw();
    // There are only a few pictures a second, so there's no need to look at every frame of the screen.
    const timer = at.setInterval(draw, 40);
    return () => at.clearInterval(timer);
  }, [at, model, show, tone]);
  return <canvas ref={canvas} aria-hidden />;
}
