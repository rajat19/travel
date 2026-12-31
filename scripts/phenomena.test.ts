import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isOn, monthsOn, whenLabel, type Phenomenon } from '../src/lib/phenomena';

test('phenomenon months wrap across December', () => {
  assert.deepEqual(monthsOn({ start: 3, end: 5 }), [3, 4, 5]);
  assert.deepEqual(monthsOn({ start: 11, end: 2 }), [1, 2, 11, 12]); // Nov–Feb
  assert.deepEqual(monthsOn({ start: 7, end: 7 }), [7]);
  assert.equal(monthsOn({ start: 1, end: 12 }).length, 12);
  assert.ok(isOn({ start: 11, end: 2 }, 12) && !isOn({ start: 11, end: 2 }, 3));
  const p = { start: 11, end: 2, peak: 1, varies: true } as Phenomenon;
  assert.equal(whenLabel(p), 'Nov–Feb · peak Jan · dates vary');
  assert.equal(whenLabel({ start: 4, end: 4 } as Phenomenon), 'Apr');
});
