import assert from 'node:assert/strict';
import test from 'node:test';
import calculator from './GradeCalculator.js';

test('secondary averages exclude missing assessments without discarding zero', () => {
  assert.equal(calculator.calculateSubjectAverage(12, null, null, null, null, null), 12);
  assert.equal(calculator.calculateSubjectAverage(0, 12, null, null, null, null), 6);
  assert.equal(calculator.calculateSubjectAverage(12, 16, null, 10, 14, 16), 14);
  assert.equal(calculator.calculateSubjectAverage(null, null, null, null, null, null), 0);
});

test('primary composition takes precedence over historical interrogation fields', () => {
  assert.equal(calculator.getMoyenneByCycle({ composition: 0, interro1: 18 }, 'primaire'), 0);
  assert.equal(calculator.getMoyenneByCycle({ composition: 14, interro1: 18 }, 'maternelle'), 14);
});

test('grouped bulletin records use the average of all assessments', () => {
  assert.equal(
    calculator.getMoyenneByCycle(
      { grades: [{ composition: 10 }, { composition: 16 }] },
      'primaire',
    ),
    13,
  );
});

test('weighted averages ignore missing scores and preserve zero scores', () => {
  assert.equal(calculator.calculateMoyennePondere([null, 12], [2, 1]), 12);
  assert.equal(calculator.calculateMoyennePondere([0, 12], [2, 1]), 4);
});
