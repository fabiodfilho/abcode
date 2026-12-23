const SVG_NS = 'http://www.w3.org/2000/svg';

const ICON_PATHS = Object.freeze({
  book: [
    ['path', { d: 'M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20' }],
    ['path', { d: 'M8 7h6' }],
    ['path', { d: 'M8 11h4' }],
  ],
  trophy: [
    ['path', { d: 'M6 9H4.5a2.5 2.5 0 0 1 0-5H6' }],
    ['path', { d: 'M18 9h1.5a2.5 2.5 0 0 0 0-5H18' }],
    ['path', { d: 'M4 22h16' }],
    ['path', { d: 'M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22' }],
    ['path', { d: 'M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22' }],
    ['path', { d: 'M18 2H6v7a6 6 0 0 0 12 0V2Z' }],
  ],
  lock: [
    ['rect', { width: '18', height: '11', x: '3', y: '11', rx: '2', ry: '2' }],
    ['path', { d: 'M7 11V7a5 5 0 0 1 10 0v4' }],
  ],
  check: [['path', { d: 'M20 6 9 17l-5-5' }]],
  close: [
    ['path', { d: 'M18 6 6 18' }],
    ['path', { d: 'm6 6 12 12' }],
  ],
  star: [
    [
      'polygon',
      { points: '12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2' },
    ],
  ],
  starFilled: [
    [
      'polygon',
      {
        points: '12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2',
        fill: 'currentColor',
      },
    ],
  ],
  map: [
    ['polygon', { points: '3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21' }],
    ['line', { x1: '9', x2: '9', y1: '3', y2: '18' }],
    ['line', { x1: '15', x2: '15', y1: '6', y2: '21' }],
  ],
  list: [
    ['line', { x1: '8', x2: '21', y1: '6', y2: '6' }],
    ['line', { x1: '8', x2: '21', y1: '12', y2: '12' }],
    ['line', { x1: '8', x2: '21', y1: '18', y2: '18' }],
    ['circle', { cx: '3.5', cy: '6', r: '1', fill: 'currentColor' }],
    ['circle', { cx: '3.5', cy: '12', r: '1', fill: 'currentColor' }],
    ['circle', { cx: '3.5', cy: '18', r: '1', fill: 'currentColor' }],
  ],
  play: [['polygon', { points: '6 3 20 12 6 21 6 3', fill: 'currentColor' }]],
  code: [
    ['polyline', { points: '16 18 22 12 16 6' }],
    ['polyline', { points: '8 6 2 12 8 18' }],
  ],
  arrowLeft: [
    ['path', { d: 'm12 19-7-7 7-7' }],
    ['path', { d: 'M19 12H5' }],
  ],
  arrowRight: [
    ['path', { d: 'M5 12h14' }],
    ['path', { d: 'm12 5 7 7-7 7' }],
  ],
  volumeOn: [
    ['polygon', { points: '11 5 6 9 2 9 2 15 6 15 11 19 11 5' }],
    ['path', { d: 'M15.54 8.46a5 5 0 0 1 0 7.07' }],
    ['path', { d: 'M19.07 4.93a10 10 0 0 1 0 14.14' }],
  ],
  volumeOff: [
    ['polygon', { points: '11 5 6 9 2 9 2 15 6 15 11 19 11 5' }],
    ['line', { x1: '22', x2: '16', y1: '9', y2: '15' }],
    ['line', { x1: '16', x2: '22', y1: '9', y2: '15' }],
  ],
  circle: [['circle', { cx: '12', cy: '12', r: '8' }]],
  shapeTriangle: [['polygon', { points: '12 4 21 19 3 19', fill: 'currentColor', stroke: 'none' }]],
  shapeDiamond: [['polygon', { points: '12 3 21 12 12 21 3 12', fill: 'currentColor', stroke: 'none' }]],
  shapeHexagon: [['polygon', { points: '12 3 20 7.5 20 16.5 12 21 4 16.5 4 7.5', fill: 'currentColor', stroke: 'none' }]],
  shapeStar: [
    [
      'polygon',
      {
        points: '12 3 14.9 8.9 21.4 9.8 16.7 14.4 17.8 20.8 12 17.8 6.2 20.8 7.3 14.4 2.6 9.8 9.1 8.9 12 3',
        fill: 'currentColor',
        stroke: 'none',
      },
    ],
  ],
});

/**
 * Cria um ícone SVG vetorial acessível (aria-hidden="true", currentColor).
 * Elimina completamente o uso de emojis na interface.
 */
export function createIcon(name, { size = 16, className = '', strokeWidth = 2, doc = document } = {}) {
  const svg = doc.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', String(strokeWidth));
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.classList.add('shrink-0');
  if (className) {
    for (const token of className.split(/\s+/).filter(Boolean)) {
      svg.classList.add(token);
    }
  }

  const shapes = ICON_PATHS[name] || ICON_PATHS.circle;
  for (const [tag, attrs] of shapes) {
    const el = doc.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, String(v));
    }
    svg.append(el);
  }
  return svg;
}

/**
 * Converte códigos internos como "U2.3" em rótulos claros e legíveis por humanos
 * e leitores de tela (ex.: "Unidade 3" / "Semana 3, Unidade 3").
 */
export function formatUnitLabel(unitCode, { fallbackOrder = 1, includeWeek = false } = {}) {
  const match = String(unitCode || '')
    .trim()
    .match(/^U(\d+)\.(\d+)$/i);
  if (match) {
    const weekNumber = Number.parseInt(match[1], 10) + 1;
    const unitNumber = Number.parseInt(match[2], 10);
    return {
      weekNumber,
      unitNumber,
      short: `Unidade ${unitNumber}`,
      full: includeWeek ? `Semana ${weekNumber}, Unidade ${unitNumber}` : `Unidade ${unitNumber}`,
    };
  }
  return {
    weekNumber: null,
    unitNumber: fallbackOrder,
    short: `Unidade ${fallbackOrder}`,
    full: `Unidade ${fallbackOrder}`,
  };
}
