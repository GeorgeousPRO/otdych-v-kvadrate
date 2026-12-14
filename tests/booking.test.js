import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estimateStay, formatAge, plural, validGuestCount } from '../src/booking.js';

for (const [day, price] of [230, 230, 230, 230, 280, 280, 280].entries()) {
  const iso = n => '2026-12-' + (14 + n);
  test('One night starting on ' + iso(day), () => {
    const stay = estimateStay(iso(day), iso(day + 1));
    assert.equal(stay.total, price);
    assert.equal(stay.discount, 0);
    assert.equal(stay.weekend, Number(day >= 4));
  });
}

for (const [service, cost] of [['', 0], ['Баня', 150], ['Купель', 150], ['Баня и купель', 250]]) {
  test('Extras charged once, outside the discount: ' + (service || 'none'), () => {
    assert.equal(estimateStay('2026-12-14', '2026-12-15', service).total, 230 + cost);
    assert.deepEqual(estimateStay('2026-12-18', '2026-12-20', service),
      { nights: 2, weekdays: 0, weekend: 2, discount: 15, extra: cost, total: 476 + cost });
  });
}

test('Mixed nights include Friday and exclude checkout', () => {
  assert.equal(estimateStay('2026-12-17', '2026-12-19').total, 433.5);
  assert.equal(estimateStay('2026-12-20', '2026-12-22').total, 433.5);
});

test('Full weeks and a partial week across New Year', () => {
  assert.deepEqual(estimateStay('2026-12-18', '2027-01-02', 'Баня'),
    { nights: 15, weekdays: 8, weekend: 7, discount: 15, extra: 150, total: 3380 });
});

test('Leap day and daylight saving boundaries count calendar nights', () => {
  assert.equal(estimateStay('2028-02-28', '2028-03-01').nights, 2);
  assert.equal(estimateStay('2026-03-28', '2026-03-30').nights, 2);
});

test('Missing, impossible or reversed dates and unknown services cannot be priced', () => {
  for (const args of [['', '2026-12-15'], ['2026-12-15', ''], ['bad', '2026-12-15'],
    ['2026-02-29', '2026-03-03'], ['2026-12-18', '2026-12-18'], ['2026-12-19', '2026-12-18'],
    ['2026-12-18', '2026-12-19', 'unknown']]) {
    assert.equal(estimateStay(...args), null, args.join(' '));
  }
});

test('At least one adult and at most eight guests including children', () => {
  for (const pair of [[1, 0], [1, 7], [8, 0], [2, 6]]) assert.ok(validGuestCount(...pair));
  for (const pair of [[0, 1], [9, 0], [8, 1], [2, 7], [1, -1], [2.5, 0], [NaN, 0]]) {
    assert.equal(validGuestCount(...pair), false);
  }
});

test('Russian age and duration labels', () => {
  assert.deepEqual([0, 1, 2, 5, 11, 14, 17].map(formatAge),
    ['до 1 года', '1 год', '2 года', '5 лет', '11 лет', '14 лет', '17 лет']);
  assert.deepEqual([1, 2, 5, 11, 21, 112].map(n => plural(n, ['ночь', 'ночи', 'ночей'])),
    ['ночь', 'ночи', 'ночей', 'ночей', 'ночь', 'ночей']);
});
