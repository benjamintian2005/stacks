'use client';

import { useEffect, useRef, useState } from 'react';
import { keepInside, MOST_ZOOM, START, visibleRect, type View } from '@/lib/crop';
import { drawJpeg } from '@/lib/picture';

type Point = { x: number; y: number };
const middle = (points: Point[]): Point => ({ x: points.reduce((sum, p) => sum + p.x, 0) / points.length, y: points.reduce((sum, p) => sum + p.y, 0) / points.length });
const spread = ([a, b]: Point[]) => (b ? Math.hypot(a.x - b.x, a.y - b.y) : 0);

/** Move and zoom a photo until the right part is in the frame. Works with one finger, two fingers, a mouse and the arrow keys. */
export default function CropPhoto({
  image,
  aspect,
  round = false,
  width,
  onDone,
  onCancel,
}: {
  image: HTMLImageElement;
  /** Width divided by height. */
  aspect: number;
  round?: boolean;
  /** Width of the result, in pixels. */
  width: number;
  onDone: (picture: Blob) => Promise<void>;
  onCancel: () => void;
}) {
  const size = { width: image.naturalWidth, height: image.naturalHeight };
  const [view, setView] = useState<View>(START);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const fingers = useRef(new Map<number, Point>());

  useEffect(() => dialogRef.current?.showModal(), []);

  const rect = visibleRect(view, size, aspect);
  /** Moves by a distance on the screen. */
  const move = (x: number, y: number, zoomBy = 1) =>
    setView((before) => {
      const frame = frameRef.current;
      if (!frame) return before;
      const scale = frame.clientWidth / visibleRect(before, size, aspect).width;
      return keepInside({ zoom: before.zoom * zoomBy, x: before.x - x / scale / size.width, y: before.y - y / scale / size.height }, size, aspect);
    });

  const onPointerMove = (e: React.PointerEvent) => {
    if (!fingers.current.has(e.pointerId)) return;
    const before = [...fingers.current.values()];
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const after = [...fingers.current.values()];
    const [from, to] = [middle(before), middle(after)];
    move(to.x - from.x, to.y - from.y, spread(before) > 0 ? spread(after) / spread(before) : 1);
  };
  const letGo = (e: React.PointerEvent) => fingers.current.delete(e.pointerId);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = { ArrowLeft: [20, 0], ArrowRight: [-20, 0], ArrowUp: [0, 20], ArrowDown: [0, -20] }[e.key];
    if (!step) return;
    e.preventDefault();
    move(step[0], step[1]);
  };

  const finish = async () => {
    setBusy(true);
    setError(null);
    try {
      await onDone(await drawJpeg(image, rect, width));
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "That didn't save. Try again.");
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="crop-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onCancel();
      }}
      className="m-auto w-[min(26rem,calc(100vw-1.5rem))] rounded-2xl bg-ground p-4 text-ink backdrop:bg-black/70"
    >
      <h2 id="crop-title" className="title text-2xl">
        Move and zoom
      </h2>
      <div
        ref={frameRef}
        role="group"
        tabIndex={0}
        aria-label="Photo. Drag it, or use the arrow keys, to choose the part to show."
        onKeyDown={onKeyDown}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }}
        onPointerMove={onPointerMove}
        onPointerUp={letGo}
        onPointerCancel={letGo}
        style={{ aspectRatio: aspect }}
        className={`relative mt-3 w-full cursor-grab touch-none select-none overflow-hidden bg-line ${round ? 'rounded-full' : 'rounded-lg'}`}
      >
        {/* The photo is still only on this device, so there is nothing for next/image to do. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={image.src}
          alt=""
          draggable={false}
          className="pointer-events-none absolute max-w-none"
          style={{ width: `${(size.width / rect.width) * 100}%`, left: `${(-rect.left / rect.width) * 100}%`, top: `${(-rect.top / rect.height) * 100}%` }}
        />
      </div>
      <label className="mt-3 flex min-h-11 items-center gap-3 font-bold">
        Zoom
        <input
          type="range"
          min={1}
          max={MOST_ZOOM}
          step={0.01}
          value={view.zoom}
          onChange={(e) => {
            const zoom = Number(e.target.value);
            setView((before) => keepInside({ ...before, zoom }, size, aspect));
          }}
          className="h-11 min-w-0 flex-1 accent-ink"
        />
      </label>
      {error && (
        <p role="alert" className="mt-1 font-semibold text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
      <div className="mt-3 flex gap-2">
        <button type="button" disabled={busy} onClick={onCancel} className="btn btn-quiet flex-1">
          Cancel
        </button>
        <button type="button" disabled={busy} onClick={() => void finish()} className="btn btn-main flex-1">
          {busy ? 'Saving…' : 'Use photo'}
        </button>
      </div>
    </dialog>
  );
}
