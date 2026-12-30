/** Which part of a picture is shown in a frame of a fixed shape. */
type Size = { width: number; height: number };
/** `x` and `y` are the middle of the frame, from 0 (left, top) to 1. `zoom` 1 just fills the frame. */
export type View = { zoom: number; x: number; y: number };

export const MOST_ZOOM = 5;
export const START: View = { zoom: 1, x: 0.5, y: 0.5 };

const between = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);

function shown(zoom: number, image: Size, aspect: number): Size {
  const width = Math.min(image.width, image.height * aspect) / zoom;
  return { width, height: width / aspect };
}

/** The same view, moved back so that the frame never shows anything outside the picture. */
export function keepInside(view: View, image: Size, aspect: number): View {
  const zoom = between(view.zoom, 1, MOST_ZOOM);
  const { width, height } = shown(zoom, image, aspect);
  const marginX = width / image.width / 2;
  const marginY = height / image.height / 2;
  return { zoom, x: between(view.x, marginX, 1 - marginX), y: between(view.y, marginY, 1 - marginY) };
}

/** The rectangle of the picture that is in the frame, in the picture's own pixels. */
export function visibleRect(view: View, image: Size, aspect: number): Size & { left: number; top: number } {
  const { zoom, x, y } = keepInside(view, image, aspect);
  const { width, height } = shown(zoom, image, aspect);
  return { width, height, left: x * image.width - width / 2, top: y * image.height - height / 2 };
}
