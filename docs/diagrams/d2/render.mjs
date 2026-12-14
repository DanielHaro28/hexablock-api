import { domainAdapters } from '../../../tools/adapter-boundaries.js';
import { gzipSync } from 'node:zlib';
import { dependencies } from './dependencies.mjs';
import { renderArchitecture } from './rings.mjs';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import ts from 'typescript';

const root = resolve(import.meta.dirname, '../../..');
process.chdir(import.meta.dirname);
const layers = [
  ['Dominio', '#1E3A5F', '#EFF5FC'],
  ['Aplicación', '#00675F', '#ECF9F5'],
  ['Adaptadores', '#754091', '#F8F2FC'],
  ['Infraestructura', '#944813', '#FFF6EB'],
];
const config = ts.getParsedCommandLineOfConfigFile(resolve(root, 'tsconfig.json'), {}, ts.sys);
const program = ts.createProgram(config.fileNames, config.options);
const checker = program.getTypeChecker();
const q = JSON.stringify;
const clean = (s) => s.replace(/\s+/g, ' ').trim();
const generic = (n) =>
  n.typeParameters ? '<' + n.typeParameters.map((t) => t.getText()).join(', ') + '>' : '';
const flags = (n) => ts.getCombinedModifierFlags(n);
const F = ts.ModifierFlags;

function member(n) {
  const mods = flags(n);
  const visibility = mods & F.Private ? '-' : mods & F.Protected ? '#' : '+';
  const prefix =
    visibility +
    (mods & F.Static ? 'static ' : '') +
    (mods & F.Abstract ? 'abstract ' : '') +
    (mods & F.Readonly ? 'readonly ' : '') +
    (ts.isGetAccessor(n) ? 'get ' : '');
  const name = ts.isConstructorDeclaration(n)
    ? 'constructor'
    : n.name.getText() + (n.questionToken ? '?' : '');
  let key = prefix + name;
  if (n.parameters) {
    const params = n.parameters.map(
      (p) =>
        (p.dotDotDotToken ? '...' : '') +
        p.name.getText() +
        (p.questionToken || p.initializer ? '?' : '') +
        ': ' +
        typeOf(p),
    );
    key += generic(n) + '(' + params.join(', ') + ')';
  }
  return q(clean(key)) + (ts.isConstructorDeclaration(n) ? '' : ': ' + q(typeOf(n)));
}

function typeOf(n) {
  if (n.type) return clean(n.type.getText());
  const type = n.parameters
    ? checker.getReturnTypeOfSignature(checker.getSignatureFromDeclaration(n))
    : checker.getTypeAtLocation(n);
  return checker.typeToString(type, n, ts.TypeFormatFlags.NoTruncation);
}

