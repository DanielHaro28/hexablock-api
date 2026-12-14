// D2 supplies each class box and its typography. Arrange them on fixed radii
// so the same module occupies the same sector through all four layers.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const radii = [730, 1150, 1740, 2340];
const sectors = [
  'leaderboard',
  'common',
  'progress',
  'users',
  'wallet',
  'health',
  'levels',
  'auth',
];
const step = 54;
const width = 344;
const height = 44;
const navy = '#152C47';

export function renderArchitecture(classes, layers) {
  const source = ['# Generado por render.mjs. rings.mjs aplica la disposición circular.'];
  const svg = [];
  const boxes = [];
  const text = (x, y, value, size, color) =>
    svg.push(
      `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central" font-family="Arial,sans-serif" font-weight="bold" font-size="${size}" fill="${color}">${value}</text>`,
    );
  function arrow(x, y, endX, endY) {
    svg.push(
      `<path d="M${x} ${y} L${endX} ${endY}" stroke="#526986" stroke-width="5" fill="none" marker-end="url(#tip)"/>`,
    );
  }
  for (let i = 3; i >= 0; i--) {
    const [name, color, fill] = layers[i];
    svg.push(`<circle r="${radii[i]}" fill="${fill}" stroke="${color}" stroke-width="4"/>`);
    text(0, 48 - radii[i], i + 1 + ' · ' + name, 40, color);
    source.push(`L${i}: "${name}" {\n  style: { fill: "${fill}"; stroke: "${color}" }`);
    for (const item of classes.filter((x) => x.layer === i)) {
      source.push(
        `  ${item.name}: {width: ${width}; height: ${height}; style: {fill: "#FFFFFF"; stroke: "${color}"; border-radius: 8; font-size: 18; font-color: "${color}"}}`,
      );
    }
    source.push('}');
  }
  const stacks = new Map();
  for (let i = 0; i < 4; i++) {
    const groups = Map.groupBy(
      classes.filter((x) => x.layer === i),
      (x) => (x.group === 'core' ? 'common' : x.group),
    );
    for (const [group, nodes] of groups) {
      const sector = sectors.indexOf(group);
      if (sector < 0) throw Error('Assign a sector to ' + group);
      const angle = (sector * Math.PI) / 4;
      const r = [440, 940, 1445, 2040][i];
      let x = Math.round(Math.sin(angle) * r),
        y = Math.round(-Math.cos(angle) * r);
      if (i === 0 && group === 'common') {
        x = 0;
        y = 45;
      }
      if (i === 0 && group === 'leaderboard') y = -465;
      if (i === 0 && group === 'wallet') y = 485;
      const half = (nodes.length * step + 38) / 2;
      const top = y - half;
      const color = layers[i][1];
      text(x, top + 16, (i === 3 && group === 'common' ? 'core' : group).toUpperCase(), 23, color);
      for (const [j, node] of nodes.entries()) {
        const cy = top + 38 + step * (j + 0.5);
        const far = Math.hypot(Math.abs(x) + width / 2, Math.abs(cy) + height / 2);
        const near = Math.hypot(
          Math.max(0, Math.abs(x) - width / 2),
          Math.max(0, Math.abs(cy) - height / 2),
        );
        if (far >= radii[i] || (i && near <= radii[i - 1]))
          throw Error('Ring boundary: ' + node.name);
        if (boxes.some((b) => Math.abs(b.x - x) < width && Math.abs(b.cy - cy) < height))
          throw Error('Overlap: ' + node.name);
        boxes.push({ node, x, cy });
      }
      // Connect sector boundaries along their common radius, outside all labels.
      if (i !== 0 || group !== 'common') {
        const distance = Math.hypot(x, y);
        const ux = x / distance,
          uy = y / distance;
        const clearance = Math.min(width / 2 / Math.abs(ux), half / Math.abs(uy)) + 15;
        const inner = stacks.get(group);
        if (inner) {
          const from = distance - clearance,
            to = inner + 8;
          if (group === 'leaderboard') arrow(0, -from, 0, -radii[i - 1] - 12);
          else if (from > to + 20) arrow(ux * from, uy * from, ux * to, uy * to);
        }
        stacks.set(group, distance + clearance);
      }
    }
  }
  source.push(
    'client: "HexaBlock · Flutter"',
    'proxy: Caddy',
    'db: PostgreSQL',
    'contracts: "OpenAPI · JSON Schema"',
    'data: "Niveles · economía · catálogo"',
    'client -> proxy: HTTPS',
    'proxy -> L2: HTTP',
    'L3 -> db: Prisma',
    'L2 -> contracts',
    'L2 -> data',
    'L3 -> L2',
    'L2 -> L1',
    'L1 -> L0',
  );
  writeFileSync('architecture.d2', source.join('\n') + '\n');
  execFileSync('d2', ['architecture.d2', 'architecture.svg'], { stdio: 'inherit' });
  const raw = readFileSync('architecture.svg', 'utf8');
  const theme = raw.match(/<svg class="([^"]+)"/)[1];
  for (const { node, x, cy } of boxes) {
    const id = Buffer.from('L' + node.layer + '.' + node.name).toString('base64');
    const start = raw.indexOf('<g class="' + id + '">');
    if (start < 0) throw Error('Missing D2 box: ' + node.name);
    const box = raw.slice(start, raw.indexOf('</text></g>', start) + 11);
    const [, left, top, w, h] = box.match(
      /<rect x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)"/,
    );
    if (+w !== width || +h !== height) throw Error('Resize: ' + node.name);
    svg.push(
      `<g data-name="${node.name}" transform="translate(${x - width / 2 - left} ${cy - height / 2 - top})">${box}</g>`,
    );
  }
  function external(x, y, label) {
    svg.push(`<rect x="${x - 240}" y="${y - 46}" width="480" height="92" fill="${navy}" rx="18"/>`);
    text(x, y, label, 29, 'white');
  }
  external(-1990, -2240, 'HexaBlock · Flutter');
  external(-1990, -1940, 'Caddy');
  arrow(-1990, -2180, -1990, -2000);
  text(-1905, -2090, 'HTTPS', 27, navy);
  external(1990, -1940, 'PostgreSQL');
  external(-1990, 1940, 'OpenAPI · JSON Schema');
  external(1990, 1940, 'Niveles · economía · catálogo');
  route(-1990, -1878, -1990, -740, -1350, -740);
  text(-1220, -740, 'HTTP · NestJS', 27, navy);

  const prisma = boxes.find((b) => b.node.name === 'PrismaService');
  route(prisma.x + width / 2 + 6, prisma.cy, 1990, prisma.cy, 1990, -1878);
  text(1910, -1710, 'Prisma', 27, navy);
  function route(x, y, mx, my, ex, ey) {
    svg.push(
      `<path d="M${x} ${y} L${mx} ${my} L${ex} ${ey}" stroke="#526986" stroke-width="5" stroke-linejoin="round" fill="none" marker-end="url(#tip)"/>`,
    );
  }
  // Keep file access lanes clear of the diagonal sectors.
  for (const sign of [-1, 1]) {
    text(sign * 1380, 445, sign < 0 ? 'Contratos' : 'Archivos JSON', 27, navy);
    route(sign * 1510, 445, sign * 2040, 445, sign * 2040, 1878);
  }
  const styles = raw.match(/<style[^>]*>[\s\S]*?<\/style>/g).join('');
  writeFileSync(
    'architecture.svg',
    `<svg xmlns="http://www.w3.org/2000/svg" class="${theme}" viewBox="-2400 -2400 4800 4800">
${styles}<defs><marker id="tip" markerWidth="5" markerHeight="5" refX="5" refY="2.5" orient="auto"><path d="M0 0L5 2.5L0 5Z" fill="#526986"/></marker></defs>
<rect x="-2400" y="-2400" width="4800" height="4800" fill="white"/>
${svg.join('\n')}
</svg>`,
  );
}
