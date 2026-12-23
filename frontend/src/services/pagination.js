/** Read bounded pages; never silently accept Supabase's default response truncation. */
export async function fetchAll(createQuery, { signal, pageSize = 500 } = {}) {
  const rows = [];
  for (let start = 0; ; start += pageSize) {
    signal?.throwIfAborted();
    let query = createQuery().range(start, start + pageSize - 1);
    if (signal) query = query.abortSignal(signal);
    const { data, error } = await query;
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < pageSize) return rows;
    if (rows.length >= 100000)
      throw new Error('Volume trop important. Réduisez la période sélectionnée.');
  }
}
