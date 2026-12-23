export const STUDENT_COLUMNS =
  'id,school_id,matricule,nom,prenom,classe_id,date_naissance,sexe,telephone_parent,parent_id,verify_token,created_at,updated_at';

export function attendanceRecords(attendance, students, context) {
  return students.flatMap(({ id }) => {
    const entry = attendance[id];
    const status = typeof entry === 'string' ? entry : entry?.status;
    if (!['present', 'absent', 'retard'].includes(status)) return [];
    return [{ student_id: id, ...context, status, commentaire: entry?.commentaire || null }];
  });
}

export function groupSubjectGrades(grades) {
  const subjects = new Map();
  for (const grade of grades) {
    if (!subjects.has(grade.matiere_id)) {
      subjects.set(grade.matiere_id, {
        ...grade,
        matiere: grade.matiere || grade.matieres?.nom,
        grades: [],
      });
    }
    subjects.get(grade.matiere_id).grades.push(grade);
  }
  return [...subjects.values()];
}
