import { useCallback } from 'react';
import { supabase } from '../supabase';
import { fetchAll } from '../services/pagination';
import { useScopedAsync } from './useScopedAsync';

export const useTeacherData = (userProfile) => {
  const load = useCallback(
    async (signal) => {
      const schoolId = userProfile?.school_id;
      if (!schoolId) throw new Error('Établissement manquant.');
      const [classes, subjects, config] = await Promise.all([
        fetchAll(
          () =>
            supabase.from('classes').select('*').eq('school_id', schoolId).order('nom').order('id'),
          { signal },
        ),
        fetchAll(
          () =>
            supabase
              .from('matieres')
              .select('*, classes(nom)')
              .eq('school_id', schoolId)
              .order('nom')
              .order('id'),
          { signal },
        ),
        fetchAll(
          () => supabase.from('school_config').select('*').eq('school_id', schoolId).order('key'),
          { signal },
        ),
      ]);
      const schoolConfig = Object.fromEntries(config.map(({ key, value }) => [key, value]));
      if (
        !schoolConfig.current_year ||
        !['1', '2', '3'].includes(String(schoolConfig.current_trimestre))
      ) {
        throw new Error('Année scolaire ou trimestre non configuré. Contactez l’administration.');
      }
      const matieres = subjects.map((subject) => ({ ...subject, classe: subject.classes?.nom }));
      if (userProfile.role !== 'teacher') return { classes, matieres, schoolConfig };
      const assignedClasses = Array.isArray(userProfile.classe_assignee)
        ? userProfile.classe_assignee
        : [];
      const assignedSubjects = Array.isArray(userProfile.matiere) ? userProfile.matiere : [];
      return {
        classes: classes.filter((item) => assignedClasses.includes(item.nom)),
        matieres: matieres.filter(
          (item) => assignedClasses.includes(item.classe) && assignedSubjects.includes(item.nom),
        ),
        schoolConfig,
      };
    },
    [userProfile],
  );
  const request = useScopedAsync(userProfile ? JSON.stringify(userProfile) : null, load);
  return {
    classes: request.data?.classes || [],
    matieres: request.data?.matieres || [],
    schoolConfig: request.data?.schoolConfig || {},
    loading: request.loading,
    error: request.error,
    refresh: request.refresh,
  };
};
