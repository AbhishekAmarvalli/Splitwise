const { simplifyDebts } = require('../src/utils/simplifyDebts');

// Deterministic pseudo-random balances: no DB, no clock, same input every run.
function makeBalances(seed, people) {
  let state = seed;
  const next = () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
  const balances = {};
  for (let i = 1; i <= people; i += 1) {
    // Values in rupees/cents, two decimal places, occasionally exactly zero.
    const raw = Math.round((next() - 0.65) * 20000) / 100;
    balances[i] = raw;
  }
  // Force the books to balance exactly: debts equal credits.
  const total = Object.values(balances).reduce((sum, v) => sum + v, 0);
  const rounded = Math.round(total * 100) / 100;
  if (rounded !== 0) {
    balances[people] = Math.round((balances[people] - rounded) * 100) / 100;
  }
  return balances;
}

describe('simplifyDebts invariants', () => {
  test('settles every balance and never invents or loses money', () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const people = 2 + (seed % 7); // 2..8 people
      const balances = makeBalances(seed, people);
      const transactions = simplifyDebts(balances);

      const net = { ...balances };
      let moved = 0;

      for (const t of transactions) {
        // Every transaction has a direction and a positive amount.
        expect(t.from).not.toBe(t.to);
        expect(t.amount).toBeGreaterThan(0);
        // Cent precision only.
        expect(Math.round(t.amount * 100)).toBeCloseTo(t.amount * 100, 6);

        net[t.from] = (net[t.from] || 0) + t.amount;
        net[t.to] = (net[t.to] || 0) - t.amount;
        moved += t.amount;
      }

      // Nobody ends up owing or being owed more than a cent.
      for (const value of Object.values(net)) {
        expect(Math.abs(value)).toBeLessThanOrEqual(0.011);
      }

      // The greedy pass settles n parties in at most n-1 transfers, which is
      // the reason the app can promise "fewer payments".
      const active = Object.values(balances).filter((v) => Math.abs(v) > 0.01).length;
      expect(transactions.length).toBeLessThanOrEqual(Math.max(0, active - 1));

      // Total money moved equals the total credit in the system.
      const credit = Object.values(balances)
        .filter((v) => v > 0)
        .reduce((sum, v) => sum + v, 0);
      expect(moved).toBeCloseTo(credit, 1);
    }
  });

  test('is deterministic for the same input', () => {
    const balances = { 1: 120.5, 2: -40.25, 3: -30.25, 4: -50 };
    expect(simplifyDebts(balances)).toEqual(simplifyDebts({ ...balances }));
  });

  test('handles a large group without exceeding n-1 transfers', () => {
    const balances = {};
    for (let i = 1; i <= 20; i += 1) {
      balances[i] = i === 1 ? 1900 : -100;
    }
    const transactions = simplifyDebts(balances);
    expect(transactions).toHaveLength(19);
    expect(transactions.every((t) => t.to === 1 && t.amount === 100)).toBe(true);
  });

  test('ignores already-settled participants entirely', () => {
    const transactions = simplifyDebts({ 1: 0, 2: 0.004, 3: -0.004, 4: 25, 5: -25 });
    expect(transactions).toEqual([{ from: 5, to: 4, amount: 25 }]);
  });
});
