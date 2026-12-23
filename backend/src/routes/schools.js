const router = require('express').Router();
const { supabase } = require('../supabase');
const verifyToken = require('../middleware/verifyToken');
const rateLimit = require('../middleware/rateLimit');
const { z, name, validate } = require('../validation');
const safeError = require('../utils/safeError');

router.get('/register-status', (_req, res) =>
  res.json({
    selfServiceEnabled: false,
    message: 'Contactez la plateforme pour créer votre établissement.',
  }),
);
router.post('/register', (_req, res) =>
  res.status(403).json({ error: 'Inscription sur invitation uniquement.', code: 'SIGNUP_CLOSED' }),
);
router.get(
  '/info/:abreviation',
  rateLimit({ prefix: 'school-info', max: 30, windowMs: 300000 }),
  async (req, res) => {
    if (!/^[a-z]{2,5}$/i.test(req.params.abreviation))
      return res.status(400).json({ error: 'Code invalide.' });
    try {
      const { data, error } = await supabase
        .from('schools')
        .select('id, nom, abreviation, ville, pays, logo_url')
        .eq('abreviation', req.params.abreviation.toUpperCase())
        .eq('status', 'active')
        .maybeSingle();
      if (error) throw error;
      if (!data) return res.status(404).json({ error: 'Établissement introuvable.' });
      res.json(data);
    } catch (error) {
      safeError(res, error, 'schools/info');
    }
  },
);

router.use(verifyToken);
router.get('/my-school', async (req, res) => {
  try {
    if (!req.schoolId) return res.status(400).json({ error: 'Sélectionnez un établissement.' });
    const { data, error } = await req.db
      .from('schools')
      .select('id, nom, abreviation, ville, pays, logo_url, status, restricted_until')
      .eq('id', req.schoolId)
      .single();
    if (error) throw error;
    res.json(data);
  } catch (error) {
    safeError(res, error, 'schools/read');
  }
});
router.patch(
  '/my-school',
  validate(
    z
      .object({
        nom: name.optional(),
        ville: name.optional(),
        pays: name.optional(),
        logo_url: z.string().url().startsWith('https://').max(2000).optional(),
      })
      .strict(),
  ),
  async (req, res) => {
    if (!['admin', 'super_admin'].includes(req.role) || !req.schoolId)
      return res.status(403).json({ error: 'Accès refusé.' });
    try {
      const { data, error } = await supabase
        .from('schools')
        .update(req.body)
        .eq('id', req.schoolId)
        .select()
        .single();
      if (error) throw error;
      res.json({ success: true, school: data });
    } catch (error) {
      safeError(res, error, 'schools/update');
    }
  },
);
module.exports = router;
