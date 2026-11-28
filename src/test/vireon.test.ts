import { test, expect } from 'vitest';
import { CASE, createCaseScenario, generateCaseRound, observations, tripwireTriggered, caseBrief, comparisonValue } from '../lib/vireon-case.mjs';

test('Vireon budget is exactly €6M, not an additional US assembly budget', () => {
  expect(CASE.facts.spearhead_budget.filter(row => row.use !== 'Total').reduce((sum, row) => sum + Number(row.eur_m), 0)).toBe(6);
});
test('eleven separator orders total €6.2M and four request price protection', () => {
  const orders = CASE.facts.us_separator_orders_open;
  expect(orders).toHaveLength(11);
  expect(orders.reduce((sum, row) => sum + Number(row.order_value_eur_list), 0)).toBe(6200000);
  expect(orders.filter(row => row.price_protection_requested === 'yes')).toHaveLength(4);
});
test('separator tariff revisit gate includes 10%', () => {
  expect(tripwireTriggered(9.9, '>=', 10)).toBe(false);
  expect(tripwireTriggered(10, '>=', 10)).toBe(true);
  expect(tripwireTriggered(15, '>=', 10)).toBe(true);
});
test('Brno gate triggers below 400, not at 400; current plan is 376', () => {
  expect(tripwireTriggered(400, '<', 400)).toBe(false);
  expect(tripwireTriggered(399, '<', 400)).toBe(true);
  expect(observations().find(o => o.id === 'brno-assembly-hours')).toMatchObject({ value: 376, triggered: true, period: '2026-11-23' });
});
test('renewal gate triggers below 90%, including recorded Q3 84%', () => {
  expect(tripwireTriggered(90, '<', 90)).toBe(false);
  expect(tripwireTriggered(84, '<', 90)).toBe(true);
  expect(observations().find(o => o.id === 'renewals')).toMatchObject({ value: 84, assumptionStatus: 'Weakened', triggered: true });
});
test('effective pump duty revisit is strictly below 5%, not the instrument status boundary of 6%', () => {
  expect(tripwireTriggered(5, '<', 5)).toBe(false);
  expect(tripwireTriggered(4.9, '<', 5)).toBe(true);
  expect(observations().find(o => o.id === 'us-duty-rate')).toMatchObject({ value: 15, threshold: 5, triggered: false });
});
test('tariff-end probability revisit is strictly above 70%', () => {
  expect(tripwireTriggered(70, '>', 70)).toBe(false);
  expect(tripwireTriggered(70.1, '>', 70)).toBe(true);
  expect(observations().find(o => o.id === 'tariffs-end-probability')).toMatchObject({ value: 27, period: '2026-11-23' });
});
test('lost-on-price revisit is strictly below 20%, using completed October instead of November MTD', () => {
  expect(tripwireTriggered(20, '<', 20)).toBe(false);
  expect(tripwireTriggered(19.9, '<', 20)).toBe(true);
  expect(observations().find(o => o.id === 'lost-on-price')).toMatchObject({ value: 30, period: '2026-10', triggered: false });
});
test('SEA demand gate triggers below 8%, and 10.4% remains an estimate', () => {
  expect(tripwireTriggered(8, '<', 8)).toBe(false);
  expect(tripwireTriggered(7.9, '<', 8)).toBe(true);
  expect(observations().find(o => o.id === 'sea-demand')).toMatchObject({ value: 10.4, period: '2026E', triggered: false });
});
test('offline Vireon rounds carry different selected paths into second-order outcomes', () => {
  const s = createCaseScenario();
  s.rounds.push(generateCaseRound(s, 0));
  s.rounds[0].responseId = 'commit';
  const full = generateCaseRound(s, 1);
  s.rounds[0].responseId = 'pilot';
  const gated = generateCaseRound(s, 1);
  expect(full.worldUpdate).not.toBe(gated.worldUpdate);
  expect(full.worldState.deliveryReadiness).not.toBe(gated.worldState.deliveryReadiness);
  expect(full.reactions).toHaveLength(8);
  expect(caseBrief(s).signals).toHaveLength(7);
  expect(new Set(['A', 'B', 'C'].map(path => comparisonValue(path, 'Financial pressure'))).size).toBe(3);
});