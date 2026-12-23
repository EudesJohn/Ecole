/**
 * Helper centralisé pour les erreurs serveur (FIND-009).
 * - Journal de contexte uniquement, sans données personnelles ni secrets
 * - Message générique côté client (aucune fuite d'infos DB/Supabase)
 *
 * Usage dans les catch :
 *   } catch (error) {
 *     return safeError(res, error, 'admin/students');
 *   }
 */
const safeError = (res, _error, context = '') => {
  console.error(`[API]${context ? ` ${context}:` : ''} operation failed`);
  // Ne pas divulguer error.message au client : il peut contenir des
  // détails Postgres (contraintes, tables, politiques RLS).
  return res.status(500).json({
    error: 'Une erreur interne est survenue. Veuillez réessayer.',
  });
};

module.exports = safeError;
