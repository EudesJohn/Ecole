import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { apiRequest } from '../services/api';

const SchoolContext = createContext();

export const useSchool = () => {
  const context = useContext(SchoolContext);
  if (!context) {
    throw new Error('useSchool must be used within a SchoolProvider');
  }
  return context;
};

export const SchoolProvider = ({ children }) => {
  const { schoolInfo, role, user } = useAuth();
  const userId = user?.id;
  const [schools, setSchools] = useState([]);
  const [activeSchool, setActiveSchool] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const revision = useRef(0);
  const invalidateRequests = useCallback(() => {
    revision.current++;
  }, []);

  const refreshSchools = useCallback(async () => {
    if (!userId || role !== 'super_admin') return;
    const request = ++revision.current;
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest('super-admin/');
      if (request === revision.current) {
        setSchools(data);
        setActiveSchool((previous) =>
          previous ? data.find((school) => school.id === previous.id) || null : null,
        );
      }
      return data;
    } catch (err) {
      if (request === revision.current)
        setError(err.message || 'Impossible de charger les écoles.');
      throw err;
    } finally {
      if (request === revision.current) setLoading(false);
    }
  }, [role, userId]);

  const updateSchool = async (updates) => {
    if (!userId) throw new Error('Non connecté');
    if (role === 'super_admin' && !activeSchool?.id) {
      throw new Error('Sélectionnez une école à modifier.');
    }
    const request = revision.current;
    const schoolId = activeSchool?.id;
    const data = await apiRequest('schools/my-school', {
      method: 'PATCH',
      body: updates,
      schoolId: role === 'super_admin' ? schoolId : undefined,
    });
    if (request === revision.current) {
      setActiveSchool((previous) =>
        previous?.id === schoolId ? { ...previous, ...data.school } : previous,
      );
      if (role === 'super_admin') await refreshSchools();
    }
    return data.school;
  };

  useEffect(() => {
    invalidateRequests();
    setSchools([]);
    setActiveSchool(null);
    setError('');
    if (role === 'super_admin') {
      void refreshSchools().catch(() => {});
    } else {
      setActiveSchool(userId ? schoolInfo : null);
      setLoading(false);
    }
    return invalidateRequests;
  }, [schoolInfo, role, userId, refreshSchools, invalidateRequests]);

  return (
    <SchoolContext.Provider
      value={{
        school: userId ? activeSchool : null,
        setSchool: setActiveSchool,
        schools: userId && role === 'super_admin' ? schools : [],
        loading,
        error,
        updateSchool,
        refreshSchools,
      }}
    >
      {children}
    </SchoolContext.Provider>
  );
};
