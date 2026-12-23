import { useState } from 'react';
import { supabase } from '../supabase';
import { useSchool } from '../contexts/SchoolContext';
import { fetchAll } from '../services/pagination';
import { groupSubjectGrades } from '../utils/schoolData';

export function useBulletin() {
  const [generatingPdf, setGeneratingPdf] = useState(null);
  const { school } = useSchool();

  async function handleGenerateBulletin(
    student,
    schoolConfig,
    classes,
    matieres,
    periodLabel = null,
  ) {
    if (generatingPdf) return false;
    setGeneratingPdf(student.id);
    try {
      if (!student.classe_id || !student.verify_token)
        throw new Error('Dossier élève incomplet. Contactez l’administrateur.');
      const term = Number(schoolConfig.current_trimestre);
      if (![1, 2, 3].includes(term) || !schoolConfig.current_year)
        throw new Error('Configuration scolaire incomplète.');
      const { data: stats, error } = await supabase.rpc('get_detailed_stats', {
        p_student_id: student.id,
        p_trimestre: term,
        p_school_year: schoolConfig.current_year,
        p_period_label: periodLabel,
      });
      if (error) throw error;
      const records = await fetchAll(() => {
        const query = supabase
          .from('grades')
          .select('*,matieres(nom,coefficient)')
          .eq('student_id', student.id)
          .eq('school_year', schoolConfig.current_year)
          .eq('trimestre', term)
          .eq('evaluation_type', 'composition')
          .order('id');
        return periodLabel ? query.eq('period_label', periodLabel) : query;
      });
      if (!records.length) throw new Error('Aucune note disponible pour cette période.');
      const gradesBySubject = groupSubjectGrades(records).map((grade) => {
        const range = stats.subject_stats.find((item) => item.matiere_id === grade.matiere_id);
        return { ...grade, max: range?.max ?? 0, min: range?.min ?? 0 };
      });
      const { generateQRDataUrl, downloadBulletin } = await import('../utils/bulletinTasks');
      const reference = new URL(
        `/verify/${student.verify_token}/${term}/${schoolConfig.current_year}`,
        window.location.origin,
      );
      if (periodLabel) reference.searchParams.set('p', periodLabel);
      const qrCodeDataUrl = await generateQRDataUrl(reference.href);
      const classroom = classes.find((item) => item.id === student.classe_id);
      const general = stats.general_stats;
      await downloadBulletin({
        student: {
          ...student,
          classe: classroom?.nom || student.classe,
          cycle: classroom?.cycle,
          dateNaissance: student.date_naissance,
        },
        gradesBySubject,
        matieres,
        classStats: {
          effectif: general.effectif,
          plusForte: general.max_moyenne,
          plusFaible: general.min_moyenne,
          studentAverage: general.moyenne_generale,
          rang: general.rang,
        },
        qrCodeDataUrl,
        trimestre: `${term}${term === 1 ? 'er' : 'ème'}`,
        schoolYear: schoolConfig.current_year,
        periodLabel,
        schoolInfo: school,
      });
      return true;
    } finally {
      setGeneratingPdf(null);
    }
  }

  return { handleGenerateBulletin, generatingPdf };
}