const items = [];
for (const file of program.getSourceFiles()) {
  const path = relative(resolve(root, 'src'), file.fileName).replaceAll('\\', '/');
  if (path.startsWith('..') || path.startsWith('prisma/generated/') || file.isDeclarationFile)
    continue;
  const layer = path.includes('/domain/')
    ? 0
    : path.includes('/application/')
      ? 1
      : /\/(presentation|infrastructure)\//.test(path)
        ? 2
        : 3;
  const group = path.match(/^modules\/([^/]+)/)?.[1] ?? (layer === 3 ? 'core' : 'common');
  function add(n, kind, members, name = n.name.text) {
    const fields = [];
    for (const m of members) {
      if (ts.isConstructorDeclaration(m))
        for (const p of m.parameters)
          if (ts.isParameterPropertyDeclaration(p, m)) fields.push(member(p));
      fields.push(member(m));
    }
    const bases = n.heritageClauses?.flatMap((c) => c.types.map((t) => t.getText())) ?? [];
    const label =
      (kind ? '«' + kind + '» ' : '') +
      name +
      generic(n) +
      (bases.length ? '\n' + bases.join(', ') : '');
    items.push({ path, declaration: n, layer, group, name, kind, label, fields, bases });
  }
  for (const n of file.statements) {
    // The application pipeline is registered by a function, outside AppModule.
    if (path === 'app.setup.ts' && ts.isFunctionDeclaration(n) && n.name.text === 'configureApp')
      add(n, 'function', [n]);
    // Expose the actual boundary so its consumers do not inherit its dependencies.
    if (
      domainAdapters.includes(path) &&
      ts.isFunctionDeclaration(n) &&
      flags(n) & F.Export &&
      n.name.text !== 'readHistory'
    )
      add(n, 'function', [n]);
    if (
      layer === 1 &&
      ts.isTypeAliasDeclaration(n) &&
      ['SyncProgressOutput', 'FieldProblem'].includes(n.name.text)
    )
      add(n, 'type', [n]);
    if (ts.isClassDeclaration(n)) add(n, flags(n) & F.Abstract ? 'abstract' : '', n.members);
    if (ts.isInterfaceDeclaration(n)) add(n, 'interface', n.members);
    if (ts.isVariableStatement(n))
      for (const d of n.declarationList.declarations) {
        const obj = d.initializer && ts.skipOuterExpressions(d.initializer);
        if (obj && ts.isObjectLiteralExpression(obj) && obj.properties.some(ts.isMethodDeclaration))
          add(d, 'object', obj.properties);
      }
  }
}
items.sort((a, b) => a.name.localeCompare(b.name, 'en'));
const classGraph = dependencies(items, checker, { complete: true });
const byName = new Map(items.map((item) => [item.name, item]));
if (byName.size !== items.length) throw Error('Duplicate type names need qualified diagram IDs');
const header = '# Generado con render.mjs\nvars: { d2-config: { layout-engine: elk; pad: 24 } }\n';
// A remote-only consumer would otherwise leave its target's definition
// looking disconnected. Show the incoming reference at both ends.
const connected = new Set();
for (const [from, to] of classGraph) {
  connected.add(from);
  const a = byName.get(from),
    b = byName.get(to);
  if (a.layer === b.layer && a.group === b.group) connected.add(to);
}
const incoming = new Set();
function layerBox(i, selected) {
  const groups = [...new Set(selected.map((x) => x.group))].sort();
  const [title, color, fill] = layers[i];
  const lines = [
    'L' + i + ': "' + (i + 1) + ' · ' + title + '" {',
    '  style: { fill: "' +
      fill +
      '"; stroke: "' +
      color +
      '"; font-color: "' +
      color +
      '"; font-size: 32; bold: true }',
    '  grid-columns: ' + (i < 2 ? 2 : 4),
    '  grid-gap: 24',
  ];
  for (const group of groups) {
    const nodes = selected.filter((x) => x.group === group);
    lines.push(
      '  ' + group + ': {',
      '    direction: right',
      '    style: { fill: "#FFFFFF"; stroke: "' +
        color +
        '"; stroke-dash: 4; font-size: 22; bold: true }',
    );
    const edges = [];
    for (const x of nodes) {
      lines.push(
        '    ' + x.name + ': ' + q(x.label) + ' {',
        '      shape: class; style: { fill: "' + color + '"; stroke: "#FFFFFF" }',
        ...x.fields.map((s) => '      ' + s),
        '    }',
      );
      for (const [from, to, kind] of classGraph) {
        const mirror = x.name === to && !connected.has(to);
        if (!mirror && from !== x.name) continue;
        if (mirror) incoming.add(to);
        const dest = byName.get(mirror ? from : to);
        const local = dest.layer === i && dest.group === group;
        // A local copy of each remote endpoint avoids routes across module borders.
        const proxy = 'ref_' + from + '_' + to;
        const start = mirror ? proxy : from;
        const endpoint = local || mirror ? to : proxy;
        if (!local) {
          const label = dest.name + '\n' + layers[dest.layer][0] + ' · ' + dest.group;
          lines.push(
            '    ' +
              proxy +
              ': ' +
              q(label) +
              ' { style: { fill: "#E7EBF0"; stroke: "#8995A5"; font-color: "#354254"; font-size: 18; border-radius: 6 } }',
          );
        }
        if (kind === 'agregación' || kind === 'composición') {
          const filled = kind === 'composición';
          edges.push(
            `    ${start} <-> ${endpoint} { source-arrowhead: { shape: diamond; style.filled: ${filled} }; target-arrowhead.shape: none }`,
          );
          continue;
        }
        const style =
          kind === 'extiende' || kind === 'implementa'
            ? 'target-arrowhead: { shape: triangle; style.filled: false }' +
              (kind === 'implementa' ? '; style.stroke-dash: 4' : '')
            : 'target-arrowhead.shape: arrow; style.stroke: "' +
              (kind.startsWith('inyecta') ? '#02796E' : local ? '#365776' : '#758396') +
              '"';
        edges.push('    ' + start + ' -> ' + endpoint + ' { ' + style + ' }');
      }
    }
    lines.push(...edges, '  }');
  }
  return lines.join('\n') + '\n}\n';
}

let source = header + 'grid-columns: 1\ngrid-gap: 36\n';
for (const i of layers.keys())
  source += layerBox(
    i,
    items.filter((x) => x.layer === i),
  );
for (const { name } of items) {
  if (!connected.has(name) && !incoming.has(name))
    throw Error('Review unconnected declaration: ' + name);
}
writeFileSync('classes.d2', source);
execFileSync('d2', ['classes.d2', 'classes.svg'], { stdio: 'inherit' });
const graph = renderArchitecture(
  items.filter(
    (x) =>
      !x.kind ||
      x.kind === 'abstract' ||
      (x.layer === 1 && /^I[A-Z]/.test(x.name)) ||
      [
        'AccessPolicy',
        'Pagination',
        'configureApp',
        'PasswordPolicy',
        'User',
        'GameProgress',
        'SpendEntry',
      ].includes(x.name),
  ),
  checker,
  layers,
  items,
);
console.log(
  items.length,
  'types,',
  items.reduce((n, x) => n + x.fields.length, 0),
  'members',
);

// Browsers otherwise use the fallback 300 × 150 size for embedded SVGs.
// Share repeated D2 member styles to keep the standalone SVG below 1 MiB.
const detail = readFileSync('classes.svg', 'utf8')
  .replaceAll('style="text-anchor:start;font-size:20px"', 'data-member="left"')
  .replaceAll('style="text-anchor:end;font-size:20px"', 'data-member="right"')
  .replace(
    '</svg>',
    '<style>text[data-member]{font-size:20px;text-anchor:start}text[data-member="right"]{text-anchor:end}</style></svg>',
  );
const [, w, h] = detail.match(/viewBox="0 0 (\d+) (\d+)"/);
writeFileSync('classes.svg', detail.replace('<svg ', `<svg width="${w}" height="${h}" `));
const diagrams = ['architecture', 'classes'].map((name) => {
  const svg = readFileSync(name + '.svg', 'utf8');
  return svg.slice(svg.indexOf('<svg'));
});
writeFileSync(
  'index.html',
  readFileSync('viewer.template.html', 'utf8')
    .replace('/* classGraph */ []', () => JSON.stringify(classGraph))
    .replace('/* graph */ []', () => JSON.stringify(graph))
    .replace('PACKED_DIAGRAMS', () => gzipSync(diagrams.join('\n')).toString('base64')),
);
