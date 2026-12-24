import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../supabase';
import { useSchool } from '../contexts/SchoolContext';
import { STUDENT_COLUMNS } from '../utils/schoolData';
import { fetchAll } from '../services/pagination';

const initialData = {
  classes: [],
  matieres: [],
  students: [],
  teachers: [],
  absences: [],
  cahiers: [],
  grades: [],
  schoolConfig: {},
};

export function useAdminData() {
  const { school } = useSchool();
  const [state, setState] = useState({
    ...initialData,
    schoolId: null,
    loading: true,
    error: null,
  });
  const pending = useRef(null);

  const refresh = useCallback(async () => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    const signal = controller.signal;
    if (!school?.id) {
      setState({ ...initialData, loading: false, error: null });
      return;
    }
    setState((previous) => ({ ...previous, loading: true, error: null }));
    try {
      const config = await supabase
        .from('school_config')
        .select('key,value')
        .eq('school_id', school.id)
        .abortSignal(signal);
      if (config.error) throw config.error;
      const schoolConfig = Object.fromEntries(config.data.map(({ key, value }) => [key, value]));
      if (
        !schoolConfig.current_year ||
        !['1', '2', '3'].includes(String(schoolConfig.current_trimestre))
      )
        throw new Error('Configuration scolaire incomplète.');
      const all = (table, columns = '*', configure = (query) => query) =>
        fetchAll(
          () =>
            configure(supabase.from(table).select(columns).eq('school_id', school.id)).order('id'),
          { signal },
        );
      const [classes, matieres, students, teachers, absences, cahiers, grades] = await Promise.all([
        all('classes'),
        all('matieres', '*,classes(nom)'),
        all('students', `${STUDENT_COLUMNS},classes(nom)`),
        all('profiles', 'id,school_id,prenom,nom,email,role,matiere,classe_assignee', (query) =>
          query.eq('role', 'teacher'),
        ),
        all('absences', '*,students(nom,prenom,classes(nom)),matieres(nom)', (query) =>
          query.eq('school_year', schoolConfig.current_year),
        ),
        all('cahier_texte', '*,profiles(nom,prenom),matieres(nom),classes(nom)', (query) =>
          query.eq('school_year', schoolConfig.current_year),
        ),
        all('grades', '*', (query) => query.eq('school_year', schoolConfig.current_year)),
      ]);
      signal.throwIfAborted();
      setState({
        classes,
        matieres: matieres.map((item) => ({ ...item, classe: item.classes?.nom })),
        students: students.map((item) => ({ ...item, classe: item.classes?.nom })),
        teachers,
        absences,
        cahiers,
        grades,
        schoolConfig,
        schoolId: school.id,
        loading: false,
        error: null,
      });
    } catch (error) {
      if (!signal.aborted)
        setState({ ...initialData, schoolId: school.id, loading: false, error: error.message });
    }
  }, [school?.id]);

  useEffect(() => {
    void refresh();
    if (!school?.id) return () => pending.current?.abort();
    let timer;
    let channel = supabase.channel(`admin:${school.id}`);
    for (const table of [
      'classes',
      'students',
      'matieres',
      'profiles',
      'absences',
      'cahier_texte',
      'grades',
      'school_config',
    ]) {
      channel = channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table, filter: `school_id=eq.${school.id}` },
        () => {
          clearTimeout(timer);
          timer = setTimeout(refresh, 300);
        },
      );
    }
    channel.subscribe();
    return () => {
      clearTimeout(timer);
      pending.current?.abort();
      void supabase.removeChannel(channel);
    };
  }, [refresh, school?.id]);

  return {
    ...(state.schoolId === school?.id
      ? state
      : { ...initialData, loading: Boolean(school?.id), error: null }),
    refresh,
  };
}
