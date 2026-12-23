import { getAccessToken } from '../utils/auth';

export async function apiRequest(path, { method = 'GET', body, schoolId, signal } = {}) {
  const token = await getAccessToken();
  if (!token) throw new Error('Votre session a expiré. Reconnectez-vous.');
  const response = await fetch(`/api/${path}`, {
    method,
    signal,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(schoolId ? { 'x-school-id': schoolId } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new Error(result?.error || `La requête a échoué (${response.status}).`);
  return result;
}
