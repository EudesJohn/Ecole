const router = require('express').Router();
const { supabase } = require('../supabase');
const rateLimit = require('../middleware/rateLimit');
const safeError = require('../utils/safeError');
const { z, schoolYear } = require('../validation');

router.use(rateLimit({ prefix: 'bulletin-verification', max: 30, windowMs: 300000 }));
router.get('/student/:matricule', (_req, res) =>
  res.status(410).json({ error: 'Utilisez le QR code du bulletin le plus récent.' }),
);
router.get('/verify/:token', async (req, res) => {
  const result = z
    .object({
      token: z.string().regex(/^[a-f0-9]{32}$/),
      trimestre: z.coerce.number().int().min(1).max(3),
      school_year: schoolYear,
      period_label: z.string().trim().min(1).max(120).optional(),
    })
    .safeParse({ ...req.query, token: req.params.token });
  if (!result.success) return res.status(400).json({ error: 'Référence de bulletin invalide.' });
  try {
    const value = result.data;
    const { data, error } = await supabase.rpc('verify_bulletin_by_token', {
      p_token: value.token,
      p_trimestre: value.trimestre,
      p_school_year: value.school_year,
      p_period_label: value.period_label || null,
    });
    if (error) throw error;
    if (!data) return res.status(404).json({ error: 'Bulletin introuvable.' });
    res.json(data);
  } catch (error) {
    safeError(res, error, 'parent/verify');
  }
});
module.exports = router;
