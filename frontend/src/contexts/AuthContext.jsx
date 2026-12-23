import { createContext, useEffect, useState } from 'react';
import { supabase } from '../supabase';
import { STUDENT_COLUMNS } from '../utils/schoolData';

export const AuthContext = createContext(null);

const empty = { user: null, role: null, userProfile: null, schoolInfo: null, studentData: null };

export function AuthProvider({ children }) {
  const [identity, setIdentity] = useState(empty);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    let revision = 0;
    async function resolveSession(session) {
      const request = ++revision;
      if (!session) {
        if (active) {
          setIdentity(empty);
          setLoading(false);
        }
        return;
      }
      try {
        const { data: profile, error: profileError } = await supabase
          .from('profiles')
          .select(
            'id,role,school_id,prenom,nom,email,matiere,classe_assignee,schools(id,nom,abreviation,ville,pays,logo_url,status,restricted_until)',
          )
          .eq('id', session.user.id)
          .single();
        if (profileError) throw profileError;
        const school = profile.schools;
        const allowed =
          school?.status === 'active' ||
          (school?.status === 'restricted' &&
            school.restricted_until &&
            new Date(school.restricted_until) <= new Date());
        if (profile.role !== 'super_admin' && !allowed)
          throw new Error('Accès à cet établissement indisponible.');
        let studentData = null;
        if (profile.role === 'parent') {
          const { data, error: studentError } = await supabase
            .from('students')
            .select(`${STUDENT_COLUMNS},classes(nom,niveau,cycle)`)
            .eq('parent_id', session.user.id)
            .order('created_at')
            .limit(1);
          if (studentError) throw studentError;
          if (data?.[0])
            studentData = {
              ...data[0],
              classeNom: data[0].classes?.nom,
              cycle: data[0].classes?.cycle,
            };
        }
        if (active && request === revision) {
          setIdentity({
            user: session.user,
            role: profile.role,
            userProfile: profile,
            schoolInfo: school || null,
            studentData,
          });
          setError(null);
        }
      } catch (_cause) {
        if (active && request === revision) {
          setIdentity(empty);
          setError(
            'Impossible de charger votre profil ou établissement. Reconnectez-vous ou contactez votre administrateur.',
          );
        }
      } finally {
        if (active && request === revision) setLoading(false);
      }
    }
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      // Leave the auth callback before issuing another Supabase request.
      queueMicrotask(() => {
        if (active) void resolveSession(session);
      });
    });
    supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (sessionError) {
        if (active) {
          setError('Session indisponible.');
          setLoading(false);
        }
      } else if (active) void resolveSession(data.session);
    });
    return () => {
      active = false;
      revision++;
      subscription.unsubscribe();
    };
  }, []);

  async function login(email, password) {
    setError(null);
    setLoading(true);
    const { data, error: authError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (authError) {
      setLoading(false);
      throw new Error('Identifiants incorrects.');
    }
    return data.user;
  }

  async function loginParent(matricule, pin) {
    const clean = matricule.replace(/\s+/g, '').toLowerCase();
    const match = clean.match(/^\d{4}([a-z]{2,5})\d{2}$/);
    if (!match) throw new Error('Format attendu : 0001 ECOLE 26.');
    return login(`${clean}@${match[1]}.bj`, pin);
  }

  async function logout() {
    setIdentity(empty);
    setError(null);
    const { error: authError } = await supabase.auth.signOut();
    if (authError) setError('La déconnexion distante a échoué. Réessayez.');
  }

  return (
    <AuthContext.Provider
      value={{
        ...identity,
        loading,
        error,
        login,
        loginParent,
        logout,
        setStudentData: (studentData) => setIdentity((previous) => ({ ...previous, studentData })),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
