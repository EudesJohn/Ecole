import assert from 'node:assert/strict';
import test from 'node:test';

test('attendance payload excludes students from another class and empty statuses', async () => {
  const { attendanceRecords } = await import('./schoolData.js');
  const rows = attendanceRecords(
    { a: { status: 'present' }, b: { status: 'absent' }, c: { commentaire: 'Note' } },
    [{ id: 'a' }, { id: 'c' }],
    { classe_id: 'current' },
  );
  assert.deepEqual(rows, [
    { student_id: 'a', classe_id: 'current', status: 'present', commentaire: null },
  ]);
});

test('bulletin grouping preserves every assessment and a single coefficient per subject', async () => {
  const { groupSubjectGrades } = await import('./schoolData.js');
  const result = groupSubjectGrades([
    { matiere_id: 'math', composition: 0 },
    { matiere_id: 'math', composition: 18 },
    { matiere_id: 'fr', composition: 12 },
  ]);
  assert.equal(result.length, 2);
  assert.equal(result[0].grades.length, 2);
  assert.equal(result[0].grades[0].composition, 0);
});
