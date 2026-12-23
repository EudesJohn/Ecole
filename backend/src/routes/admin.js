const router = require('express').Router();
const crypto = require('node:crypto');
const { supabase, createAuthClient } = require('../supabase');
const verifyToken = require('../middleware/verifyToken');
const rateLimit = require('../middleware/rateLimit');
const generateMatricule = require('../utils/generateMatricule');
const safeError = require('../utils/safeError');
const rollback = require('../utils/rollback');
const { z, uuid, name, password, validate } = require('../validation');
const temporaryPassword = () => crypto.randomBytes(12).toString('base64url');

router.post(
  '/recover-password',
  rateLimit({ prefix: 'password-recovery', max: 5, windowMs: 3600000 }),
  validate(z.object({ email: z.string().email().max(254) })),
  async (req, res) => {
    try {
      const origin = (process.env.APP_ORIGINS || 'https://erp-ecole.bj').split(',')[0].trim();
      const { error } = await createAuthClient().auth.resetPasswordForEmail(req.body.email, {
        redirectTo: `${origin}/reset-password`,
      });
      if (error) console.error('Password recovery service:', error.code || 'unavailable');
      res.json({
        success: true,
        message: 'Si cette adresse correspond à un compte, un lien de récupération sera envoyé.',
      });
    } catch (error) {
      safeError(res, error, 'admin/recovery');
    }
  },
);

router.use(verifyToken, (req, res, next) => {
  if (!['admin', 'super_admin'].includes(req.role))
    return res.status(403).json({ error: 'Accès administrateur requis.' });
  if (!req.schoolId && req.path !== '/reset-own-password')
    return res.status(400).json({ error: 'Sélectionnez un établissement.' });
  next();
});

async function createAccount(attributes, profile, complete) {
  const { data, error } = await supabase.auth.admin.createUser({
    ...attributes,
    email_confirm: true,
    user_metadata: { prenom: profile.prenom, nom: profile.nom },
  });
  if (error) throw error;
  if (!data?.user?.id) throw new Error('Account creation returned no user.');
  try {
    const { error: profileError } = await supabase
      .from('profiles')
      .upsert({ ...profile, id: data.user.id, email: attributes.email });
    if (profileError) throw profileError;
    await complete(data.user.id);
    return data.user.id;
  } catch (cause) {
    await rollback(() => supabase.auth.admin.deleteUser(data.user.id), 'account creation');
    throw cause;
  }
}

router.post('/matricule', async (req, res) => {
  try {
    res.json({ matricule: await generateMatricule(req.schoolId) });
  } catch (error) {
    safeError(res, error, 'admin/matricule');
  }
});

router.post(
  '/students',
  validate(
    z.object({
      nom: name,
      prenom: name,
      classe_id: uuid,
      date_naissance: z.string().date().nullable().optional(),
      sexe: z.enum(['M', 'F']).nullable().optional(),
      telephone_parent: z.string().trim().max(30).optional(),
    }),
  ),
  async (req, res) => {
    try {
      const { data: classroom, error } = await supabase
        .from('classes')
        .select('id')
        .eq('id', req.body.classe_id)
        .eq('school_id', req.schoolId)
        .maybeSingle();
      if (error) throw error;
      if (!classroom)
        return res.status(400).json({ error: 'Classe invalide pour cet établissement.' });
      const matricule = await generateMatricule(req.schoolId);
      const { data: school, error: schoolError } = await supabase
        .from('schools')
        .select('abreviation')
        .eq('id', req.schoolId)
        .single();
      if (schoolError) throw schoolError;
      const pin = temporaryPassword();
      const email = `${matricule.replace(/\s+/g, '').toLowerCase()}@${school.abreviation.toLowerCase()}.bj`;
      await createAccount(
        { email, password: pin },
        { role: 'parent', school_id: req.schoolId, nom: req.body.nom, prenom: req.body.prenom },
        async (parentId) => {
          const result = await supabase
            .from('students')
            .insert({ ...req.body, matricule, parent_id: parentId, school_id: req.schoolId });
          if (result.error) throw result.error;
        },
      );
      res.status(201).json({ success: true, matricule, pin });
    } catch (error) {
      safeError(res, error, 'admin/create-student');
    }
  },
);

