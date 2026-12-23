const router = require('express').Router();
const verifyToken = require('../middleware/verifyToken');
const { uuid, gradeInput, absenceInput, validate } = require('../validation');
const safeError = require('../utils/safeError');

router.use(verifyToken, (req, res, next) => {
  if (!['teacher', 'admin'].includes(req.role))
    return res.status(403).json({ error: 'Accès réservé à l’équipe pédagogique.' });
  next();
});

router.post('/grades', validate(gradeInput), async (req, res) => {
  try {
    const { data, error } = await req.db
      .from('grades')
      .upsert(
        { ...req.body, school_id: req.schoolId },
        {
          onConflict: 'student_id,matiere_id,trimestre,school_year,evaluation_type,period_label',
        },
      )
      .select();
    if (error) throw error;
    res.json({ success: true, data });
  } catch (error) {
    safeError(res, error, 'teacher/grades');
  }
});

router.post('/absences', validate(absenceInput), async (req, res) => {
  try {
    const { data, error } = await req.db
      .from('absences')
      .upsert(
        { ...req.body, school_id: req.schoolId },
        {
          onConflict: 'student_id,date,matiere_id,school_year',
        },
      )
      .select();
    if (error) throw error;
    res.json({ success: true, data });
  } catch (error) {
    safeError(res, error, 'teacher/absences');
  }
});

router.get('/class/:classe_id', async (req, res) => {
  if (!uuid.safeParse(req.params.classe_id).success)
    return res.status(400).json({ error: 'Classe invalide.' });
  try {
    const { data, error } = await req.db
      .from('students')
      .select(
        'id, school_id, matricule, nom, prenom, classe_id, sexe, date_naissance, verify_token, classes(nom)',
      )
      .eq('classe_id', req.params.classe_id)
      .eq('school_id', req.schoolId)
      .order('nom');
    if (error) throw error;
    res.json(data);
  } catch (error) {
    safeError(res, error, 'teacher/class');
  }
});

module.exports = router;
