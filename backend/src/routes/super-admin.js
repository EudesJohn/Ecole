const router = require('express').Router();
const { supabase } = require('../supabase');
const verifyToken = require('../middleware/verifyToken');
const safeError = require('../utils/safeError');
const rollback = require('../utils/rollback');
const { z, uuid, name, password, validate } = require('../validation');

router.use(verifyToken, (req, res, next) => {
  if (req.role !== 'super_admin')
    return res.status(403).json({ error: 'Accès super-administrateur requis.' });
  next();
});

router.get('/', async (_req, res) => {
  try {
    const { data, error } = await supabase.rpc('list_schools_with_stats');
    if (error) throw error;
    res.json(data);
  } catch (error) {
    safeError(res, error, 'super-admin/list');
  }
});

router.post(
  '/schools',
  validate(
    z.object({
      nom: name,
      abreviation: z.string().regex(/^[A-Z]{2,5}$/),
      ville: z.string().trim().max(120).default(''),
      pays: name.default('Bénin'),
      adminEmail: z.string().trim().email().max(254),
      adminPassword: password,
      adminPrenom: name.default('Admin'),
      adminNom: name.optional(),
    }),
  ),
  async (req, res) => {
    let schoolId;
    let userId;
    try {
      const input = req.body;
      const { data: school, error } = await supabase
        .from('schools')
        .insert({
          nom: input.nom,
          abreviation: input.abreviation,
          ville: input.ville,
          pays: input.pays,
          admin_email: input.adminEmail,
        })
        .select()
        .single();
      if (error) throw error;
      schoolId = school.id;
      const auth = await supabase.auth.admin.createUser({
        email: input.adminEmail,
        password: input.adminPassword,
        email_confirm: true,
      });
      if (auth.error) throw auth.error;
      userId = auth.data.user.id;
      const profile = await supabase.from('profiles').upsert({
        id: userId,
        email: input.adminEmail,
        prenom: input.adminPrenom,
        nom: input.adminNom || input.nom,
        role: 'admin',
        school_id: schoolId,
      });
      if (profile.error) throw profile.error;
      const year = new Date().getFullYear();
      const config = await supabase.from('school_config').insert([
        { school_id: schoolId, key: 'current_trimestre', value: '1' },
        { school_id: schoolId, key: 'current_year', value: `${year}-${year + 1}` },
        { school_id: schoolId, key: 'primaire_compo_count', value: '3' },
        { school_id: schoolId, key: 'maternelle_compo_count', value: '3' },
      ]);
      if (config.error) throw config.error;
      res.status(201).json({ success: true, school });
    } catch (error) {
      if (userId) {
        await rollback(() => supabase.auth.admin.deleteUser(userId), 'school account creation');
      }
      if (schoolId) {
        await rollback(
          () => supabase.from('schools').delete().eq('id', schoolId),
          'school creation',
        );
      }
      safeError(res, error, 'super-admin/create');
    }
  },
);

router.param('id', (req, res, next, value) => {
  if (!uuid.safeParse(value).success)
    return res.status(400).json({ error: 'Identifiant invalide.' });
  next();
});

router.delete('/schools/:id', async (req, res) => {
  try {
    const { error } = await supabase.rpc('delete_school_data', { p_school_id: req.params.id });
    if (error) throw error;
    res.json({ success: true });
  } catch (error) {
    safeError(res, error, 'super-admin/delete');
  }
});

router.patch(
  '/schools/:id/restrict',
  validate(
    z
      .object({
        days: z.number().int().min(1).max(3650),
        reason: z.string().trim().max(500).default('Non spécifié'),
      })
      .strict(),
  ),
  async (req, res) => {
    try {
      const until = new Date(Date.now() + req.body.days * 86400000).toISOString();
      const { data, error } = await supabase
        .from('schools')
        .update({
          status: 'restricted',
          restricted_until: until,
          restricted_at: new Date().toISOString(),
          restriction_reason: req.body.reason,
        })
        .eq('id', req.params.id)
        .select()
        .single();
      if (error) throw error;
      res.json({ success: true, school: data });
    } catch (error) {
      safeError(res, error, 'super-admin/restrict');
    }
  },
);

router.patch('/schools/:id/activate', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('schools')
      .update({
        status: 'active',
        restricted_until: null,
        restricted_at: null,
        restriction_reason: null,
      })
      .eq('id', req.params.id)
      .select()
      .single();
    if (error) throw error;
    res.json({ success: true, school: data });
  } catch (error) {
    safeError(res, error, 'super-admin/activate');
  }
});

module.exports = router;