router.post(
  '/teachers',
  validate(
    z.object({
      email: z.string().trim().email().max(254),
      prenom: name,
      nom: name,
      password: password.optional(),
      matiere: z.array(name).max(100).default([]),
      classe_assignee: z.array(name).max(100).default([]),
    }),
  ),
  async (req, res) => {
    try {
      const { email, prenom, nom, matiere, classe_assignee } = req.body;
      const secret = req.body.password || temporaryPassword();
      const teacherId = await createAccount(
        { email, password: secret },
        { prenom, nom, role: 'teacher', matiere, classe_assignee, school_id: req.schoolId },
        async () => {},
      );
      res.status(201).json({ success: true, teacherId, password: secret });
    } catch (error) {
      safeError(res, error, 'admin/create-teacher');
    }
  },
);

for (const [path, table, field] of [
  ['teachers/reset-password', 'profiles', 'newPassword'],
  ['students/reset-pin', 'students', 'newPin'],
]) {
  router.post(
    `/${path}`,
    validate(z.object({ id: uuid, [field]: password.nullable().optional() })),
    async (req, res) => {
      try {
        let query = supabase
          .from(table)
          .select(table === 'students' ? 'parent_id' : 'id')
          .eq('id', req.body.id)
          .eq('school_id', req.schoolId);
        if (table === 'profiles') query = query.eq('role', 'teacher');
        const { data, error } = await query.maybeSingle();
        if (error) throw error;
        if (!data) return res.status(404).json({ error: 'Compte introuvable.' });
        const secret = req.body[field] || temporaryPassword();
        const userId = table === 'students' ? data.parent_id : data.id;
        if (!userId) return res.status(409).json({ error: 'Aucun compte associé.' });
        if (table === 'students') {
          const parent = await supabase
            .from('profiles')
            .select('id')
            .eq('id', userId)
            .eq('school_id', req.schoolId)
            .eq('role', 'parent')
            .maybeSingle();
          if (parent.error) throw parent.error;
          if (!parent.data) return res.status(409).json({ error: 'Compte parent incohérent.' });
        }
        const result = await supabase.auth.admin.updateUserById(userId, { password: secret });
        if (result.error) throw result.error;
        res.json({ success: true, [table === 'students' ? 'pin' : 'password']: secret });
      } catch (error) {
        safeError(res, error, 'admin/reset-credentials');
      }
    },
  );
}

router.post(
  '/reset-own-password',
  rateLimit({ prefix: 'own-password', max: 5, windowMs: 3600000 }),
  validate(z.object({ currentPassword: z.string().min(1).max(128), newPassword: password })),
  async (req, res) => {
    try {
      const { data, error } = await createAuthClient().auth.signInWithPassword({
        email: req.user.email,
        password: req.body.currentPassword,
      });
      if (error || data?.user?.id !== req.user.id)
        return res.status(401).json({ error: 'Mot de passe actuel incorrect.' });
      const result = await supabase.auth.admin.updateUserById(req.user.id, {
        password: req.body.newPassword,
      });
      if (result.error) throw result.error;
      res.json({ success: true });
    } catch (error) {
      safeError(res, error, 'admin/own-password');
    }
  },
);

router.delete('/:kind/:id', async (req, res) => {
  if (!['students', 'teachers'].includes(req.params.kind) || !uuid.safeParse(req.params.id).success)
    return res.status(400).json({ error: 'Suppression invalide.' });
  try {
    const { error } = await supabase.rpc('delete_school_account', {
      p_school_id: req.schoolId,
      p_id: req.params.id,
      p_kind: req.params.kind,
    });
    if (error) throw error;
    res.json({ success: true });
  } catch (error) {
    safeError(res, error, 'admin/delete-account');
  }
});

module.exports = router;
