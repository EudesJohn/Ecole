import { useState } from 'react';
import Sidebar from '../components/UI/Sidebar';
import Modal from '../components/UI/Modal';
import { Button } from '../components/UI/Button';
import SkeletonLoader from '../components/UI/SkeletonLoader';
import { AnimatePresence } from 'framer-motion';
import { useBulletin } from '../hooks/useBulletin';
import { useAdminData } from '../hooks/useAdminData';
import { supabase } from '../supabase';
import { apiRequest } from '../services/api';
import {
  Download,
  AlertCircle,
  CheckCircle,
  Settings,
  RefreshCw,
  GraduationCap,
} from 'lucide-react';
import { OverviewTab } from '../components/Dashboard/Admin/OverviewTab';
import { EntityTable } from '../components/Dashboard/Admin/EntityTable';
import EcolesTab from '../components/Dashboard/Admin/EcolesTab';
import { useSchool } from '../contexts/SchoolContext';
import { useAuth } from '../hooks/useAuth';

const AdminDashboard = () => {
  const { school, schools, setSchool, updateSchool } = useSchool();
  const { role } = useAuth();
  const [activeTab, setActiveTab] = useState('overview');
  const [searchTerm, setSearchTerm] = useState('');
  const [notification, setNotification] = useState(null);
  const [saving, setSaving] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalType, setModalType] = useState('');
  const [editItem, setEditItem] = useState(null);
  const [formData, setFormData] = useState({});

  const {
    classes,
    matieres,
    students,
    teachers,
    absences,
    cahiers,
    schoolConfig,
    loading,
    error,
    refresh,
  } = useAdminData();

  const { handleGenerateBulletin, generatingPdf } = useBulletin();

  const showNotif = (msg, type = 'success', duration = 3000) => {
    // Map technical PG errors to user friendly messages
    let friendlyMsg = msg;
    if (msg.includes('duplicate key') || msg.includes('23505')) {
      if (msg.includes('matricule'))
        friendlyMsg = 'Ce matricule est déjà utilisé par un autre élève.';
      else if (msg.includes('email')) friendlyMsg = 'Cet email est déjà associé à un compte.';
      else if (msg.includes('nom')) friendlyMsg = 'Cet élément (nom/titre) existe déjà.';
      else friendlyMsg = 'Un enregistrement identique existe déjà dans la base.';
    }

    setNotification({ message: friendlyMsg, type });
    if (duration > 0) {
      setTimeout(() => setNotification(null), duration);
    }
  };

  const handleConfigSave = async (updatedConfig) => {
    setSaving(true);
    try {
      if (!school?.id) {
        showNotif('Aucune école sélectionnée.', 'error');
        return;
      }

      // Filter out temp frontend fields
      const toUpdate = {};
      if (updatedConfig.current_trimestre)
        toUpdate.current_trimestre = updatedConfig.current_trimestre;
      if (updatedConfig.current_year) toUpdate.current_year = updatedConfig.current_year;
      if (updatedConfig.primaire_compo_count)
        toUpdate.primaire_compo_count = updatedConfig.primaire_compo_count;
      if (updatedConfig.maternelle_compo_count)
        toUpdate.maternelle_compo_count = updatedConfig.maternelle_compo_count;

      // IMPORTANT: include school_id so each school has its own isolated config row.
      // onConflict uses the composite key (school_id, key).
      const updates = Object.entries(toUpdate).map(([key, value]) =>
        supabase
          .from('school_config')
          .upsert({ school_id: school.id, key, value }, { onConflict: 'school_id,key' }),
      );

      const results = await Promise.all(updates);
      const failed = results.find((r) => r.error);
      if (failed) throw failed.error;

      showNotif('Configuration mise à jour !');
      setFormData({}); // Clear temp year edit
      refresh();
    } catch (err) {
      showNotif(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSchoolInfo = async (updates) => {
    setSaving(true);
    try {
      await updateSchool(updates);
      showNotif('Informations mises à jour !');
      setFormData((prev) => {
        const next = { ...prev };
        delete next.school_name;
        delete next.school_ville;
        delete next.school_pays;
        return next;
      });
    } catch (err) {
      showNotif(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    if (!modalType) return;
    setSaving(true);
    try {
      // 1. Prepare Payload
      const payload = { ...formData };

      // Remove UI-only or relation-based fields that aren't in the DB schema
      const fields =
        {
          professeurs: [
            'email',
            'prenom',
            'nom',
            'matiere',
            'classe_assignee',
            ...(!editItem ? ['password'] : []),
          ],
          eleves: ['nom', 'prenom', 'classe_id', 'date_naissance', 'sexe', 'telephone_parent'],
          students: ['nom', 'prenom', 'classe_id', 'date_naissance', 'sexe', 'telephone_parent'],
          classes: ['nom', 'niveau', 'cycle', 'effectif', 'promotion_order', 'compo_count'],
          matieres: ['nom', 'coefficient', 'category', 'classe_id'],
        }[modalType] || [];
      Object.keys(payload).forEach((field) => {
        if (!fields.includes(field) || payload[field] === '') delete payload[field];
      });
      if (editItem && modalType === 'professeurs') delete payload.email;

      // 2. Decide Strategy (API for Create Student/Teacher, Supabase for everything else)
      const isNewSensitive =
        !editItem &&
        (modalType === 'professeurs' || modalType === 'eleves' || modalType === 'students');

      if (isNewSensitive) {
        const endpoint = modalType === 'professeurs' ? 'admin/teachers' : 'admin/students';
        const result = await apiRequest(endpoint, {
          method: 'POST',
          body: payload,
          schoolId: school.id,
        });

        if (modalType === 'professeurs') {
          showNotif(
            `Professeur ajouté. Mot de passe provisoire : ${result.password}`,
            'success',
            15000,
          );
        } else {
          showNotif(
            `Succès ! Élève ajouté. Matricule: ${result.matricule}. Code PIN Parent: ${result.pin}`,
          );
        }
      } else {
        // Direct Supabase Update/Insert
        const tableMap = {
          classes: 'classes',
          matieres: 'matieres',
          professeurs: 'profiles',
          eleves: 'students',
          students: 'students',
        };
        const table = tableMap[modalType] || modalType;

        let res;
        if (editItem) {
          res = await supabase.from(table).update(payload).eq('id', editItem.id);
        } else {
          // Inject school_id for new entries
          if (school?.id) {
            payload.school_id = school.id;
          }
          // Use upsert for non-sensitive management tables to avoid "Duplicate Key" errors
          if (['classes', 'matieres'].includes(table)) {
            const conflictTarget = table === 'classes' ? 'nom,school_id' : 'nom,classe_id';
            res = await supabase.from(table).upsert([payload], { onConflict: conflictTarget });
          } else {
            // For students and teachers, we use insert but the showNotif will catch and map the duplicate key error
            res = await supabase.from(table).insert([payload]);
          }
        }

        if (res.error) {
          console.error(`Supabase Error (${table}):`, res.error);
          throw new Error(res.error.message || 'Erreur lors de la sauvegarde');
        }
        showNotif('Enregistré avec succès !');
      }

      setModalOpen(false);
      refresh();
    } catch (err) {
      console.error('Save Error:', err);
      showNotif(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (type, id) => {
    if (!window.confirm('Confirmer la suppression ?')) return;

    setSaving(true);
    try {
      const tableMap = {
        professeurs: 'profiles',
        eleves: 'students',
        classes: 'classes',
        matieres: 'matieres',
      };
      const table = tableMap[type] || type;

      if (['students', 'profiles'].includes(table)) {
        await apiRequest(`admin/${table === 'profiles' ? 'teachers' : 'students'}/${id}`, {
          method: 'DELETE',
          schoolId: school.id,
        });
      } else {
        const { error } = await supabase
          .from(table)
          .delete()
          .eq('id', id)
          .eq('school_id', school.id);
        if (error) throw error;
      }

      showNotif('Supprimé avec succès !');
      refresh();
    } catch (err) {
      console.error('Delete error:', err);
      showNotif(`Erreur lors de la suppression: ${err.message}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleResetCredentials = async (item) => {
    const isStudent = item.matricule !== undefined;
    const typeLabel = isStudent ? 'du parent' : 'du professeur';
    if (!window.confirm(`Générer un nouveau mot de passe pour le compte ${typeLabel} ?`)) return;

    setSaving(true);
    try {
      const endpoint = isStudent ? 'admin/students/reset-pin' : 'admin/teachers/reset-password';
      const result = await apiRequest(endpoint, {
        method: 'POST',
        body: { id: item.id },
        schoolId: school.id,
      });

      if (isStudent) {
        showNotif(`Nouveau code PIN Parent : ${result.pin}`, 'success', 15000);
      } else {
        showNotif(`Nouveau mot de passe Professeur : ${result.password}`, 'success', 15000);
      }
      refresh();
    } catch (err) {
      showNotif(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const openModal = (type, item = null) => {
    setModalType(type);
    setEditItem(item);
    setFormData(item ? { ...item } : { sexe: 'M' });
    setModalOpen(true);
  };

  if (loading)
    return (
      <div className="flex min-h-screen bg-gray-50">
        <Sidebar role={role} activeTab={activeTab} onTabChange={setActiveTab} />
        <div className="flex-1 p-8 pt-20 md:pt-8">
          <SkeletonLoader type="card" count={3} />
        </div>
      </div>
    );

  if (error)
    return (
      <div className="flex min-h-screen bg-gray-50">
        <Sidebar role={role} activeTab={activeTab} onTabChange={setActiveTab} />
        <main className="flex-1 p-8 pt-20 md:pt-8" role="alert">
          <h1 className="text-2xl font-display font-black text-slate-900 mb-2">
            Chargement impossible
          </h1>
          <p className="text-slate-500 mb-6">{error}</p>
          {error === 'Configuration scolaire incomplète.' && school ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const year = formData.current_year?.trim();
                if (!year) {
                  showNotif('Renseignez une année scolaire (ex: 2025-2026).', 'error');
                  return;
                }
                handleConfigSave({
                  current_year: year,
                  current_trimestre: formData.current_trimestre || '1',
                });
              }}
              className="max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-sm border border-slate-100"
            >
              <p className="text-sm text-slate-600">
                L’année scolaire ou le trimestre de cet établissement n’est pas défini.
                Renseignez-les pour débloquer le tableau de bord.
              </p>
              <div>
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">
                  Année scolaire
                </label>
                <input
                  type="text"
                  className="input-slb w-full font-mono"
                  value={formData.current_year ?? ''}
                  onChange={(e) => setFormData({ ...formData, current_year: e.target.value })}
                  placeholder="ex: 2025-2026"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">
                  Trimestre actuel
                </label>
                <select
                  className="input-slb w-full"
                  value={formData.current_trimestre || '1'}
                  onChange={(e) => setFormData({ ...formData, current_trimestre: e.target.value })}
                >
                  <option value="1">1er Trimestre</option>
                  <option value="2">2ème Trimestre</option>
                  <option value="3">3ème Trimestre</option>
                </select>
              </div>
              {notification && (
                <p
                  className={`text-sm font-semibold ${notification.type === 'error' ? 'text-red-600' : 'text-emerald-600'}`}
                >
                  {notification.message}
                </p>
              )}
              <div className="flex flex-wrap gap-3">
                <Button type="submit" loading={saving}>
                  Enregistrer la configuration
                </Button>
                <Button type="button" variant="secondary" onClick={refresh}>
                  Réessayer
                </Button>
              </div>
            </form>
          ) : (
            <Button onClick={refresh}>Réessayer</Button>
          )}
        </main>
      </div>
    );

  return (
    <div className="flex min-h-screen bg-[#fcfdfe]">
      <Sidebar role={role} activeTab={activeTab} onTabChange={setActiveTab} />

      <main className="flex-1 p-6 md:p-10 pt-24 md:pt-10 overflow-auto">
        {/* Show school selection prompt for super_admin when no school selected */}
        {role === 'super_admin' && !school && schools.length > 0 ? (
          <div className="min-h-flex items-center justify-center bg-[#fcfdfe]">
            <div className="text-center p-8">
              <div className="w-16 h-16 mx-auto mb-6 bg-indigo-900/20 rounded-3xl flex items-center justify-center">
                <svg
                  className="w-8 h-8 text-indigo-600"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 1118 0z"
                  />
                </svg>
              </div>
              <h2 className="text-3xl font-display font-black text-slate-900 mb-4">
                Sélectionnez une école pour commencer
              </h2>
              <p className="text-slate-500 mb-6">
                En tant qu'administrateur suprême, vous devez choisir une école à gérer avant
                d'accéder au tableau de bord.
              </p>
              <div className="space-y-4">
                <select
                  onChange={(e) => {
                    const selected = schools.find((s) => s.id === e.target.value);
                    if (selected) setSchool(selected);
                  }}
                  className="w-full max-w-md px-6 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 text-gray-700"
                >
                  <option value="">-- Sélectionnez une école --</option>
                  {schools.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nom} ({s.abreviation})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        ) : (
          <>
            <header className="mb-10 animate-fade-in">
              {/* Super Admin School Switcher */}
              {role === 'super_admin' && schools.length > 0 && (
                <div className="mb-6 p-4 bg-gradient-to-r from-indigo-950 via-blue-950 to-slate-900 rounded-2xl border border-indigo-800/40 shadow-xl flex flex-col sm:flex-row items-start sm:items-center gap-3">
                  <div className="flex items-center gap-2.5 flex-shrink-0">
                    <div className="w-8 h-8 bg-gold-400/20 rounded-lg flex items-center justify-center border border-gold-400/30">
                      <svg
                        className="w-4 h-4 text-gold-400"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
                        />
                      </svg>
                    </div>
                    <div>
                      <p className="text-[9px] font-black text-gold-400/70 uppercase tracking-[0.2em]">
                        Mode Super Admin
                      </p>
                      <p className="text-[10px] text-white/50 font-medium">
                        Vue globale de la plateforme
                      </p>
                    </div>
                  </div>
                  <div className="flex-1 flex items-center gap-3 sm:justify-end">
                    <label className="text-[10px] font-black text-white/40 uppercase tracking-widest whitespace-nowrap">
                      École active :
                    </label>
                    <select
                      value={school?.id || ''}
                      onChange={(e) => {
                        const selected = schools.find((s) => s.id === e.target.value);
                        if (selected) setSchool(selected);
                      }}
                      className="flex-1 max-w-xs bg-white/10 border border-white/20 text-white text-xs font-bold rounded-xl px-4 py-2.5 cursor-pointer backdrop-blur-sm focus:outline-none focus:border-gold-400/50 focus:ring-1 focus:ring-gold-400/30 hover:bg-white/15 transition-all"
                    >
                      {schools.map((s) => (
                        <option
                          key={s.id}
                          value={s.id}
                          className="text-slate-900 bg-white font-bold"
                        >
                          {s.nom} ({s.abreviation})
                        </option>
                      ))}
                    </select>
                    <div className="flex-shrink-0 px-2.5 py-1.5 bg-emerald-500/20 border border-emerald-500/30 rounded-lg">
                      <span className="text-[9px] font-black text-emerald-400 uppercase tracking-widest">
                        ● Live
                      </span>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex items-center gap-3 text-primary-500 font-black text-[10px] uppercase tracking-[0.3em] mb-2 opacity-60">
                <div className="w-8 h-[1px] bg-primary-500" />
                {school?.nom || 'Portail scolaire'} ERP
              </div>
              <h1 className="text-4xl font-display font-black text-slate-900 tracking-tight">
                {activeTab === 'overview'
                  ? 'Tableau de bord'
                  : activeTab.charAt(0).toUpperCase() + activeTab.slice(1)}
              </h1>
              <p className="text-slate-400 font-medium text-sm mt-1">
                Gestion complète de l&apos;établissement
              </p>
            </header>

            <AnimatePresence mode="wait">
              {activeTab === 'overview' && (
                <OverviewTab
                  data={{ classes, students, teachers, matieres, grades: [], schoolConfig }}
                  setActiveTab={setActiveTab}
                />
              )}

              {activeTab === 'ecoles' && role === 'super_admin' && <EcolesTab />}

              {activeTab === 'eleves' && (
                <EntityTable
                  items={students}
                  colName="students"
                  searchTerm={searchTerm}
                  setSearchTerm={setSearchTerm}
                  onAdd={() => openModal('eleves')}
                  onEdit={(item) => openModal('eleves', item)}
                  onDelete={(id) => handleDelete('eleves', id)}
                  onReset={handleResetCredentials}
                  onExtraAction={(item) =>
                    handleGenerateBulletin(item, schoolConfig, classes, matieres)
                  }
                  extraActionIcon={Download}
                  extraActionLabel="Bulletin"
                  generatingId={generatingPdf}
                  columns={[
                    { key: 'matricule', label: 'Matricule' },
                    {
                      key: 'fullname',
                      label: 'Élève',
                      render: (s) => (
                        <div>
                          <p className="font-bold">
                            {s.prenom} {s.nom}
                          </p>
                          <p className="text-[10px] text-slate-400">
                            {s.sexe === 'M' ? 'Garçon' : 'Fille'}
                          </p>
                        </div>
                      ),
                    },
                    { key: 'classe', label: 'Classe' },
                    { key: 'telephone_parent', label: 'Téléphone Parent' },
                  ]}
                />
              )}

              {activeTab === 'professeurs' && (
                <EntityTable
                  items={teachers}
                  colName="teachers"
                  searchTerm={searchTerm}
                  setSearchTerm={setSearchTerm}
                  onAdd={() => openModal('professeurs')}
                  onEdit={(item) => openModal('professeurs', item)}
                  onDelete={(id) => handleDelete('professeurs', id)}
                  onReset={handleResetCredentials}
                  columns={[
                    { key: 'full_name', label: 'Nom' },
                    { key: 'email', label: 'Email' },
                    {
                      key: 'matiere',
                      label: 'Spécialité',
                      render: (t) => (
                        <div className="flex flex-wrap gap-1">
                          {(Array.isArray(t.matiere) ? t.matiere : []).map((m) => (
                            <span
                              key={m}
                              className="px-2 py-0.5 bg-blue-50 text-blue-600 rounded text-[10px] font-bold"
                            >
                              {m}
                            </span>
                          ))}
                        </div>
                      ),
                    },
                  ]}
                />
              )}

              {activeTab === 'classes' && (
                <EntityTable
                  items={classes}
                  colName="classes"
                  searchTerm={searchTerm}
                  setSearchTerm={setSearchTerm}
                  onAdd={() => openModal('classes')}
                  onEdit={(item) => openModal('classes', item)}
                  onDelete={(id) => handleDelete('classes', id)}
                  columns={[
                    { key: 'nom', label: 'Nom' },
                    {
                      key: 'cycle',
                      label: 'Cycle',
                      render: (c) => (
                        <span
                          className={`px-2 py-1 rounded-full text-[10px] font-black uppercase ${c.cycle === 'secondaire' ? 'bg-indigo-50 text-indigo-600' : 'bg-emerald-50 text-emerald-600'}`}
                        >
                          {c.cycle}
                        </span>
                      ),
                    },
                    { key: 'effectif', label: 'Effectif Max' },
                  ]}
                />
              )}

              {activeTab === 'matieres' && (
                <EntityTable
                  items={matieres}
                  colName="matieres"
                  searchTerm={searchTerm}
                  setSearchTerm={setSearchTerm}
                  onAdd={() => openModal('matieres')}
                  onEdit={(item) => openModal('matieres', item)}
                  onDelete={(id) => handleDelete('matieres', id)}
                  columns={[
                    { key: 'nom', label: 'Matière' },
                    { key: 'classe', label: 'Classe' },
                    { key: 'coefficient', label: 'Coef.' },
                    { key: 'category', label: 'Type' },
                  ]}
                />
              )}

              {activeTab === 'presences' && (
                <EntityTable
                  items={absences}
                  colName="absences"
                  searchTerm={searchTerm}
                  setSearchTerm={setSearchTerm}
                  columns={[
                    { key: 'date', label: 'Date' },
                    {
                      key: 'student',
                      label: 'Élève',
                      render: (a) => `${a.students?.prenom} ${a.students?.nom}`,
                    },
                    { key: 'classe', label: 'Classe', render: (a) => a.students?.classes?.nom },
                    {
                      key: 'status',
                      label: 'Statut',
                      render: (a) => (
                        <span
                          className={
                            a.status === 'absent'
                              ? 'text-red-500 font-bold'
                              : 'text-emerald-500 font-bold'
                          }
                        >
                          {a.status.toUpperCase()}
                        </span>
                      ),
                    },
                  ]}
                />
              )}

              {activeTab === 'cahiers' && (
                <EntityTable
                  items={cahiers}
                  colName="cahiers"
                  searchTerm={searchTerm}
                  setSearchTerm={setSearchTerm}
                  columns={[
                    { key: 'date', label: 'Date' },
                    { key: 'matiere', label: 'Matière', render: (c) => c.matieres?.nom },
                    { key: 'classe', label: 'Classe', render: (c) => c.classes?.nom },
                    { key: 'chapitre', label: 'Leçon' },
                    {
                      key: 'resume',
                      label: 'Résumé du cours',
                      render: (c) => (
                        <span className="text-[10px] text-slate-400 font-normal line-clamp-2">
                          {c.resume}
                        </span>
                      ),
                    },
                  ]}
                />
              )}

              {activeTab === 'bulletins' && (
                <EntityTable
                  items={students}
                  colName="students"
                  searchTerm={searchTerm}
                  setSearchTerm={setSearchTerm}
                  onEdit={(item) => openModal('eleves', item)}
                  onExtraAction={(item) =>
                    handleGenerateBulletin(item, schoolConfig, classes, matieres)
                  }
                  extraActionIcon={Download}
                  extraActionLabel="Générer Bulletin"
                  generatingId={generatingPdf}
                  columns={[
                    { key: 'matricule', label: 'Matricule' },
                    {
                      key: 'fullname',
                      label: 'Élève',
                      render: (s) => (
                        <div>
                          <p className="font-bold">
                            {s.prenom} {s.nom}
                          </p>
                          <p className="text-[10px] text-slate-400">{s.classe || 'N/A'}</p>
                        </div>
                      ),
                    },
                    { key: 'classe', label: 'Classe' },
                  ]}
                />
              )}

              {activeTab === 'settings' && (
                <div className="glass-card-pro p-8 max-w-2xl animate-fade-in mx-auto">
                  <h2 className="text-2xl font-display font-black text-slate-900 mb-8 flex items-center gap-3">
                    <div className="p-3 bg-primary-50 rounded-2xl text-primary-600">
                      <Settings size={24} />
                    </div>
                    Configuration de l'Etablissement
                  </h2>
                  <div className="space-y-8">
                    {/* School Info */}
                    <div className="p-6 bg-white rounded-[2rem] border border-slate-100 shadow-sm">
                      <h3 className="text-sm font-black text-slate-700 mb-4 flex items-center gap-2">
                        <GraduationCap size={18} className="text-primary-500" />
                        Informations de l'école
                      </h3>
                      <div className="grid md:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">
                            Nom de l'école
                          </label>
                          <input
                            type="text"
                            className="input-slb w-full"
                            value={
                              formData.school_name !== undefined
                                ? formData.school_name
                                : school?.nom || ''
                            }
                            onChange={(e) =>
                              setFormData({ ...formData, school_name: e.target.value })
                            }
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">
                            Ville
                          </label>
                          <input
                            type="text"
                            className="input-slb w-full"
                            value={
                              formData.school_ville !== undefined
                                ? formData.school_ville
                                : school?.ville || ''
                            }
                            onChange={(e) =>
                              setFormData({ ...formData, school_ville: e.target.value })
                            }
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">
                            Pays
                          </label>
                          <input
                            type="text"
                            className="input-slb w-full"
                            value={
                              formData.school_pays !== undefined
                                ? formData.school_pays
                                : school?.pays || ''
                            }
                            onChange={(e) =>
                              setFormData({ ...formData, school_pays: e.target.value })
                            }
                          />
                        </div>
                      </div>
                      <div className="mt-4">
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => {
                            const updates = {};
                            if (
                              formData.school_name !== undefined &&
                              formData.school_name !== (school?.nom || '')
                            )
                              updates.nom = formData.school_name;
                            if (
                              formData.school_ville !== undefined &&
                              formData.school_ville !== (school?.ville || '')
                            )
                              updates.ville = formData.school_ville;
                            if (
                              formData.school_pays !== undefined &&
                              formData.school_pays !== (school?.pays || '')
                            )
                              updates.pays = formData.school_pays;
                            if (Object.keys(updates).length > 0) handleSaveSchoolInfo(updates);
                          }}
                          loading={saving}
                        >
                          Mettre à jour
                        </Button>
                      </div>
                    </div>
                    <div className="grid md:grid-cols-2 gap-6">
                      <div>
                        <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-3">
                          Trimestre Actuel
                        </label>
                        <select
                          className="input-slb w-full"
                          value={schoolConfig.current_trimestre}
                          onChange={(e) => handleConfigSave({ current_trimestre: e.target.value })}
                        >
                          <option value="1">1er Trimestre</option>
                          <option value="2">2ème Trimestre</option>
                          <option value="3">3ème Trimestre</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-3">
                          Année Scolaire
                        </label>
                        <input
                          type="text"
                          className="input-slb w-full font-mono"
                          value={
                            formData.current_year !== undefined
                              ? formData.current_year
                              : schoolConfig.current_year || ''
                          }
                          onChange={(e) =>
                            setFormData({ ...formData, current_year: e.target.value })
                          }
                          onBlur={() => {
                            if (
                              formData.current_year &&
                              formData.current_year !== schoolConfig.current_year
                            ) {
                              handleConfigSave({ current_year: formData.current_year });
                            }
                          }}
                          placeholder="ex: 2025-2026"
                        />
                      </div>
                    </div>

                    <div className="grid md:grid-cols-2 gap-6">
                      <div>
                        <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-3">
                          Compositions (Primaire)
                        </label>
                        <input
                          type="number"
                          className="input-slb w-full"
                          value={
                            formData.primaire_compo_count !== undefined
                              ? formData.primaire_compo_count
                              : schoolConfig.primaire_compo_count || '3'
                          }
                          onChange={(e) =>
                            setFormData({ ...formData, primaire_compo_count: e.target.value })
                          }
                          onBlur={() => {
                            if (
                              formData.primaire_compo_count &&
                              formData.primaire_compo_count !== schoolConfig.primaire_compo_count
                            ) {
                              handleConfigSave({
                                primaire_compo_count: formData.primaire_compo_count,
                              });
                            }
                          }}
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-3">
                          Compositions (Maternelle)
                        </label>
                        <input
                          type="number"
                          className="input-slb w-full"
                          value={
                            formData.maternelle_compo_count !== undefined
                              ? formData.maternelle_compo_count
                              : schoolConfig.maternelle_compo_count || '3'
                          }
                          onChange={(e) =>
                            setFormData({ ...formData, maternelle_compo_count: e.target.value })
                          }
                          onBlur={() => {
                            if (
                              formData.maternelle_compo_count &&
                              formData.maternelle_compo_count !==
                                schoolConfig.maternelle_compo_count
                            ) {
                              handleConfigSave({
                                maternelle_compo_count: formData.maternelle_compo_count,
                              });
                            }
                          }}
                        />
                      </div>
                    </div>

                    <div className="p-6 bg-slate-50 rounded-[2rem] border border-dashed border-slate-200">
                      <div className="flex gap-4">
                        <div className="w-10 h-10 bg-white rounded-xl shadow-sm flex items-center justify-center text-amber-500 shrink-0">
                          <AlertCircle size={20} />
                        </div>
                        <div>
                          <p className="text-xs text-slate-600 leading-relaxed font-bold">
                            Note Importante
                          </p>
                          <p className="text-[11px] text-slate-400 leading-relaxed mt-1">
                            La modification de ces paramètres impacte instantanément la génération
                            de tous les nouveaux bulletins ainsi que les statistiques affichées sur
                            le tableau de bord pour l'ensemble des utilisateurs.
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
                      <p className="text-[10px] text-slate-400 font-bold italic">
                        Dernière mise à jour : {new Date().toLocaleDateString()}
                      </p>
                      <Button
                        variant="primary"
                        onClick={() => handleConfigSave({ ...schoolConfig, ...formData })}
                        loading={saving}
                        size="sm"
                      >
                        Tout Enregistrer
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </AnimatePresence>
          </>
        )}
      </main>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editItem ? `Modifier` : `Ajouter`}
      >
        <div className="space-y-4">
          {modalType === 'classes' && (
            <>
              <input
                type="text"
                placeholder="Nom de la classe"
                className="input-slb w-full"
                value={formData.nom || ''}
                onChange={(e) => setFormData({ ...formData, nom: e.target.value })}
              />
              <div className="grid grid-cols-2 gap-4">
                <select
                  className="input-slb w-full"
                  value={formData.cycle || 'secondaire'}
                  onChange={(e) => setFormData({ ...formData, cycle: e.target.value })}
                >
                  <option value="maternelle">Maternelle</option>
                  <option value="primaire">Primaire</option>
                  <option value="secondaire">Secondaire</option>
                </select>
                <input
                  type="number"
                  placeholder="Effectif Max"
                  className="input-slb w-full"
                  value={formData.effectif || 35}
                  onChange={(e) => setFormData({ ...formData, effectif: parseInt(e.target.value) })}
                />
              </div>
            </>
          )}

          {modalType === 'matieres' && (
            <>
              <input
                type="text"
                placeholder="Nom de la matière"
                className="input-slb w-full"
                value={formData.nom || ''}
                onChange={(e) => setFormData({ ...formData, nom: e.target.value })}
              />
              <select
                className="input-slb w-full"
                value={formData.classe_id || ''}
                onChange={(e) => setFormData({ ...formData, classe_id: e.target.value })}
              >
                <option value="">Sélectionner une classe</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nom}
                  </option>
                ))}
              </select>
              <div className="space-y-2">
                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                  Coefficient de la matière
                </p>
                <input
                  type="number"
                  placeholder="Coefficient (ex: 2)"
                  className="input-slb w-full"
                  value={formData.coefficient || 1}
                  onChange={(e) =>
                    setFormData({ ...formData, coefficient: parseInt(e.target.value) })
                  }
                />
              </div>
              <select
                className="input-slb w-full"
                value={formData.category || 'ECRITE'}
                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
              >
                <option value="ECRITE">Écrit</option>
                <option value="ORALE">Oral</option>
                <option value="PRATIQUE">Pratique</option>
              </select>
            </>
          )}

          {(modalType === 'eleves' || modalType === 'students') && (
            <>
              <input
                type="text"
                placeholder="Prénom"
                className="input-slb w-full"
                value={formData.prenom || ''}
                onChange={(e) => setFormData({ ...formData, prenom: e.target.value })}
              />
              <input
                type="text"
                placeholder="Nom"
                className="input-slb w-full"
                value={formData.nom || ''}
                onChange={(e) => setFormData({ ...formData, nom: e.target.value })}
              />
              <select
                className="input-slb w-full"
                value={formData.classe_id || ''}
                onChange={(e) => setFormData({ ...formData, classe_id: e.target.value })}
              >
                <option value="">Sélectionner une classe</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nom}
                  </option>
                ))}
              </select>
              <select
                className="input-slb w-full"
                value={formData.sexe || 'M'}
                onChange={(e) => setFormData({ ...formData, sexe: e.target.value })}
              >
                <option value="M">Masculin</option>
                <option value="F">Féminin</option>
              </select>
              <div className="space-y-2">
                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                  Date de naissance
                </p>
                <input
                  type="date"
                  className="input-slb w-full"
                  value={formData.date_naissance || ''}
                  onChange={(e) => setFormData({ ...formData, date_naissance: e.target.value })}
                />
              </div>
              <input
                type="tel"
                placeholder="Téléphone du Parent (ex: +229 90 00 00 00)"
                className="input-slb w-full"
                value={formData.telephone_parent || ''}
                onChange={(e) => setFormData({ ...formData, telephone_parent: e.target.value })}
              />
            </>
          )}

          {modalType === 'professeurs' && (
            <>
              <input
                type="text"
                placeholder="Prénom"
                className="input-slb w-full"
                value={formData.prenom || ''}
                onChange={(e) => setFormData({ ...formData, prenom: e.target.value })}
              />
              <input
                type="text"
                placeholder="Nom"
                className="input-slb w-full"
                value={formData.nom || ''}
                onChange={(e) => setFormData({ ...formData, nom: e.target.value })}
              />
              <input
                type="email"
                placeholder="Email (pour connexion)"
                className="input-slb w-full"
                value={formData.email || ''}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              />

              {!editItem && (
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Mot de passe (auto si vide)"
                    className="input-slb w-full flex-1"
                    value={formData.password || ''}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() =>
                      setFormData({
                        ...formData,
                        password: Array.from(crypto.getRandomValues(new Uint8Array(12)), (value) =>
                          value.toString(16).padStart(2, '0'),
                        ).join(''),
                      })
                    }
                    size="sm"
                  >
                    <RefreshCw size={14} />
                  </Button>
                </div>
              )}

              <div className="space-y-2">
                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                  Matières Enseignées
                </p>
                <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto p-2 bg-slate-50 rounded-xl border border-slate-100">
                  {[...new Set(matieres.map((m) => m.nom))].sort().map((mName) => (
                    <label
                      key={mName}
                      className="flex items-center gap-2 p-2 hover:bg-white rounded-lg transition-colors cursor-pointer group"
                    >
                      <input
                        type="checkbox"
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                        checked={(formData.matiere || []).includes(mName)}
                        onChange={(e) => {
                          const current = formData.matiere || [];
                          if (e.target.checked) {
                            setFormData({ ...formData, matiere: [...current, mName] });
                          } else {
                            setFormData({
                              ...formData,
                              matiere: current.filter((m) => m !== mName),
                            });
                          }
                        }}
                      />
                      <span className="text-xs font-bold text-slate-600 group-hover:text-blue-600">
                        {mName}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                  Classes Assignées
                </p>
                <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto p-2 bg-slate-50 rounded-xl border border-slate-100">
                  {classes.map((c) => (
                    <label
                      key={c.id}
                      className="flex items-center gap-2 p-2 hover:bg-white rounded-lg transition-colors cursor-pointer group"
                    >
                      <input
                        type="checkbox"
                        className="rounded border-slate-300 text-primary-600 focus:ring-primary-500"
                        checked={(formData.classe_assignee || []).includes(c.nom)}
                        onChange={(e) => {
                          const current = formData.classe_assignee || [];
                          if (e.target.checked) {
                            setFormData({ ...formData, classe_assignee: [...current, c.nom] });
                          } else {
                            setFormData({
                              ...formData,
                              classe_assignee: current.filter((id) => id !== c.nom),
                            });
                          }
                        }}
                      />
                      <span className="text-xs font-bold text-slate-600 group-hover:text-primary-600">
                        {c.nom}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            </>
          )}

          <Button variant="primary" onClick={handleSave} loading={saving} className="w-full">
            Enregistrer
          </Button>
        </div>
      </Modal>

      {notification && (
        <div
          className={`fixed bottom-4 right-4 p-4 rounded-xl shadow-lg text-white flex items-center gap-2 z-50 animate-fade-in-up ${notification.type === 'error' ? 'bg-red-500' : 'bg-emerald-500'}`}
        >
          {notification.type === 'error' ? <AlertCircle size={20} /> : <CheckCircle size={20} />}
          <span className="font-bold">{notification.message}</span>
        </div>
      )}
    </div>
  );
};

export default AdminDashboard;
