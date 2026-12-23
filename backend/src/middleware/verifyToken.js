const { supabase, createUserClient } = require('../supabase');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

module.exports = async function verifyToken(req, res, next) {
  const authorization = req.headers.authorization;
  const match =
    typeof authorization === 'string' &&
    authorization.length <= 16400 &&
    authorization.match(/^Bearer\s+(\S+)$/i);
  if (!match) return res.status(401).json({ error: 'Authentification requise.' });
  try {
    const { data, error } = await supabase.auth.getUser(match[1]);
    const user = data?.user;
    if (error || !user) return res.status(401).json({ error: 'Session invalide ou expirée.' });
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('id, role, school_id, matiere, classe_assignee')
      .eq('id', user.id)
      .maybeSingle();
    if (profileError) throw profileError;
    if (
      !profile ||
      profile.id !== user.id ||
      !['parent', 'teacher', 'admin', 'super_admin'].includes(profile.role)
    )
      return res.status(403).json({ error: 'Profil indisponible.' });

    req.user = user;
    req.db = createUserClient(match[1]);
    req.profile = profile;
    req.role = profile.role;
    req.schoolId = profile.school_id;
    const selectedSchool = req.headers['x-school-id'];
    if (req.role === 'super_admin' && selectedSchool) {
      if (typeof selectedSchool !== 'string' || !UUID.test(selectedSchool))
        return res.status(400).json({ error: 'Établissement invalide.' });
      req.schoolId = selectedSchool;
    }
    if (req.role !== 'super_admin') {
      if (typeof req.schoolId !== 'string' || !UUID.test(req.schoolId))
        return res.status(403).json({ error: 'Aucun établissement associé.' });
      const { data: school, error: schoolError } = await supabase
        .from('schools')
        .select('status, restricted_until')
        .eq('id', req.schoolId)
        .maybeSingle();
      if (schoolError) throw schoolError;
      const expiredRestriction =
        school?.status === 'restricted' &&
        school.restricted_until &&
        new Date(school.restricted_until) <= new Date();
      if (!school || (school.status !== 'active' && !expiredRestriction)) {
        return res.status(403).json({ error: 'Accès à cet établissement suspendu.' });
      }
    }
    next();
  } catch (_error) {
    console.error('Identity service unavailable.');
    res.status(503).json({ error: 'Service d’authentification momentanément indisponible.' });
  }
};
