// Placeholders for the shared economy and shop examples (02-RN-ECONOMIA.md, 02-RN-TIENDA.md).
// The team approved these rules on 10-12 (D-262 to D-271). Each `it.todo` is replaced by a real
// test in the Issue named next to it; this file must be empty and deleted by delivery (D-271).

describe('E-ECO-1 · earned honey from consolidated progress (ECO-03)', () => {
  it.todo('computes 134 jars from the example progress with RewardPolicy');
});

describe('E-ECO-2 · balance, inventory and a rejected spend (ECO-03)', () => {
  it.todo(
    'computes the balance and inventory after the example spends and rejects the one it cannot pay',
  );
});

describe('E-ECO-3 · two offline phones merge spends by id (ECO-03)', () => {
  it.todo('keeps both ledgers and leaves the balance negative, as in the example');
});

describe('E-ECO-4 · repeating a level earns nothing, improving it does (ECO-03)', () => {
  it.todo('earns nothing for a repeated result and more for a better one');
});

describe('E-ECO-5 · an achievement grants a free power (ECO-03)', () => {
  it.todo('adds the free use to the inventory without a spend entry');
});

describe('E-TND-1 · a cosmetic is bought once (ECO-03)', () => {
  it.todo('accepts the first purchase of a theme and rejects the second');
});

describe('E-TND-2 · a pack can be bought again (ECO-03)', () => {
  it.todo('accepts two purchases of the same pack and adds both to the inventory');
});

describe('E-TND-3 · a price that does not match the catalog (ECO-03)', () => {
  it.todo('rejects that entry and keeps the others of the batch');
});
