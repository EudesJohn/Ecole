const counters = new Map();
const script =
  "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('PEXPIRE',KEYS[1],ARGV[1]) end; return n";
const PRIMARY_COOLDOWN_MS = 60000;

setInterval(() => {
  for (const [key, entry] of counters) if (Date.now() >= entry.resetAt) counters.delete(key);
}, 60000).unref();

async function consumeUpstash(prefix, key, windowMs) {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) throw new Error('Missing quota store');
  const response = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(['EVAL', script, '1', `ecole:${prefix}:${key}`, String(windowMs)]),
    signal: AbortSignal.timeout(2000),
  });
  const payload = await response.json();
  const count = Number(payload?.result);
  if (!response.ok || !Number.isSafeInteger(count) || count < 1)
    throw new Error('Invalid quota response');
  return count;
}

async function consumeSupabase(prefix, key, windowMs) {
  const url = process.env.SUPABASE_URL?.trim();
  const token = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !token) throw new Error('Missing quota store');
  const response = await fetch(`${url.replace(/\/+$/, '')}/rest/v1/rpc/consume_rate_limit`, {
    method: 'POST',
    headers: {
      apikey: token,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ p_prefix: prefix, p_key: key, p_window_ms: windowMs }),
    signal: AbortSignal.timeout(3000),
  });
  const payload = await response.json();
  const count = Number(payload);
  if (!response.ok || !Number.isSafeInteger(count) || count < 1)
    throw new Error('Invalid quota response');
  return count;
}

module.exports = function rateLimit({
  prefix,
  windowMs = 60000,
  max = 20,
  message = 'Trop de requêtes. Réessayez plus tard.',
} = {}) {
  if (!prefix) throw new Error('A unique rate-limit prefix is required.');
  let primaryUnavailableUntil = 0;
  return async (req, res, next) => {
    const ip = req.ip || 'unknown';
    const hasPrimary = Boolean(
      process.env.UPSTASH_REDIS_REST_URL?.trim() && process.env.UPSTASH_REDIS_REST_TOKEN?.trim(),
    );
    const hasFallback = Boolean(
      process.env.SUPABASE_URL?.trim() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim(),
    );
    let count;
    let attempted = false;
    if (hasPrimary && Date.now() >= primaryUnavailableUntil) {
      attempted = true;
      try {
        count = await consumeUpstash(prefix, ip, windowMs);
      } catch (error) {
        primaryUnavailableUntil = Date.now() + PRIMARY_COOLDOWN_MS;
        console.error(
          'quota primary store unavailable',
          error?.name || 'Error',
          error?.cause?.code || '',
        );
      }
    }
    if (count === undefined) {
      if (hasFallback) {
        try {
          count = await consumeSupabase(prefix, ip, windowMs);
        } catch (error) {
          console.error(
            'quota fallback store unavailable',
            error?.name || 'Error',
            error?.cause?.code || '',
          );
          return res.status(503).json({ error: 'Protection anti-abus indisponible.' });
        }
      } else if (attempted) {
        return res.status(503).json({ error: 'Protection anti-abus indisponible.' });
      } else if (process.env.NODE_ENV === 'production') {
        return res.status(503).json({ error: 'Protection anti-abus non configurée.' });
      }
    }
    if (count === undefined) {
      const key = `ecole:${prefix}:${ip}`;
      let entry = counters.get(key);
      if (!entry || Date.now() >= entry.resetAt) {
        if (counters.size >= 10000)
          return res.status(503).json({ error: 'Service temporairement occupé.' });
        entry = { count: 0, resetAt: Date.now() + windowMs };
        counters.set(key, entry);
      }
      count = ++entry.count;
    }
    res.setHeader('X-RateLimit-Limit', max);
    res.setHeader('X-RateLimit-Remaining', Math.max(0, max - count));
    if (count > max) {
      res.setHeader('Retry-After', Math.ceil(windowMs / 1000));
      return res.status(429).json({ error: message });
    }
    next();
  };
};
