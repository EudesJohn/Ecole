const assert = require('node:assert/strict');
const test = require('node:test');

test('grade requests preserve zero and reject out-of-range and nonnumeric marks', async () => {
  const { gradeInput } = require('../src/validation');
  const base = {
    student_id: '11111111-1111-4111-8111-111111111111',
    matiere_id: '22222222-2222-4222-8222-222222222222',
    school_year: '2026-2027',
    trimestre: 1,
    evaluation_type: 'composition',
    period_label: 'Janvier',
  };
  assert.equal(gradeInput.parse({ ...base, composition: '0' }).composition, 0);
  assert.equal(gradeInput.parse({ ...base, composition: '' }).composition, null);
  for (const composition of [-1, 21, '12abc', Infinity, ' ', '0x10', true, {}, []]) {
    assert.equal(gradeInput.safeParse({ ...base, composition }).success, false);
  }
  assert.equal(gradeInput.safeParse({ ...base, school_id: 'untrusted' }).success, false);
});
