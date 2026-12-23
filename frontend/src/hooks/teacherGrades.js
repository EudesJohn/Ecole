const fields = [
  'interro1',
  'interro2',
  'interro3',
  'dw',
  'd1',
  'd2',
  'composition',
  'note_cm',
  'note_cp',
];

/** Only edited students, with an explicit writable-column allowlist. */
export function buildGradeUpserts({ rows, dirty }, students, scope) {
  const ids = new Set(students.map((student) => String(student.id)));
  return Object.keys(dirty)
    .filter((id) => ids.has(id))
    .map((id) => {
      const grade = rows[id];
      const payload = Object.fromEntries(
        fields.map((field) => {
          const raw = grade[field];
          const value = raw == null || String(raw).trim() === '' ? null : Number(raw);
          if (value !== null && (!Number.isFinite(value) || value < 0 || value > 20)) {
            throw new Error('Toutes les notes doivent être comprises entre 0 et 20.');
          }
          return [field, value];
        }),
      );
      return {
        ...payload,
        // Single-composition edits replace legacy JSON arrays, which otherwise override the new value.
        compositions: dirty[id].includes('composition') ? [] : (grade.compositions ?? []),
        ...scope,
        student_id: id,
      };
    });
}
