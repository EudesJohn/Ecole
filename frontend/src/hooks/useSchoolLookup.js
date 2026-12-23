import { useCallback } from 'react';
import { useScopedAsync } from './useScopedAsync';

export function useSchoolLookup(abbreviation) {
  const code = /^[A-Z]{2,5}$/.test(abbreviation || '') ? abbreviation : null;
  const load = useCallback(
    async (signal) => {
      // Wait for a pause in typing without consuming the public lookup quota on each key.
      await new Promise((resolve) => {
        const finish = () => {
          clearTimeout(timer);
          signal.removeEventListener('abort', finish);
          resolve();
        };
        const timer = setTimeout(finish, 300);
        signal.addEventListener('abort', finish, { once: true });
      });
      if (signal.aborted) return null;

      const response = await fetch(`/api/schools/info/${code}`, { signal });
      if (response.status === 404) return null;
      if (!response.ok) throw new Error('Recherche indisponible.');
      const school = await response.json();
      if (typeof school?.nom !== 'string' || !school.nom.trim() || school.abreviation !== code) {
        throw new Error('Réponse de recherche invalide.');
      }
      return school;
    },
    [code],
  );

  // Scope changes abort the request and immediately hide results from the previous code.
  return useScopedAsync(code, load);
}
