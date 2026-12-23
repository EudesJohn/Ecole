const { supabase } = require('../supabase');

module.exports = async function generateMatricule(schoolId) {
  if (!schoolId) throw new Error('Établissement obligatoire.');
  const { data, error } = await supabase.rpc('get_next_matricule_for_school', {
    p_school_id: schoolId,
  });
  if (error) throw error;
  return data;
};
