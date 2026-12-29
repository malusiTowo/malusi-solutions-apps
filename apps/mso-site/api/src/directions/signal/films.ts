import type { ServiceSlug } from "@mso-site/core/content";

export type Film = ServiceSlug | "ramp" | "rings" | "waves" | "arrows";

/** A one-bit picture, a row at a time. */
export interface Frame {
  readonly cols: number;
  readonly rows: number;
  readonly dots: Uint8Array;
}

interface Area {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export const blankFrame = (cols: number, rows: number): Frame => ({
  cols,
  rows,
  dots: new Uint8Array(cols * rows),
});

/** The same "random" number for the same dot every time, so films can be replayed. */
const noise = (a: number, b: number) => {
  const value = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return value - Math.floor(value);
};

const set = (frame: Frame, x: number, y: number, on = 1) => {
  const col = Math.round(x);
  const row = Math.round(y);
  if (col < 0 || row < 0 || col >= frame.cols || row >= frame.rows) return;
  frame.dots[row * frame.cols + col] = on;
};

const fill = (frame: Frame, { x, y, w, h }: Area, on = 1) => {
  for (let row = 0; row < Math.round(h); row += 1) {
    for (let col = 0; col < Math.round(w); col += 1) set(frame, x + col, y + row, on);
  }
};

const box = (frame: Frame, area: Area, line = 1) => {
  fill(frame, area);
  fill(
    frame,
    { x: area.x + line, y: area.y + line, w: area.w - 2 * line, h: area.h - 2 * line },
    0,
  );
  for (const [x, y] of [
    [area.x, area.y],
    [area.x + area.w - 1, area.y],
    [area.x, area.y + area.h - 1],
    [area.x + area.w - 1, area.y + area.h - 1],
  ] as const) {
    set(frame, x, y, 0);
  }
};

const ease = (t: number) => 1 - (1 - Math.min(Math.max(t, 0), 1)) ** 3;

type Draw = (frame: Frame, area: Area, seconds: number) => void;

/** Loose dots drift in from the left and leave in straight rows. */
const sorting: Draw = (frame, { x, y, w, h }, seconds) => {
  const lanes = Math.max(2, Math.floor(h / 4));
  const count = Math.floor((w * h) / 11);
  for (let index = 0; index < count; index += 1) {
    const along = (noise(index, 1) + seconds * 0.11) % 1;
    const lane = index % lanes;
    const loose = noise(index, 2) * (h - 1);
    const tidy = ((lane + 0.5) * h) / lanes;
    const settled = ease((along - 0.34) / 0.3);
    const px = x + along * (w - 1);
    const snapped = settled > 0.95 ? x + Math.round((px - x) / 3) * 3 : px;
    set(frame, snapped, y + loose + (tidy - loose) * settled);
    if (settled > 0.95) set(frame, snapped + 1, y + tidy);
  }
};

/** A pocket-sized screen: a list scrolls, and a tap ripples out. */
const pocket: Draw = (frame, area, seconds) => {
  const h = area.h;
  const w = Math.min(Math.round(h * 0.58), area.w);
  const x = area.x + Math.round((area.w - w) / 2);
  box(frame, { x, y: area.y, w, h }, h > 24 ? 2 : 1);
  const pad = h > 24 ? 4 : 2;
  const pitch = h > 24 ? 5 : 3;
  const shift = Math.floor(seconds * 5) % (pitch * 4);
  for (let line = 0; line < h; line += 1) {
    const top = line * pitch - shift;
    if (top < pad || top > h - pad - 2) continue;
    const long = noise(line % 4, 7) > 0.45 ? 1 : 0.6;
    fill(frame, { x: x + pad, y: area.y + top, w: (w - pad * 2) * long, h: pitch > 4 ? 2 : 1 });
  }
  const ripple = (seconds * 0.7) % 1;
  const radius = ripple * h * 0.75;
  for (let angle = 0; angle < Math.PI * 2; angle += 0.04) {
    const px = x + w * 0.6 + Math.cos(angle) * radius;
    const py = area.y + h * 0.62 + Math.sin(angle) * radius;
    if (px >= area.x && px < area.x + area.w && py >= area.y && py < area.y + h) set(frame, px, py);
  }
};

/** Windows that take turns at the front. */
const windows: Draw = (frame, area, seconds) => {
  const step = Math.max(2, Math.round(area.h * 0.13));
  const w = Math.min(Math.round(area.h * 1.15), area.w - step * 4);
  const h = area.h - step * 2;
  const turn = Math.floor(seconds / 1.3);
  const lift = ease((seconds % 1.3) / 0.5);
  for (let depth = 0; depth < 3; depth += 1) {
    const slide = depth === 2 ? (1 - lift) * area.w * 0.5 : 0;
    const at = {
      x: area.x + (area.w - w - step * 4) / 2 + (2 - depth) * step * 2 + slide,
      y: area.y + depth * step,
      w,
      h,
    };
    box(frame, at);
    fill(frame, { x: at.x + 1, y: at.y + 1, w: w - 2, h: area.h > 24 ? 3 : 1 });
    if (depth !== 2) continue;
    const bars = Math.max(3, Math.floor((w - 4) / 4));
    for (let bar = 0; bar < bars; bar += 1) {
      const tall = Math.round((0.25 + 0.7 * noise(bar, turn)) * (h - 9) * lift);
      fill(frame, { x: at.x + 3 + bar * 4, y: at.y + h - 2 - tall, w: 2, h: tall });
    }
  }
};

/** Odd blocks slide in from every side until they make one solid square. */
const joining: Draw = (frame, area, seconds) => {
  const unit = Math.floor(area.h / 4);
  const x = area.x + Math.round((area.w - unit * 4) / 2);
  const y = area.y + Math.round((area.h - unit * 4) / 2);
  const blocks = [
    {
      cells: [
        [0, 0],
        [1, 0],
        [0, 1],
      ],
      from: [-1, 0],
    },
    {
      cells: [
        [2, 0],
        [3, 0],
        [3, 1],
        [3, 2],
      ],
      from: [0, -1],
    },
    {
      cells: [
        [1, 1],
        [2, 1],
        [1, 2],
        [2, 2],
      ],
      from: [1, 0],
    },
    {
      cells: [
        [0, 2],
        [0, 3],
        [1, 3],
      ],
      from: [-1, 0],
    },
    {
      cells: [
        [2, 3],
        [3, 3],
      ],
      from: [0, 1],
    },
  ] as const;
  const clock = seconds % 5;
  for (const [index, block] of blocks.entries()) {
    const near = clock < 4 ? ease((clock - index * 0.42) / 0.7) : 1 - ease((clock - 4) / 0.8);
    const gap = clock > 2.7 && clock < 4 ? 0 : 1;
    const dx = block.from[0] * (1 - near) * area.w * 0.6;
    const dy = block.from[1] * (1 - near) * area.h;
    for (const [cx, cy] of block.cells) {
      fill(frame, {
        x: x + cx * unit + dx,
        y: y + cy * unit + dy,
        w: unit - gap,
        h: unit - gap,
      });
    }
  }
};

/** Sparse at the start, solid by the end. */
const ramp: Draw = (frame, { x, y, w, h }, seconds) => {
  for (let row = 0; row < h; row += 1) {
    for (let col = 0; col < w; col += 1) {
      const level = ((col / w) * 1.08) ** 1.5;
      const flicker = noise(col * 3 + row, Math.floor(seconds * 1.4 + noise(col, row) * 4));
      if (noise(col, row) * 0.86 + flicker * 0.14 < level) set(frame, x + col, y + row);
    }
  }
};

const rings: Draw = (frame, { x, y, w, h }, seconds) => {
  for (let row = 0; row < h; row += 1) {
    for (let col = 0; col < w; col += 1) {
      const far = Math.hypot(col - w * 0.68, row - h * 0.42);
      if ((far - seconds * 3 + 900) % 9 < 3.4) set(frame, x + col, y + row);
    }
  }
};

const waves: Draw = (frame, { x, y, w, h }, seconds) => {
  for (let col = 0; col < w; col += 1) {
    for (let line = -1; line < h / 6 + 1; line += 1) {
      const swell = Math.sin(col * 0.13 + seconds * 1.2 + line * 0.7) * 3.2;
      const top = line * 6 + swell;
      for (let thick = 0; thick < 1 + (line / h) * 22; thick += 1) {
        if (top + thick >= 0 && top + thick < h) set(frame, x + col, y + top + thick);
      }
    }
  }
};

const arrows: Draw = (frame, { x, y, w, h }, seconds) => {
  const middle = (h - 1) / 2;
  const span = Math.round(h * 0.9);
  for (let row = 0; row < h; row += 1) {
    for (let col = 0; col < w; col += 1) {
      const along = col + Math.abs(row - middle) - seconds * 9;
      if (((along % span) + span) % span < span * 0.36) set(frame, x + col, y + row);
    }
  }
};

const films: Record<Film, Draw> = {
  "ai-automation": sorting,
  "mobile-apps": pocket,
  "web-apps": windows,
  "bespoke-systems": joining,
  ramp,
  rings,
  waves,
  arrows,
};

/** Draws on a frame of its own first, so a picture can't spill onto the words beside it. */
export const drawFilm = (film: Film, frame: Frame, area: Area, seconds: number) => {
  const { x, y, w, h } = area;
  const picture = blankFrame(Math.max(w, 0), Math.max(h, 0));
  films[film](picture, { x: 0, y: 0, w, h }, seconds);
  for (const [index, dot] of picture.dots.entries()) {
    if (dot === 1) set(frame, x + (index % picture.cols), y + Math.floor(index / picture.cols));
  }
};
