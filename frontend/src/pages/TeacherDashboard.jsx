import { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '../hooks/useAuth';
import Sidebar from '../components/UI/Sidebar';
import { Button } from '../components/UI/Button';
import SkeletonLoader from '../components/UI/SkeletonLoader';
import { AnimatePresence } from 'framer-motion';
import { useBulletin } from '../hooks/useBulletin';
import { useTeacherData } from '../hooks/useTeacherData';
import { supabase } from '../supabase';
import {
  AlertCircle,
  CheckCircle,
  Users,
  BookOpen,
  ClipboardCheck,
  Award,
  Download,
  Plus,
} from 'lucide-react';
import { GradesTable } from '../components/Dashboard/Teacher/GradesTable';
import { CahierForm } from '../components/Dashboard/Teacher/CahierForm';
import { EntityTable } from '../components/Dashboard/Admin/EntityTable';
import GradeCalculator from '../utils/GradeCalculator';
import { STUDENT_COLUMNS, attendanceRecords } from '../utils/schoolData';
import { fetchAll } from '../services/pagination';
import { useScopedAsync } from '../hooks/useScopedAsync';
import { buildGradeUpserts } from '../hooks/teacherGrades';

const TeacherDashboard = () => {
  const { user, userProfile } = useAuth();
  const [activeTab, setActiveTab] = useState('overview');
  const [notification, setNotification] = useState(null);
  const [saving, setSaving] = useState(false);
  const [selectedClass, setSelectedClass] = useState('');
  const [selectedMatiere, setSelectedMatiere] = useState('');
  const [createdPeriods, setCreatedPeriods] = useState({ key: '', values: [] });
  const [periodChoice, setPeriodChoice] = useState(null);
  const [presenceDate, setPresenceDate] = useState(new Date().toISOString().split('T')[0]);
  const [cahierForm, setCahierForm] = useState({
    date: '',
    h_debut: '',
    h_fin: '',
    chapitre: '',
    resume: '',
  });
  const [editCahierId, setEditCahierId] = useState(null);
  const {
    classes,
    matieres,
    schoolConfig,
    loading,
    error: baseError,
    refresh: refreshBase,
  } = useTeacherData(userProfile);
  const { handleGenerateBulletin, generatingPdf } = useBulletin();

  const selectedClassData = useMemo(() => {
    return classes.find((c) => c.nom === selectedClass);
  }, [classes, selectedClass]);

  const isPrimary = useMemo(() => {
    return ['primaire', 'maternelle'].includes(selectedClassData?.cycle?.toLowerCase());
  }, [selectedClassData]);

  const showNotif = (msg, type = 'success') => {
    let friendlyMsg = msg || 'Une erreur inattendue est survenue.';
    if (friendlyMsg.includes('duplicate key') || friendlyMsg.includes('23505')) {
      friendlyMsg = 'Une entrée identique existe déjà.';
    }
    setNotification({ message: friendlyMsg, type });
    setTimeout(() => setNotification(null), 3000);
  };

  const schoolId = userProfile?.school_id;
  const classId = selectedClassData?.id;
  const subjectId = matieres.find(
    (item) => item.nom === selectedMatiere && item.classe_id === classId,
  )?.id;
  const year = schoolConfig.current_year;
  const trimestre = Number(schoolConfig.current_trimestre);
  const classScope = classId && year ? JSON.stringify([schoolId, classId, year]) : null;
  const periodScope =
    classScope && subjectId && isPrimary
      ? JSON.stringify([classScope, subjectId, trimestre])
      : null;
  const selectedPeriod =
    periodChoice?.key === periodScope
      ? periodChoice.value
      : new Date().toLocaleDateString('fr-FR', { month: 'long' });
  const setSelectedPeriod = (value) => setPeriodChoice({ key: periodScope, value });
  const periodLabel = isPrimary ? selectedPeriod : `Trimestre ${trimestre}`;
  const gradeScope =
    classScope && subjectId
      ? JSON.stringify([classScope, subjectId, trimestre, periodLabel])
      : null;
  const attendanceScope =
    gradeScope && presenceDate ? JSON.stringify([classScope, subjectId, presenceDate]) : null;

  const loadStudents = useCallback(
    (signal) =>
      fetchAll(
        () =>
          supabase
            .from('students')
            .select(STUDENT_COLUMNS)
            .eq('school_id', schoolId)
            .eq('classe_id', classId)
            .order('nom')
            .order('id'),
        { signal },
      ),
    [schoolId, classId],
  );
  const studentRequest = useScopedAsync(classScope, loadStudents);
  const students = studentRequest.data || [];

  const loadGrades = useCallback(
    async (signal) => {
      const rows = await fetchAll(
        () =>
          supabase
            .from('grades')
            .select('*')
            .eq('school_id', schoolId)
            .eq('matiere_id', subjectId)
            .eq('trimestre', trimestre)
            .eq('school_year', year)
            .eq('evaluation_type', 'composition')
            .eq('period_label', periodLabel)
            .order('id'),
        { signal },
      );
      return { rows: Object.fromEntries(rows.map((row) => [row.student_id, row])), dirty: {} };
    },
    [schoolId, subjectId, trimestre, year, periodLabel],
  );
  const gradeRequest = useScopedAsync(gradeScope, loadGrades);
  const grades = gradeRequest.data?.rows || {};
  const gradesReady = studentRequest.ready && gradeRequest.ready;

  const loadPeriods = useCallback(
    async (signal) => {
      const rows = await fetchAll(
        () =>
          supabase
            .from('grades')
            .select('id,period_label,created_at')
            .eq('school_id', schoolId)
            .eq('matiere_id', subjectId)
            .eq('evaluation_type', 'composition')
            .eq('trimestre', trimestre)
            .eq('school_year', year)
            .order('created_at', { ascending: false })
            .order('id'),
        { signal },
      );
      return [...new Set(rows.map((row) => row.period_label).filter(Boolean))];
    },
    [schoolId, subjectId, trimestre, year],
  );
  const periodRequest = useScopedAsync(periodScope, loadPeriods);
  const availablePeriods = [
    ...new Set([
      ...(periodScope ? [selectedPeriod] : []),
      ...(periodRequest.data || []),
      ...(createdPeriods.key === periodScope ? createdPeriods.values : []),
    ]),
  ];

  const handleCreatePeriod = () => {
    const name = prompt('Nom de la nouvelle composition (ex: Janvier, Février) :');
    if (name && name.trim()) {
      const trimmed = name.trim();
      if (!availablePeriods.includes(trimmed)) {
        setCreatedPeriods((prev) => ({
          key: periodScope,
          values: [trimmed, ...(prev.key === periodScope ? prev.values : [])],
        }));
      }
      setSelectedPeriod(trimmed);
    }
  };

  const loadCahier = useCallback(
    async (signal) => {
      const { data, error } = await supabase
        .from('cahier_texte')
        .select('*, matieres(nom)')
        .eq('school_id', schoolId)
        .eq('classe_id', classId)
        .eq('school_year', year)
        .order('date', { ascending: false })
        .limit(10)
        .abortSignal(signal);
      if (error) throw error;
      return (data || []).map((d) => ({ ...d, matiere: d.matieres?.nom }));
    },
    [schoolId, classId, year],
  );
  const cahierRequest = useScopedAsync(classScope, loadCahier);
  const cahierEntries = cahierRequest.data || [];
  useEffect(() => {
    setCahierForm({ date: '', h_debut: '', h_fin: '', chapitre: '', resume: '' });
    setEditCahierId(null);
  }, [classScope]);

  const loadAttendance = useCallback(
    async (signal) => {
      const rows = await fetchAll(
        () =>
          supabase
            .from('absences')
            .select('student_id,status,commentaire')
            .eq('school_id', schoolId)
            .eq('classe_id', classId)
            .eq('matiere_id', subjectId)
            .eq('date', presenceDate)
            .eq('school_year', year)
            .order('id'),
        { signal },
      );
      return Object.fromEntries(rows.map((row) => [row.student_id, row]));
    },
    [schoolId, classId, subjectId, presenceDate, year],
  );
  const attendanceRequest = useScopedAsync(attendanceScope, loadAttendance);
  const attendance = attendanceRequest.data || {};
  const attendanceReady = studentRequest.ready && attendanceRequest.ready;
  const setAttendance = attendanceRequest.setData;

  const handleSaveGrades = async () => {
    if (saving || !gradesReady) {
      showNotif(
        'Sélectionnez une classe et une matière, puis attendez le chargement des notes.',
        'error',
      );
      return;
    }

    setSaving(true);
    try {
      const cls = classes.find((c) => c.nom === selectedClass);
      const mat = matieres.find((m) => m.nom === selectedMatiere && m.classe_id === cls?.id);

      const schoolId = userProfile?.school_id;
      if (!mat || !schoolId) throw new Error('Sélection invalide.');
      const upserts = buildGradeUpserts(gradeRequest.data, students, {
        matiere_id: mat.id,
        trimestre,
        school_year: year,
        evaluation_type: 'composition',
        period_label: periodLabel,
        school_id: schoolId,
      });
      if (!upserts.length) {
        showNotif('Aucune note modifiée.');
        return;
      }
      const { error } = await supabase.from('grades').upsert(upserts, {
        onConflict: 'student_id,matiere_id,trimestre,school_year,evaluation_type,period_label',
      });
      if (error) throw error;
      gradeRequest.setData((previous) => ({ ...previous, dirty: {} }));
      showNotif('Notes enregistrées !');
    } catch (err) {
      showNotif(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSavePresence = async () => {
    if (saving || !attendanceReady) {
      showNotif(
        'Sélectionnez une classe et une matière, puis attendez le chargement de l’appel.',
        'error',
      );
      return;
    }
    const cls = classes.find((c) => c.nom === selectedClass);
    const mat = matieres.find((m) => m.nom === selectedMatiere && m.classe_id === cls?.id);
    if (!cls || !mat) return;

    setSaving(true);
    try {
      const schoolId = userProfile?.school_id;
      const upserts = attendanceRecords(attendance, students, {
        classe_id: cls.id,
        matiere_id: mat.id,
        date: presenceDate,
        school_year: schoolConfig.current_year,
        ...(schoolId ? { school_id: schoolId } : {}),
      });
      if (!upserts.length) throw new Error('Aucune présence renseignée.');

      const { error } = await supabase
        .from('absences')
        .upsert(upserts, { onConflict: 'student_id,date,matiere_id,school_year' });
      if (error) throw error;
      showNotif('Appel enregistré !');
    } catch (err) {
      showNotif(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleMarkAllPresent = () => {
    if (!attendanceReady || saving) return;
    const newState = { ...attendance };
    students.forEach((s) => {
      const current = newState[s.id] || {};
      newState[s.id] =
        typeof current === 'object'
          ? { ...current, status: 'present' }
          : { status: 'present', commentaire: '' };
    });
    setAttendance(newState);
  };

  const handleSaveCahier = async () => {
    if (saving || !classId || !subjectId || !year) {
      showNotif('Veuillez sélectionner une classe et une matière.', 'error');
      return;
    }
    setSaving(true);
    try {
      const cls = classes.find((c) => c.nom === selectedClass);
      const mat = matieres.find((m) => m.nom === selectedMatiere && m.classe_id === cls?.id);
      const schoolId = userProfile?.school_id;
      const payload = {
        teacher_id: user?.id,
        classe_id: cls.id,
        matiere_id: mat.id,
        date: cahierForm.date || new Date().toISOString().split('T')[0],
        heure: `${cahierForm.h_debut} - ${cahierForm.h_fin}`,
        chapitre: cahierForm.chapitre,
        resume: cahierForm.resume,
        school_year: schoolConfig.current_year,
        ...(schoolId ? { school_id: schoolId } : {}),
      };

      const res = editCahierId
        ? await supabase
            .from('cahier_texte')
            .update(payload)
            .eq('id', editCahierId)
            .eq('school_id', schoolId)
            .eq('classe_id', classId)
            .eq('school_year', year)
        : await supabase.from('cahier_texte').insert([payload]);

      if (res.error) throw res.error;
      showNotif('Cahier mis à jour !');
      setCahierForm({ date: '', h_debut: '', h_fin: '', chapitre: '', resume: '' });
      setEditCahierId(null);
      cahierRequest.refresh();
    } catch (err) {
      showNotif(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading)
    return (
      <div className="flex min-h-screen bg-gray-50">
        <Sidebar role="teacher" activeTab={activeTab} />
        <div className="flex-1 p-8">
          <SkeletonLoader type="card" count={3} />
        </div>
      </div>
    );

  return (
    <div className="flex min-h-screen bg-[#fcfdfe]">
      <Sidebar role="teacher" activeTab={activeTab} onTabChange={setActiveTab} />

      <main className="flex-1 p-6 md:p-10 pt-20 md:pt-10 overflow-auto">
        <header className="mb-10">
          <h1 className="text-3xl font-display font-black text-slate-900 tracking-tight">
            Espace Professeur
          </h1>
          <p className="text-slate-400 font-medium text-sm mt-1">
            Gestion pédagogique et suivi des élèves
          </p>
        </header>

        {[
          ['Configuration', baseError, refreshBase],
          ['Élèves', studentRequest.error, studentRequest.refresh],
          ['Notes', gradeRequest.error, gradeRequest.refresh],
          ['Compositions', periodRequest.error, periodRequest.refresh],
          ['Appel', attendanceRequest.error, attendanceRequest.refresh],
          ['Cahier de texte', cahierRequest.error, cahierRequest.refresh],
        ]
          .filter(([, error]) => error)
          .map(([label, error, retry]) => (
            <div
              key={label}
              role="alert"
              className="mb-4 rounded-xl bg-red-50 p-4 text-red-800 flex items-center justify-between gap-4"
            >
              <span>
                {label} : {error.message || 'Chargement impossible.'}
              </span>
              <Button variant="ghost" onClick={retry}>
                Réessayer
              </Button>
            </div>
          ))}
        {(studentRequest.loading ||
          gradeRequest.loading ||
          attendanceRequest.loading ||
          cahierRequest.loading ||
          periodRequest.loading) && (
          <p role="status" className="mb-4 text-sm text-slate-500">
            Chargement des données de la sélection…
          </p>
        )}

        <section className="mb-10 grid sm:grid-cols-2 gap-4">
          <select
            disabled={saving}
            value={selectedClass}
            onChange={(e) => {
              setSelectedClass(e.target.value);
              setSelectedMatiere('');
            }}
            className="input-slb"
          >
            <option value="">Sélectionner une classe</option>
            {classes.map((c) => (
              <option key={c.id} value={c.nom}>
                {c.nom}
              </option>
            ))}
          </select>
          <div className="space-y-1">
            <select
              disabled={saving || !selectedClass}
              value={selectedMatiere}
              onChange={(e) => {
                setSelectedMatiere(e.target.value);
                setEditCahierId(null);
                setCahierForm({ date: '', h_debut: '', h_fin: '', chapitre: '', resume: '' });
              }}
              className="input-slb w-full"
            >
              <option value="">Sélectionner une matière</option>
              {matieres
                .filter((m) => !selectedClass || m.classe === selectedClass)
                .map((m) => (
                  <option key={m.id} value={m.nom}>
                    {m.nom}
                  </option>
                ))}
            </select>
            {selectedMatiere && (
              <p className="text-[10px] font-black text-blue-600 uppercase tracking-widest pl-2">
                Coefficient :{' '}
                {matieres.find((m) => m.nom === selectedMatiere && m.classe === selectedClass)
                  ?.coefficient || 1}
              </p>
            )}
          </div>
          {isPrimary && (
            <div className="space-y-3">
              <div className="flex items-center gap-3 overflow-x-auto pb-2 no-scrollbar">
                <button
                  onClick={handleCreatePeriod}
                  disabled={saving || !subjectId}
                  className="flex-shrink-0 w-10 h-10 flex items-center justify-center rounded-xl border-2 border-dashed border-slate-200 text-slate-400 hover:border-blue-400 hover:text-blue-500 hover:bg-blue-50 transition-all group"
                  title="Nouvelle composition"
                >
                  <Plus size={20} className="group-hover:scale-110 transition-transform" />
                </button>

                {availablePeriods.map((p) => (
                  <button
                    key={p}
                    disabled={saving}
                    onClick={() => setSelectedPeriod(p)}
                    className={`flex-shrink-0 px-5 py-2 rounded-xl text-xs font-black transition-all border ${
                      selectedPeriod === p
                        ? 'bg-royal-gradient text-white border-blue-600 shadow-lg shadow-blue-200 scale-105'
                        : 'bg-white text-slate-500 border-slate-200 hover:border-blue-200 hover:text-blue-400'
                    }`}
                  >
                    {p}
                  </button>
                ))}

                {availablePeriods.length === 0 && (
                  <button
                    disabled={saving || !subjectId}
                    className="px-5 py-2 rounded-xl text-xs font-black bg-gold-50 text-gold-600 border border-gold-100"
                    onClick={() =>
                      setSelectedPeriod(new Date().toLocaleDateString('fr-FR', { month: 'long' }))
                    }
                  >
                    {selectedPeriod}
                  </button>
                )}
              </div>
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest pl-1">
                Sélectionnez ou créez une composition (Mois)
              </p>
            </div>
          )}
        </section>

        <AnimatePresence mode="wait">
          {activeTab === 'overview' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              <div className="glass-card p-8 flex items-center gap-6">
                <Users className="text-blue-600" size={32} />
                <div>
                  <p className="text-xs font-black text-slate-400 uppercase">Élèves</p>
                  <h3 className="text-2xl font-bold">{students.length}</h3>
                </div>
              </div>
              <div className="glass-card p-8 flex items-center gap-6">
                <BookOpen className="text-indigo-600" size={32} />
                <div>
                  <p className="text-xs font-black text-slate-400 uppercase">Matières</p>
                  <h3 className="text-2xl font-bold">{matieres.length}</h3>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'notes' && (
            <fieldset disabled={!gradesReady || saving} className="min-w-0">
              <GradesTable
                students={students}
                grades={grades}
                isPrimary={isPrimary}
                coefficient={
                  matieres.find((m) => m.nom === selectedMatiere && m.classe === selectedClass)
                    ?.coefficient || 1
                }
                updateGrade={(sid, field, value) => {
                  if (!gradesReady || saving) return;
                  gradeRequest.setData((previous) => ({
                    rows: {
                      ...previous.rows,
                      [sid]: {
                        ...previous.rows[sid],
                        [field]: value,
                        ...(field === 'composition' ? { compositions: [] } : {}),
                      },
                    },
                    dirty: {
                      ...previous.dirty,
                      [sid]: [...new Set([...(previous.dirty[sid] || []), field])],
                    },
                  }));
                }}
                onSave={handleSaveGrades}
                saving={saving}
                compoCount={selectedClassData?.compo_count || 1}
              />
            </fieldset>
          )}

          {activeTab === 'cahier' && (
            <CahierForm
              form={cahierForm}
              setForm={setCahierForm}
              onSubmit={handleSaveCahier}
              entries={cahierEntries}
              onEdit={(e) => {
                if (saving) return;
                setSelectedMatiere(e.matiere || '');
                setCahierForm({
                  ...e,
                  h_debut: (e.heure || '').split(' - ')[0],
                  h_fin: (e.heure || '').split(' - ')[1] || '',
                });
                setEditCahierId(e.id);
              }}
              onDelete={async (id) => {
                if (!window.confirm('Supprimer cette entrée ?')) return;
                setSaving(true);
                try {
                  const { error } = await supabase
                    .from('cahier_texte')
                    .delete()
                    .eq('id', id)
                    .eq('school_id', schoolId)
                    .eq('classe_id', classId)
                    .eq('school_year', year);
                  if (error) throw error;
                  showNotif('Entrée supprimée !');
                  cahierRequest.refresh();
                } catch (err) {
                  showNotif(err.message, 'error');
                } finally {
                  setSaving(false);
                }
              }}
              saving={saving}
              editId={editCahierId}
              currentUserId={user?.id}
            />
          )}

          {activeTab === 'appel' && (
            <div className="space-y-6">
              <div className="glass-card p-6 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-emerald-50 rounded-2xl flex items-center justify-center text-emerald-600">
                    <ClipboardCheck size={24} />
                  </div>
                  <div>
                    <h3 className="text-lg font-black text-slate-800">Feuille d&apos;appel</h3>
                    <input
                      disabled={saving}
                      type="date"
                      value={presenceDate}
                      onChange={(e) => setPresenceDate(e.target.value)}
                      className="text-xs font-bold text-slate-400 bg-transparent border-none p-0 focus:ring-0"
                    />
                  </div>
                </div>
                <div className="flex gap-3">
                  <Button
                    disabled={!attendanceReady || saving}
                    variant="ghost"
                    onClick={handleMarkAllPresent}
                    size="sm"
                    className="text-emerald-600 hover:bg-emerald-50"
                  >
                    Tout le monde est présent
                  </Button>
                  <Button
                    disabled={!attendanceReady}
                    variant="primary"
                    onClick={handleSavePresence}
                    loading={saving}
                  >
                    Enregistrer l&apos;appel
                  </Button>
                </div>
              </div>

              <div className="glass-card overflow-hidden">
                <table className="w-full">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-100">
                      <th className="text-left px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">
                        Élèves
                      </th>
                      <th className="text-center px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">
                        Présence
                      </th>
                      <th className="text-left px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">
                        Note / Notification
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {students.map((s) => {
                      const att =
                        typeof attendance[s.id] === 'object'
                          ? attendance[s.id]
                          : { status: attendance[s.id], commentaire: '' };
                      return (
                        <tr key={s.id} className="hover:bg-slate-50/50 transition-colors">
                          <td className="px-6 py-4 font-bold text-slate-700">
                            {s.prenom} {s.nom}
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex justify-center gap-2">
                              {['present', 'absent', 'retard'].map((status) => (
                                <button
                                  key={status}
                                  disabled={!attendanceReady || saving}
                                  onClick={() =>
                                    setAttendance((prev) => {
                                      const current = prev[s.id] || {};
                                      const commentaire =
                                        typeof current === 'object' ? current.commentaire : '';
                                      return { ...prev, [s.id]: { status, commentaire } };
                                    })
                                  }
                                  className={`px-3 py-1.5 rounded-xl text-[10px] font-black uppercase transition-all ${
                                    att.status === status
                                      ? status === 'present'
                                        ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-200'
                                        : status === 'absent'
                                          ? 'bg-red-500 text-white shadow-lg shadow-red-200'
                                          : 'bg-amber-500 text-white shadow-lg shadow-amber-200'
                                      : 'bg-slate-50 text-slate-400 hover:bg-slate-100'
                                  }`}
                                >
                                  {status === 'present'
                                    ? 'Présent'
                                    : status === 'absent'
                                      ? 'Absent'
                                      : 'Retard'}
                                </button>
                              ))}
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <input
                              type="text"
                              disabled={!attendanceReady || saving}
                              placeholder="Note (ex: Travail non fait...)"
                              className="input-slb w-full !py-2 !text-xs"
                              value={att.commentaire || ''}
                              onChange={(e) =>
                                setAttendance((prev) => {
                                  const current = prev[s.id] || {};
                                  const status =
                                    typeof current === 'object' ? current.status : current;
                                  return {
                                    ...prev,
                                    [s.id]: { status, commentaire: e.target.value },
                                  };
                                })
                              }
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'moyennes' && (
            <div className="space-y-6">
              <div className="glass-card p-6 flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-blue-50 rounded-2xl flex items-center justify-center text-blue-600">
                    <Award size={24} />
                  </div>
                  <div>
                    <h3 className="text-lg font-black text-slate-800">Moyennes de la classe</h3>
                    <p className="text-xs text-slate-400 font-medium">
                      {selectedClass || 'Sélectionnez une classe'}
                    </p>
                  </div>
                </div>
              </div>
              <div className="glass-card overflow-hidden">
                <table className="w-full">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-100">
                      <th className="text-left px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">
                        Élève
                      </th>
                      <th className="text-center px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">
                        Moyenne
                      </th>
                      <th className="text-right px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">
                        Appréciation
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {students.map((s) => {
                      const sg = grades[s.id] || {};
                      let displayMoy = '--.--';
                      let displayApp = 'Pas de notes';

                      if (Object.keys(sg).length > 0) {
                        if (isPrimary) {
                          const moy = GradeCalculator.getMoyenneByCycle(
                            sg,
                            selectedClassData?.cycle,
                          );
                          displayMoy = moy >= 10 ? '1 / 1' : '0 / 1';
                          displayApp = GradeCalculator.getAppreciation(moy);
                        } else {
                          const moy = GradeCalculator.calculateSubjectAverage(
                            sg.interro1,
                            sg.interro2,
                            sg.interro3,
                            sg.dw,
                            sg.d1,
                            sg.d2,
                          );
                          displayMoy = moy.toFixed(2);
                          displayApp = GradeCalculator.getAppreciation(moy);
                        }
                      }

                      return (
                        <tr key={s.id}>
                          <td className="px-6 py-4 font-bold text-slate-700">
                            {s.prenom} {s.nom}
                          </td>
                          <td className="px-6 py-4 text-center font-black text-blue-600">
                            {displayMoy}
                          </td>
                          <td className="px-6 py-4 text-right">
                            <span className="px-2 py-1 bg-slate-50 text-[10px] font-bold text-slate-400 rounded-lg uppercase">
                              {displayApp}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'bulletins' && (
            <EntityTable
              items={students}
              colName="students"
              onExtraAction={async (item) => {
                try {
                  await handleGenerateBulletin(item, schoolConfig, classes, matieres);
                } catch (err) {
                  showNotif(err.message, 'error');
                }
              }}
              extraActionIcon={Download}
              extraActionLabel="Bulletin"
              generatingId={generatingPdf}
              columns={[
                { key: 'matricule', label: 'Matricule' },
                {
                  key: 'fullname',
                  label: 'Élève',
                  render: (s) => (
                    <span className="font-bold">
                      {s.prenom} {s.nom}
                    </span>
                  ),
                },
                { key: 'classe', label: 'Classe', render: () => selectedClass },
              ]}
            />
          )}
        </AnimatePresence>
      </main>

      {notification && (
        <div
          className={`fixed bottom-4 right-4 p-4 rounded-xl shadow-lg text-white flex items-center gap-2 z-50 ${notification.type === 'error' ? 'bg-red-500' : 'bg-emerald-500'}`}
        >
          {notification.type === 'error' ? <AlertCircle size={20} /> : <CheckCircle size={20} />}
          <span className="font-bold">{notification.message}</span>
        </div>
      )}
    </div>
  );
};

export default TeacherDashboard;
