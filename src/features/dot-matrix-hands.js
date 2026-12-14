/**
 * Hero interativo Dot-Matrix / LED Halftone (mãos em movimento contínuo).
 * Renderizado quadro a quadro em <canvas> usando uma folha 2x2 de mãos
 * como fonte de luminância, com glitch dissolve entre poses, shimmer e
 * desalinhamento periódico de linhas.
 */

export const HANDS_SHEET_URL =
  'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261030_025250_100df7b8-31fd-4614-aa4a-c1b7d5b6b273.png&w=1600&q=85';

export const HAND_RECTS = Object.freeze({
  LA: [0, 0.06, 0.47, 0.4],
  RA: [0.53, 0.06, 0.47, 0.4],
  LB: [0, 0.55, 0.47, 0.4],
  RB: [0.53, 0.55, 0.47, 0.4],
});

export const LOOP_SECONDS = 20;
export const LEVELS = Object.freeze([0, 0.26, 0.52, 0.78, 1]);

const SHEET_ASPECT = (0.4 * 1520) / (0.47 * 2688);
const TILE_WIDTH = 420;

export function clamp(x, min, max) {
  return x < min ? min : x > max ? max : x;
}

export function fract(x) {
  return x - Math.floor(x);
}

export function hash(a, b) {
  return fract(Math.sin(a * 127.1 + b * 311.7) * 43758.5453);
}

export function smoothstep(edge0, edge1, x) {
  const u = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return u * u * (3 - 2 * u);
}

export function mixAt(t, on, off, dur) {
  return smoothstep(on, on + dur, t) * (1 - smoothstep(off, off + dur, t));
}

export function quantiseLevel(v) {
  for (let k = LEVELS.length - 1; k >= 1; k -= 1) {
    if (v >= LEVELS[k] - 0.13) {
      return LEVELS[k];
    }
  }
  return 0;
}

function createTile(img, rect, doc) {
  const [rx, ry, rw, rh] = rect;
  const sx = rx * img.naturalWidth;
  const sy = ry * img.naturalHeight;
  const sw = rw * img.naturalWidth;
  const sh = rh * img.naturalHeight;

  const tile = doc.createElement('canvas');
  tile.width = TILE_WIDTH;
  tile.height = Math.max(1, Math.round(TILE_WIDTH * (sh / sw)));

  const ctx = tile.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, tile.width, tile.height);
  }
  return tile;
}

