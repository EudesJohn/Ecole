const { z } = require('zod');

const uuid = z.string().uuid();
const name = z.string().trim().min(1).max(120);
const password = z.string().min(12).max(128);
const schoolYear = z.string().regex(/^20\d{2}-20\d{2}$/);
const mark = z.preprocess((value) => {
  if (value === '' || value === undefined) return null;
  // Accept decimal form values, not whitespace, hexadecimal or coercible objects.
  if (typeof value === 'string') return /^\d+(?:\.\d+)?$/.test(value) ? Number(value) : NaN;
  return value;
}, z.number().finite().min(0).max(20).nullable());
const gradeInput = z
  .object({
    student_id: uuid,
    matiere_id: uuid,
    interro1: mark,
    interro2: mark,
    interro3: mark,
    dw: mark,
    d1: mark,
    d2: mark,
    note_cm: mark,
    note_cp: mark,
    composition: mark,
    trimestre: z.number().int().min(1).max(3),
    school_year: schoolYear,
    evaluation_type: z.enum(['etape', 'composition']),
    period_label: name,
  })
  .strict();
const absenceInput = z
  .object({
    student_id: uuid,
    classe_id: uuid,
    matiere_id: uuid,
    date: z.string().date(),
    status: z.enum(['present', 'absent', 'retard']),
    school_year: schoolYear,
    commentaire: z.string().trim().max(1000).nullable().optional(),
  })
  .strict();

function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success)
      return res.status(400).json({
        error: 'Données invalides.',
        fields: result.error.issues.map((issue) => issue.path.join('.')),
      });
    req.body = result.data;
    next();
  };
}

module.exports = { z, uuid, name, password, schoolYear, gradeInput, absenceInput, validate };
