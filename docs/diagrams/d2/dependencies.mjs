// Resolve local declarations, including type-only imports. A controller's
// UseCase<I,O> constructor type alone cannot identify the bound use case.
import { domainAdapters } from '../../../tools/adapter-boundaries.js';
import ts from 'typescript';

// TypeScript has no ownership modifier. Restrict diamonds to reviewed
// whole-part relationships. These annotations never add an edge.
const ownership = new Map([
  // Existing items and strategies can be shared across catalogs or registries.
  ['ShopCatalog>ShopItem', 'agregación'],
  ['RankingPolicyRegistry>IRankingVariantStrategy', 'agregación'],
  ['LevelVariantRegistry>ILevelVariantStrategy', 'agregación'],
  ['ProgressVariantRegistry>IProgressVariantStrategy', 'agregación'],
  ['IRankingVariantStrategy>IRankingPolicy', 'agregación'],
  // The cache manages its entries. Each checker creates and privately holds
  // its own compiled validators through its factory and private constructor.
  ['CacheAspect>Entry', 'composición'],
  ['AjvLevelSchemaChecker>ContractSchemaValidator', 'composición'],
  ['AjvProgressSchemaChecker>ContractSchemaValidator', 'composición'],
  ['AjvSpendSchemaChecker>ContractSchemaValidator', 'composición'],
]);

export function dependencies(items, checker, { complete = false, boundaries = [] } = {}) {
  const stops = new Set(
    boundaries
      .filter((item) => item.kind === 'type' || item.kind === 'function' || item.kind === 'object')
      .map((item) => item.declaration),
  );
  const byDeclaration = new Map(items.map((item) => [item.declaration, item]));
  function resolve(id) {
    let symbol = checker.getSymbolAtLocation(id);
    if (symbol?.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
    return symbol?.declarations?.[0];
  }
  function walk(n, visit) {
    visit(n);
    ts.forEachChild(n, (c) => {
      walk(c, visit);
    });
  }
  const providers = new Map();
  const factoryInputs = [];
  for (const { declaration, layer } of items) {
    if (layer !== 3) continue;
    walk(declaration, (n) => {
      if (!ts.isObjectLiteralExpression(n)) return;
      const get = (key) => n.properties.find((p) => p.name?.getText() === key)?.initializer;
      const token = get('provide'),
        factory = get('useFactory');
      if (!token || !factory) return;
      walk(factory, (c) => {
        if (!ts.isNewExpression(c)) return;
        const target = byDeclaration.get(resolve(c.expression));
        if (!target) return;
        if (target.name.endsWith('UseCase') && !ts.isPropertyAccessExpression(c.parent))
          providers.set(resolve(token), target);
        // Match constructor arguments to factory parameters and the inject array.
        for (const arg of c.arguments ?? []) {
          if (!ts.isIdentifier(arg)) continue;
          const position = factory.parameters.findIndex((p) => p === resolve(arg));
          const input = get('inject')?.elements?.[position];
          if (input) factoryInputs.push([target, input]);
        }
      });
    });
  }
  // A type alias can stand for a union of several local declarations.
  // Traverse module-level helpers and constants referenced by the caller.
  // Stop at the next modeled declaration and skip library and generated code.
  const result = new Map();
  function referenced(node) {
    const out = new Map(),
      seen = new Set();
    function visit(id) {
      if (!ts.isIdentifier(id)) return;
      const decl = resolve(id);
      if (!decl || seen.has(decl)) return;
      seen.add(decl);
      const dest = byDeclaration.get(decl);
      if (dest) out.set(dest, id === node ? null : node.text);
      else if (!stops.has(decl) && !programExternal(decl)) {
        if (ts.isTypeAliasDeclaration(decl)) walk(decl.type, visit);
        if (ts.isFunctionDeclaration(decl) && ts.isSourceFile(decl.parent)) walk(decl, visit);
        if (
          ts.isVariableDeclaration(decl) &&
          ts.isVariableDeclarationList(decl.parent) &&
          ts.isVariableStatement(decl.parent.parent) &&
          ts.isSourceFile(decl.parent.parent.parent)
        )
          walk(decl, visit);
      }
    }
    visit(node);
    return out;
  }
  function programExternal(decl) {
    return /\/(node_modules|prisma\/generated)\//.test(decl.getSourceFile().fileName);
  }
  function relation(item, dest) {
    for (const clause of item.declaration.heritageClauses ?? []) {
      if (clause.types.some((t) => byDeclaration.get(resolve(t.expression)) === dest))
        return clause.token === ts.SyntaxKind.ImplementsKeyword ? 'implementa' : 'extiende';
    }
    if (item.layer === 3 && dest.layer === 2) return 'registra';
    return 'usa';
  }
  function add(a, b, rel) {
    if (a === b) return;
    if (a.layer === 2 && b.layer === 0 && !domainAdapters.includes(a.path))
      throw Error('Invalid adapter → domain dependency: ' + a.name + ' → ' + b.name);
    const key = a.name + '>' + b.name;
    const kind = complete ? (ownership.get(key) ?? (rel === 'usa' ? 'asociación' : rel)) : rel;
    result.set(key, [a.name, b.name, kind]);
  }
  for (const item of items) {
    const refs = new Map();
    walk(item.declaration, (n) => {
      if (
        ts.isDecorator(n) &&
        ts.isCallExpression(n.expression) &&
        n.expression.expression.getText() === 'Inject'
      ) {
        const token = n.expression.arguments[0];
        const useCase = providers.get(resolve(token));
        if (useCase) refs.set(useCase, 'inyecta ' + token.getText());
      }
      if (!ts.isIdentifier(n)) return;
      for (const [dest, via] of referenced(n)) {
        if (item === dest) continue;
        // A direct reference takes priority if a helper also mentions this type.
        if (refs.has(dest) && (via || !refs.get(dest).startsWith('vía '))) continue;
        refs.set(dest, complete && via ? 'vía ' + via : relation(item, dest));
      }
    });
    for (const [target, relation] of refs) add(item, target, relation);
  }
  for (const [source, input] of factoryInputs) {
    const target = providers.get(resolve(input));
    if (target) add(source, target, 'inyecta ' + input.getText());
  }
  if (complete)
    for (const pair of ownership.keys()) {
      if (!result.has(pair)) throw Error('Review obsolete UML ownership: ' + pair);
    }
  return [...result.values()];
}
