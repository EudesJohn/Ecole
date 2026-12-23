import { useCallback, useState } from 'react';
import { supabase } from '../supabase';
import { fetchAll } from '../services/pagination';
import { groupSubjectGrades } from '../utils/schoolData';
import GradeCalculator from '../utils/GradeCalculator';
import { useScopedAsync } from './useScopedAsync';

export function useParentDashboardData(student) {
  const studentId = student?.id;
  const schoolId = student?.school_id;
  const classId = student?.classe_id;
  const cycle = student?.cycle;
  const isPrimary = ['primaire', 'maternelle'].includes(cycle?.toLowerCase());
  const identity = student ? JSON.stringify([studentId, schoolId, classId, cycle]) : null;
  const [trimesterChoice, setTrimesterChoice] = useState(null);
  const [periodChoice, setPeriodChoice] = useState(null);

  const loadConfig = useCallback(
    async (signal) => {
      if (!schoolId || !studentId || !classId)
        throw new Error('Session élève incomplète. Veuillez vous reconnecter.');
      const rows = await fetchAll(
        () => supabase.from('school_config').select('*').eq('school_id', schoolId).order('key'),
        { signal },
      );
      const config = Object.fromEntries(rows.map(({ key, value }) => [key, value]));
      if (!config.current_year || !['1', '2', '3'].includes(String(config.current_trimestre))) {
        throw new Error('Année scolaire ou trimestre non configuré. Contactez l’administration.');
      }
      return config;
    },
    [schoolId, studentId, classId],
  );
  const configRequest = useScopedAsync(identity, loadConfig);
  const schoolConfig = configRequest.data || {};
  const year = schoolConfig.current_year;
  const trimesterScope = JSON.stringify([identity, year]);
  const selectedTrimestre = configRequest.ready
    ? trimesterChoice?.scope === trimesterScope
      ? trimesterChoice.value
      : String(schoolConfig.current_trimestre)
    : null;
  const setSelectedTrimestre = (value) => setTrimesterChoice({ scope: trimesterScope, value });
  const periodScope =
    configRequest.ready && isPrimary ? JSON.stringify([identity, year, selectedTrimestre]) : null;
  const loadPeriods = useCallback(
    async (signal) => {
      const rows = await fetchAll(
        () =>
          supabase
            .from('grades')
            .select('id,period_label,created_at')
            .eq('school_id', schoolId)
            .eq('student_id', studentId)
            .eq('school_year', year)
            .eq('trimestre', Number(selectedTrimestre))
            .eq('evaluation_type', 'composition')
            .order('created_at', { ascending: false })
            .order('id'),
        { signal },
      );
      return [...new Set(rows.map((row) => row.period_label).filter(Boolean))];
    },
    [schoolId, studentId, year, selectedTrimestre],
  );
  const periodRequest = useScopedAsync(periodScope, loadPeriods);
  const availablePeriods = periodRequest.data || [];
  const selectedPeriod =
    periodChoice?.scope === periodScope && availablePeriods.includes(periodChoice.value)
      ? periodChoice.value
      : availablePeriods[0] || null;
  const setSelectedPeriod = (value) => setPeriodChoice({ scope: periodScope, value });

  const load = useCallback(
    async (signal) => {
      const gradeQuery = () =>
        supabase
          .from('grades')
          .select('*, matieres(nom)')
          .eq('school_id', schoolId)
          .eq('student_id', studentId)
          .eq('school_year', year)
          .eq('trimestre', Number(selectedTrimestre))
          .eq('evaluation_type', 'composition')
          .eq('period_label', isPrimary ? selectedPeriod : `Trimestre ${selectedTrimestre}`)
          .order('id');
      const historyQueries = [1, 2, 3].map(async (trimestre) => {
        if (isPrimary && String(trimestre) === selectedTrimestre && !selectedPeriod)
          return [trimestre, null];
        const { data, error } = await supabase
          .rpc('get_detailed_stats', {
            p_student_id: studentId,
            p_trimestre: trimestre,
            p_school_year: year,
            p_period_label:
              isPrimary && String(trimestre) === selectedTrimestre ? selectedPeriod : null,
          })
          .abortSignal(signal);
        if (error) throw error;
        return [trimestre, data?.general_stats || null];
      });
      const [matieres, gradeRows, absences, cahierResponse, historyRows] = await Promise.all([
        fetchAll(
          () =>
            supabase
              .from('matieres')
              .select('*')
              .eq('school_id', schoolId)
              .eq('classe_id', classId)
              .order('id'),
          { signal },
        ),
        isPrimary && !selectedPeriod ? [] : fetchAll(gradeQuery, { signal }),
        fetchAll(
          () =>
            supabase
              .from('absences')
              .select('*')
              .eq('school_id', schoolId)
              .eq('student_id', studentId)
              .eq('school_year', year)
              .order('date', { ascending: false })
              .order('id'),
          { signal },
        ),
        supabase
          .from('cahier_texte')
          .select('*, matieres(nom), profiles(nom, prenom)')
          .eq('school_id', schoolId)
          .eq('classe_id', classId)
          .eq('school_year', year)
          .order('date', { ascending: false })
          .order('id')
          .limit(30)
          .abortSignal(signal),
        Promise.all(historyQueries),
      ]);
      if (cahierResponse.error) throw cahierResponse.error;
      const grades = groupSubjectGrades(
        gradeRows.map((row) => ({ ...row, matiere: row.matieres?.nom })),
      );
      const averages = grades.map((grade) => GradeCalculator.getMoyenneByCycle(grade, cycle));
      const coefficients = grades.map(
        (grade) =>
          Number(matieres.find((subject) => subject.id === grade.matiere_id)?.coefficient) || 1,
      );
      const history = Object.fromEntries(historyRows);
      const currentStats = history[selectedTrimestre];
      return {
        grades,
        matieres,
        absences,
        history,
        cahierEntries: (cahierResponse.data || []).map((entry) => ({
          ...entry,
          matiere: entry.matieres?.nom,
          teacherName: entry.profiles
            ? `${entry.profiles.prenom} ${entry.profiles.nom}`
            : 'Professeur',
        })),
        alerts: grades.flatMap((grade, index) =>
          averages[index] < 10
            ? [
                {
                  matiere: grade.matiere,
                  moyenne: averages[index].toFixed(1),
                  message: `⚠️ ${grade.matiere} — ${averages[index].toFixed(1)}/20`,
                },
              ]
            : [],
        ),
        moyenneGenerale: GradeCalculator.calculateMoyennePondere(averages, coefficients),
        totalPoints: averages.reduce(
          (sum, average, index) => sum + average * coefficients[index],
          0,
        ),
        totalCoeffs: coefficients.reduce((sum, coefficient) => sum + coefficient, 0),
        stats: {
          effectif: currentStats?.effectif ?? 0,
          rang: currentStats?.rang ?? null,
          max_moyenne: currentStats?.max_moyenne ?? null,
          min_moyenne: currentStats?.min_moyenne ?? null,
        },
      };
    },
    [schoolId, studentId, classId, year, selectedTrimestre, selectedPeriod, isPrimary, cycle],
  );
  const scope =
    configRequest.ready && (!isPrimary || periodRequest.ready)
      ? JSON.stringify([identity, year, selectedTrimestre, isPrimary ? selectedPeriod : null])
      : null;
  const dataRequest = useScopedAsync(scope, load);
  const error = configRequest.error || periodRequest.error || dataRequest.error;
  const retry = () => {
    if (configRequest.error) configRequest.refresh();
    else if (periodRequest.error) periodRequest.refresh();
    else dataRequest.refresh();
  };
  return {
    ...dataRequest.data,
    schoolConfig,
    selectedTrimestre,
    setSelectedTrimestre,
    availablePeriods,
    selectedPeriod,
    setSelectedPeriod,
    isPrimary,
    error,
    retry,
    ready: dataRequest.ready,
    loading: Boolean(student) && !error && !dataRequest.ready,
  };
}
