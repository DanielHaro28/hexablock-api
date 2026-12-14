// Resolve local declarations, including type-only imports. A controller's
// UseCase<I,O> constructor type alone cannot identify the bound use case.
import ts from 'typescript';

export function dependencies(items, checker) {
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
        if (!target?.name.endsWith('UseCase')) return;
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
  const edges = [];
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
      const dest = byDeclaration.get(resolve(n));
      if (!dest || item === dest || refs.has(dest)) return;
      if (item.layer === 3 && dest.layer === 2) refs.set(dest, 'registra');
      if (item.layer === 2 && dest.layer === 1)
        refs.set(dest, item.bases.includes(dest.name) ? 'implementa' : 'usa');
      if (item.layer === 1 && dest.layer <= 1) refs.set(dest, 'usa');
      if (item.layer === 2 && dest.name === 'PrismaService') refs.set(dest, 'usa');
    });
    for (const [target, relation] of refs) edges.push([item.name, target.name, relation]);
  }
  for (const [source, input] of factoryInputs) {
    const target = providers.get(resolve(input));
    if (target) edges.push([source.name, target.name, 'inyecta ' + input.getText()]);
  }
  return edges;
}
