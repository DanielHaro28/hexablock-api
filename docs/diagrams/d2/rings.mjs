// D2 supplies each class box and its typography. Arrange them on fixed radii
// so the same module occupies the same sector through all four layers.
import { dependencies } from './dependencies.mjs';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const radii = [865, 1520, 2190, 2850];
const sectors = [
  'leaderboard',
  'common',
  'progress',
  'users',
  'wallet',
  'health',
  'levels',
  'auth',
  'admin',
];

const width = 344;
const height = 44;
const navy = '#152C47';

export function renderArchitecture(classes, checker, layers, boundaries) {
  const links = dependencies(classes, checker, { boundaries });
  const byName = new Map(classes.map((c) => [c.name, c]));
  const ref = (name) => 'L' + byName.get(name).layer + '.' + name;
  const ports = classes.filter((c) => c.layer === 1 && c.kind === 'interface').map((c) => c.name);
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
        `  ${item.name}: ${item.kind === 'function' ? '"' + item.name + '()" ' : ''}{width: ${width}; height: ${height}; style: {fill: "${ports.includes(item.name) ? '#C9F2E7' : '#FFFFFF'}"; stroke: "${color}"; border-radius: 8; font-size: 18; font-color: "${color}"}}`,
      );
    }
    source.push('}');
  }
  // Align adapters and ports in the same order. Vertical stacks have
  // mirrored ports so their paths can nest without crossing.
  const order = [
    'ListLevelsQuery',
    'LevelsController',
    'ListLevelsUseCase',
    'UpsertLevelUseCase',
    'LevelValidator',
    'LevelVariantRegistry',
    'SyncProgressParams',
    'ProgressController',
    'GetProgressUseCase',
    'SyncProgressUseCase',
    'ProgressConsolidator',
    'PlausibilityPolicy',
    'ProgressVariantRegistry',
    'GameProgress',
    'LoginDto',
    'AuthController',
    'RegisterDto',
    'LoginUseCase',
    'RegisterUserUseCase',
    'HealthController',
    'CheckHealthUseCase',
    'LeaderboardParams',
    'LeaderboardController',
    'LeaderboardQueryDto',
    'GetLeaderboardUseCase',
    'RankingPolicyRegistry',
    'WalletCalculator',
    'GetWalletUseCase',
    'RecordSpendsUseCase',
    'WalletController',
    'AdminPaginationQueryDto',
    'AdminController',
    'PrismaAdminReader',
    'AdminPanelController',
    'UseCaseAspects',
    'AspectsModule',
    'LoggerMetrics',
    'NestLogger',
    'InMemoryLogBuffer',
    'SystemClock',
  ];
  const rank = (n) => {
    const impl = links.find(([a, b, r]) => b === n.name && r === 'implementa');
    const name = impl ? impl[0] : n.name;
    if (n.group === 'admin') {
      if (n.layer === 1) return n.kind === 'interface' ? 20 : 10;
      if (n.name === 'AdminController') return 100;
      if (n.name === 'PrismaAdminReader') return 110;
      if (n.name === 'AdminPanelController') return 120;
      if (n.name === 'AdminPaginationQueryDto') return -10;
      return 0;
    }
    if (name === 'AccessPolicy') return 500;
    if (name === 'ContractSchemaValidator') return 600;
    if (name === 'AjvProgressSchemaChecker') return -1;
    if (name === 'JwtAuthGuard')
      return order.length + classes.findIndex((c) => c.name === 'JwtTokenVerifier') - 0.5;
    if (name === 'FileBundledLevelSource') return 500;
    if (name === 'SeedConsoleAdapter' || name === 'PublishBundledLevelsUseCase') return 490;
    let index = order.indexOf(name);
    if (index < 0) index = order.length + classes.findIndex((c) => c.name === name);
    if (impl && ['wallet', 'leaderboard'].includes(n.group)) return 1000 - index;
    return index;
  };

  for (let i = 0; i < 4; i++) {
    const groups = Map.groupBy(
      classes.filter((x) => x.layer === i),
      (x) =>
        x.name === 'ServiceUnavailableError' ? 'health' : x.group === 'core' ? 'common' : x.group,
    );
    for (const [group, nodes] of groups) {
      nodes.sort((a, b) => rank(a) - rank(b));
      const sector = sectors.indexOf(group);
      if (sector < 0) throw Error('Assign a sector to ' + group);
      const angle = (sector * Math.PI) / 4;
      const r = [570, 1190, 1840, 2510][i];
      let x = Math.round(Math.sin(angle) * r),
        y = Math.round(-Math.cos(angle) * r);
      if (i === 0 && group === 'common') {
        x = 0;
        y = 45;
      }
      if (i === 0 && group === 'leaderboard') y = -565;
      if (i === 0 && group === 'wallet') y = 565;
      if (i === 1 && group === 'wallet') y = 1180;
      if (group === 'admin') {
        x = [405, 1055, 1770, 2400][i];
        y = [403, 535, 600, 860][i];
      }
      if (group === 'users' && i === 1) y = 1040;
      if (group === 'users' && i === 0) {
        x = 425;
        y = 540;
      }
      const step = group === 'admin' && i === 1 ? 49 : i === 1 && group === 'wallet' ? 50 : 58;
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
    }
  }
  const boxByName = new Map(boxes.map((b) => [b.node.name, b]));
  const visible = new Set();
  function connect(a, b, side = 0, outlet = 0, inlet = -9, detour) {
    const edge = links.find(([u, v]) => a === u && b === v);
    if (!edge) throw Error('No source dependency: ' + a + ' -> ' + b);
    visible.add(edge);
    const start = boxByName.get(a),
      end = boxByName.get(b);
    const dx = Math.sign(end.x - start.x);
    const direction = dx || Math.sign(side);
    const left = start.x + (direction * width) / 2;
    const right = end.x - ((dx || -direction) * width) / 2;
    let path;
    if (detour) {
      const [lane, via, exit] = detour;
      const edgeX = start.x + (Math.sign(lane - start.x) * width) / 2;
      const exitX = end.x + (Math.sign((exit ?? lane) - end.x) * width) / 2;
      path =
        `M${edgeX} ${start.cy + outlet} H${lane}` +
        (exit ? ` V${via} H${exit}` : '') +
        ` V${end.cy} H${exitX}`;
    } else if (!dx && !side && Math.abs(start.cy - end.cy) === 58) {
      const sign = Math.sign(end.cy - start.cy);
      path = `M${start.x} ${start.cy + (sign * height) / 2} V${end.cy - (sign * height) / 2}`;
    } else if (dx) {
      // Slots keep arrows from a shared module or controller distinct.
      const siblings = links
        .filter(
          ([u, v]) =>
            u === a &&
            boxByName.get(v).node.layer === end.node.layer &&
            boxByName.get(v).node.group === end.node.group,
        )
        .map(([, v]) => boxByName.get(v))
        .sort((p, q) => p.cy - q.cy);
      const slot = siblings.indexOf(end) - (siblings.length - 1) / 2;
      const y = start.cy + slot * Math.min(14, 34 / siblings.length);
      const target =
        end.cy +
        (b === 'AdminController' ? 19 : 0) +
        (b === 'LevelVariantRegistry'
          ? a === 'LevelValidator'
            ? 11
            : -11
          : b === 'ITokenVerifier'
            ? a === 'JwtAuthGuard'
              ? -11
              : 11
            : 0);
      const bend = dx * Math.min(38, Math.abs(right - left) / 4);
      path = `M${left} ${y} L${left + bend} ${y} L${right - bend} ${target} L${right} ${target}`;
    } else {
      if (!side) throw Error('Missing lane for ' + a);
      const lane = left + side;
      const offset = {
        LeaderboardController: 10,
        PrismaBestAttemptReader: 10,
        GetLeaderboardUseCase: 10,
      };
      const y =
        start.cy +
        outlet +
        (a === 'WalletController' ? (b === 'GetWalletUseCase' ? 0 : -13) : (offset[a] ?? 0));
      const target = end.cy + (b === 'WalletController' ? 14 : inlet);
      path = `M${left} ${y} H${lane} V${target} H${right}`;
    }

    svg.push(
      `<path data-from="${a}" data-to="${b}" d="${path}" stroke="#526986" stroke-width="3" stroke-linejoin="round" fill="none" marker-end="url(#tip)"><title>${a} usa ${b}</title></path>`,
    );
  }
  for (const [a, b, rel] of links) {
    const from = byName.get(a),
      to = byName.get(b);
    if (['wallet', 'leaderboard'].includes(to.group)) continue;
    if ((rel === 'implementa' && from.layer === 2) || rel.startsWith('inyecta')) connect(a, b);
    if (
      rel === 'registra' &&
      (from.group === to.group || a === 'AspectsModule') &&
      !(a === 'LevelsSeedModule' && !['SeedConsoleAdapter', 'FileBundledLevelSource'].includes(b))
    )
      connect(a, b);
  }
  connect('RegisterUserUseCase', 'PasswordPolicy');
  connect('CheckHealthUseCase', 'ServiceUnavailableError');
  connect('SyncProgressUseCase', 'ProgressConsolidator');
  connect('SyncProgressUseCase', 'PlausibilityPolicy');
  connect('SyncProgressUseCase', 'ProgressVariantRegistry');
  connect('IProgressRepository', 'GameProgress');
  connect('IUserRepository', 'User');
  connect('ListLevelsUseCase', 'LevelVariantRegistry');
  connect('UpsertLevelUseCase', 'LevelValidator');
  connect('CheckHealthUseCase', 'IHealthProbe');
  connect('LevelValidator', 'LevelVariantRegistry');
  connect('LeaderboardModule', 'LeaderboardController', -42);
  connect('LeaderboardModule', 'PrismaBestAttemptReader', 45);
  connect('LeaderboardController', 'GetLeaderboardUseCase', -76);
  connect('GetLeaderboardUseCase', 'RankingPolicyRegistry', -60);
  connect('GetLeaderboardUseCase', 'GetLeaderboardPageUseCase');
  connect('PrismaBestAttemptReader', 'IBestAttemptReader', 38);
  connect('WalletModule', 'WalletController', -180, 17);
  connect('WalletController', 'GetWalletUseCase', -88);
  connect('WalletController', 'RecordSpendsUseCase', -42);
  connect('GetWalletUseCase', 'WalletCalculator', 42);
  connect('WalletCalculator', 'Wallet', -50);
  const walletPorts = links
    .filter(
      ([a, b, r]) =>
        r === 'implementa' && byName.get(a).layer === 2 && byName.get(a).group === 'wallet',
    )
    .sort(([a], [b]) => boxByName.get(a).cy - boxByName.get(b).cy);
  walletPorts.forEach(([a, b], j) => {
    connect('WalletModule', a, -150 + 25 * j, 10 - 7 * j);
    connect(a, b, 40 + 25 * j);
  });
  // Fan out from a shared port, base class or registry on distinct lanes.
  function fan(hub, children, side, incoming = false) {
    const center = boxByName.get(hub).cy;
    const sorted = children.toSorted(
      (a, b) => Math.abs(boxByName.get(a).cy - center) - Math.abs(boxByName.get(b).cy - center),
    );
    sorted.forEach((name, i) => {
      const lane = side * (28 + 21 * i);
      const slot =
        -Math.sign(boxByName.get(name).cy - center) *
        (i - (children.length - 1) / 2) *
        Math.min(12, 28 / children.length);
      if (incoming) connect(name, hub, lane, 0, slot);
      else connect(hub, name, lane, slot, 0);
    });
  }
  connect('GetAdminLogsUseCase', 'Pagination');
  fan(
    'AdminController',
    [
      'AdminLogsQueryDto',
      'AdminUsersQueryDto',
      'AdminUserIdParamDto',
      'AdminSpendsQueryDto',
      'AdminLevelsQueryDto',
      'AdminLeaderboardQueryDto',
    ],
    1,
  );
  fan(
    'AdminPaginationQueryDto',
    ['AdminLevelsQueryDto', 'AdminSpendsQueryDto', 'AdminUsersQueryDto'],
    -1,
    true,
  );
  connect('AdminLeaderboardQueryDto', 'AdminPaginationQueryDto');
  connect('ConflictError', 'DomainError');
  connect('ForbiddenError', 'DomainError');
  fan(
    'DomainError',
    [
      'ImplausibleResultError',
      'InvalidCredentialsError',
      'InvalidLevelError',
      'NotFoundError',
      'TooManyRequestsError',
      'UnauthorizedError',
      'ValidationError',
    ],
    1,
    true,
  );
  fan(
    'CriteriaRanking',
    ['EndlessRanking', 'FitLevelRanking', 'LevelsGlobalRanking', 'SortLevelRanking'],
    1,
    true,
  );
  [
    ['EndlessRanking', -14, -12],
    ['FitLevelRanking', -24, -6],
    ['LevelRankingNotAllowedError', -34, 0],
    ['LevelsGlobalRanking', -44, 6],
    ['SortLevelRanking', -54, 12],
  ].forEach(([target, lane, outlet]) => connect('RankingPolicyRegistry', target, lane, outlet, 0));
  connect('PlausibilityPolicy', 'ProgressVariantRegistry');
  connect('ProgressConsolidator', 'ProgressVariantRegistry', -28, 0, -11);
  connect('ProgressConsolidator', 'GameProgress', -91, -10, -11);
  connect('LevelValidator', 'ILevelSchemaChecker');
  connect('PublishBundledLevelsUseCase', 'IBundledLevelSource');
  connect('GetProgressUseCase', 'IProgressRepository', -28, 0, -11);
  connect('RegisterUserUseCase', 'IPasswordHasher');
  fan('LoginUseCase', ['IPasswordHasher', 'ITokenIssuer'], 1);
  fan('LevelVariantRegistry', ['FitLevelVariantStrategy', 'SortLevelVariantStrategy'], 1);
  fan(
    'ProgressVariantRegistry',
    ['FitVariantStrategy', 'HighScoreVariantStrategy', 'SortVariantStrategy'],
    -1,
  );
  fan('Wallet', ['ShopCatalog', 'SpendEntry'], 1);
  connect('LoadEconomyUseCase', 'MalformedFileError', 72, 11);
  connect('InMemoryEconomySource', 'IEconomySource', -22);
  connect('LoadEconomyUseCase', 'InMemoryEconomySource', 22, -9);
  connect('CacheAspect', 'IClock');
  connect('MetricsAspect', 'IMetrics', -50);
  connect('LoggingAspect', 'Redactor', 32);
  connect('LoggingAspect', 'ILogger', -26);
  connect('LevelsController', 'ListLevelsQuery');
  connect('ProgressController', 'SyncProgressParams');
  connect('AuthController', 'LoginDto');
  connect('AuthController', 'RegisterDto');
  connect('LeaderboardController', 'LeaderboardParams');
  connect('LeaderboardController', 'LeaderboardQueryDto');
  connect('JwtAuthGuard', 'ITokenVerifier');
  connect('AppModule', 'AppThrottlerGuard');
  connect('configureApp', 'GlobalExceptionFilter');
  connect('configureApp', 'RequestContextInterceptor');
  connect('ConfigModule', 'ConfigError');
  connect('AppModule', 'ConfigModule', 32);
  connect('PrismaModule', 'PrismaService');
  connect('SeedModule', 'PrismaModule', -22);
  connect('AspectsModule', 'UseCaseAspects');
  connect('RolesGuard', 'AccessPolicy');
  connect('AccessPolicy', 'ForbiddenError', 0, 0, 0, [-658, -318, -310]);
  connect('AjvProgressSchemaChecker', 'ContractSchemaValidator', 0, -12, 0, [1600]);
  connect('AppModule', 'AspectsModule');
  connect('AppModule', 'PrismaModule', 62, -13);
  connect('RecordSpendsUseCase', 'IEconomySource', -32, 12, 11);
  connect('PublishBundledLevelsUseCase', 'LevelValidator', 26, 0, 12);
  const linked = new Set([...visible].flatMap(([a, b]) => [a, b]));
  for (const { name } of classes)
    if (!linked.has(name)) throw Error('No visible architecture edge for ' + name);
  for (const edge of links) {
    const [a, b, rel] = edge;
    source.push(
      `${ref(a)} -> ${ref(b)}: "usa"${visible.has(edge) ? '' : ' { style.opacity: 0.35 }'}`,
    );
  }
  source.push(
    'client: "HexaBlock · Flutter"',
    'proxy: Caddy',
    'db: PostgreSQL',
    'contracts: "OpenAPI · JSON Schema"',
    'data: "Niveles · economía · catálogo"',
    'client -> proxy: usa',
    'proxy -> L2: usa',
    'L3.PrismaService -> db: usa',
    'L2 -> contracts: usa',
    'L2 -> data: usa',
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
  external(-2480, -2740, 'HexaBlock · Flutter');
  external(-2480, -2440, 'Caddy');
  arrow(-2480, -2680, -2480, -2500);
  text(-2395, -2590, 'HTTPS', 27, navy);
  external(2480, -2440, 'PostgreSQL');
  external(-2480, 2440, 'OpenAPI · JSON Schema');
  external(2480, 2440, 'Niveles · economía · catálogo');
  route(-2480, -2378, -2480, -845, -1830, -845);
  text(-1690, -845, 'HTTP · NestJS', 27, navy);

  const prisma = boxes.find((b) => b.node.name === 'PrismaService');
  route(prisma.x + width / 2 + 6, prisma.cy, 2480, prisma.cy, 2480, -2378);
  text(2400, -2150, 'Prisma', 27, navy);
  function route(x, y, mx, my, ex, ey) {
    svg.push(
      `<path d="M${x} ${y} L${mx} ${my} L${ex} ${ey}" stroke="#526986" stroke-width="5" stroke-linejoin="round" fill="none" marker-end="url(#tip)"/>`,
    );
  }
  // Keep file access lanes clear of the diagonal sectors.
  for (const sign of [-1, 1]) {
    text(sign * 1760, 990, sign < 0 ? 'Contratos' : 'Archivos JSON', 27, navy);
    route(sign * 1910, 990, sign * 2520, 990, sign * 2520, 2378);
  }

  text(2210, 2640, '→ Usa', 31, navy);
  text(2210, 2700, 'Verde claro · Puerto', 31, navy);
  const styles = raw.match(/<style[^>]*>[\s\S]*?<\/style>/g).join('');
  writeFileSync(
    'architecture.svg',
    `<svg xmlns="http://www.w3.org/2000/svg" class="${theme}" width="5800" height="5800" viewBox="-2900 -2900 5800 5800">
${styles}<defs><marker id="tip" markerWidth="5" markerHeight="5" refX="5" refY="2.5" orient="auto"><path d="M0 0L5 2.5L0 5Z" fill="#526986"/></marker></defs>
<rect x="-2900" y="-2900" width="5800" height="5800" fill="white"/>
${svg.join('\n')}
</svg>`,
  );
  return links.map(([from, to]) => [from, to, 'usa']);
}