export function initDotMatrixHands({ canvasId = 'dots', doc = document, win = window } = {}) {
  const canvas = doc.getElementById(canvasId);
  if (!canvas) {
    return null;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return null;
  }

  const fieldA = doc.createElement('canvas');
  const fieldB = doc.createElement('canvas');
  const ctxA = fieldA.getContext('2d', { willReadFrequently: true });
  const ctxB = fieldB.getContext('2d', { willReadFrequently: true });
  if (!ctxA || !ctxB) {
    return null;
  }

  let W = 0;
  let H = 0;
  let DPR = 1;
  let step = 7;
  let rowStep = 14.35;
  let cols = 1;
  let rows = 1;
  let baseRadius = 3.22;
  let seeds = new Float32Array(0);
  let tiles = null;
  let rafId = 0;
  let t0 = null;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    W = Math.max(1, Math.round(rect.width || win.innerWidth || 1280));
    H = Math.max(1, Math.round(rect.height || win.innerHeight || 720));
    DPR = Math.min(2, win.devicePixelRatio || 1);

    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

    step = Math.max(5, W / 205);
    rowStep = step * 2.05;
    cols = Math.max(1, Math.ceil(W / step));
    rows = Math.max(1, Math.ceil(H / rowStep));
    baseRadius = step * 0.46;

    fieldA.width = cols;
    fieldA.height = rows;
    fieldB.width = cols;
    fieldB.height = rows;

    seeds = new Float32Array(cols * rows);
    for (let j = 0; j < rows; j += 1) {
      const rowBias = 0.45 * hash(j * 3.1, 7.7);
      for (let i = 0; i < cols; i += 1) {
        seeds[j * cols + i] = 0.55 * hash(i, j) + rowBias;
      }
    }
  }

  function drawHand(targetCtx, tile, isLeft, angle, portrait) {
    const ph = isLeft ? 0 : Math.PI;
    const hw = W * (portrait ? 0.66 : 0.53);
    const hh = hw * SHEET_ASPECT;
    const cy = H * (portrait ? 0.66 : 0.54);

    const reach = (0.035 * Math.sin(angle + ph) + 0.012 * Math.sin(2 * angle + 1.3 + ph)) * W;
    const scale = 1 + 0.07 * Math.sin(angle + 0.9 + ph);
    const rot = (isLeft ? 1 : -1) * 0.045 * Math.sin(angle + 2.1 + ph);

    const x = isLeft ? reach - W * 0.045 : W - hw + W * 0.045 - reach;
    const pivotX = isLeft ? 0 : W;

    targetCtx.save();
    targetCtx.scale(cols / W, rows / H);
    targetCtx.translate(pivotX, cy);
    targetCtx.rotate(rot);
    targetCtx.scale(scale, scale);
    targetCtx.translate(-pivotX, -cy);
    targetCtx.drawImage(tile, x, cy - hh / 2, hw, hh);
    targetCtx.restore();
  }

  function render(rawTime) {
    if (!tiles || W <= 0 || H <= 0) {
      return;
    }

    const t = ((rawTime % LOOP_SECONDS) + LOOP_SECONDS) % LOOP_SECONDS;
    const angle = (2 * Math.PI * t) / LOOP_SECONDS;
    const portrait = H > W;

    // Preenche campos em branco e desenha poses A e B
    ctxA.fillStyle = '#ffffff';
    ctxA.fillRect(0, 0, cols, rows);
    drawHand(ctxA, tiles.LA, true, angle, portrait);
    drawHand(ctxA, tiles.RA, false, angle, portrait);

    ctxB.fillStyle = '#ffffff';
    ctxB.fillRect(0, 0, cols, rows);
    drawHand(ctxB, tiles.LB, true, angle, portrait);
    drawHand(ctxB, tiles.RB, false, angle, portrait);

    const dataA = ctxA.getImageData(0, 0, cols, rows).data;
    const dataB = ctxB.getImageData(0, 0, cols, rows).data;

    ctx.clearRect(0, 0, W, H);
    const isDarkContrast = doc.body.classList.contains('high-contrast') || doc.body.classList.contains('light-theme');
    ctx.fillStyle = isDarkContrast ? '#f2f2ef' : '#0d0d0d';

    const mL = mixAt(t, 6.2, 14.6, 1.6);
    const mR = mixAt(t, 2.4, 10.4, 1.6);
    const halfCols = cols / 2;
    const tick = Math.floor(t * 7);
    const qxDiv = portrait ? 0.44 : 0.2;
    const qyCenter = portrait ? 0.33 : 0.385;

    ctx.beginPath();

    for (let j = 0; j < rows; j += 1) {
      const py = (j + 0.5) * rowStep;
      const ey = (py / H - qyCenter) / 0.085;
      const shift = hash(j, tick) > 0.965 ? Math.round((hash(tick, j) - 0.5) * 8) : 0;
      const rowOffset = j * cols;

      for (let i = 0; i < cols; i += 1) {
        const seed = seeds[rowOffset + i];
        const m = i < halfCols ? mL : mR;
        const useB = seed < m;

        const si = clamp(i - shift, 0, cols - 1);
        const pixelIndex = (rowOffset + si) * 4;
        const lum = (useB ? dataB[pixelIndex] : dataA[pixelIndex]) / 255;

        let v = clamp((1 - lum - 0.16) / 0.42, 0, 1);
        if (v <= 0) {
          continue;
        }

        if (m > 0.001 && m < 0.999) {
          const dist = Math.abs(seed - m);
          if (dist < 0.12) {
            v *= dist / 0.12;
            if (hash(i + tick, j) <= 0.4) {
              v *= 0.3;
            }
          }
        }

        v *= 0.86 + 0.14 * Math.sin(t * 3.2 + seed * 40);

        const cx = Math.abs((i + 0.5) / cols - 0.5);
        v *= smoothstep(0.035, 0.11, cx);

        const ex = cx / qxDiv;
        v *= smoothstep(0.85, 1.25, Math.hypot(ex, ey));

        const level = quantiseLevel(v);
        if (level === 0) {
          continue;
        }

        const radius = level === LEVELS[1] ? baseRadius * 0.38 : baseRadius * level;
        const px = (i + 0.5) * step;

        ctx.moveTo(px + radius, py);
        ctx.arc(px, py, radius, 0, Math.PI * 2);
      }
    }

    ctx.fill();
  }

  function loop(now) {
    if (t0 === null) {
      t0 = now;
    }
    render((now - t0) / 1000);
    rafId = win.requestAnimationFrame(loop);
  }

  resize();
  win.addEventListener('resize', resize);
  win.__render = render;

  const img = new win.Image();
  img.crossOrigin = 'anonymous';
  img.decoding = 'async';
  img.onload = () => {
    tiles = {
      LA: createTile(img, HAND_RECTS.LA, doc),
      RA: createTile(img, HAND_RECTS.RA, doc),
      LB: createTile(img, HAND_RECTS.LB, doc),
      RB: createTile(img, HAND_RECTS.RB, doc),
    };
    rafId = win.requestAnimationFrame(loop);
  };
  img.src = HANDS_SHEET_URL;

  return Object.freeze({
    render,
    resize,
    destroy() {
      if (rafId) {
        win.cancelAnimationFrame(rafId);
      }
      win.removeEventListener('resize', resize);
    },
  });
}
