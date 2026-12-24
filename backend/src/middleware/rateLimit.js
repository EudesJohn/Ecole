const counters = new Map();
const script =
  "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('PEXPIRE',KEYS[1],ARGV[1]) end; return n";

setInterval(() => {
  for (const [key, entry] of counters) if (Date.now() >= entry.resetAt) counters.delete(key);
}, 60000).unref();

module.exports = function rateLimit({
  prefix,
  windowMs = 60000,
  max = 20,
  message = 'Trop de requêtes. Réessayez plus tard.',
} = {}) {
  if (!prefix) throw new Error('A unique rate-limit prefix is required.');
  return async (req, res, next) => {
    const key = `ecole:${prefix}:${req.ip || 'unknown'}`;
    const url = process.env.UPSTASH_REDIS_REST_URL;
    const token = process.env.UPSTASH_REDIS_REST_TOKEN;
    let count;
    if (url && token) {
      try {
        const response = await fetch(url, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(['EVAL', script, '1', key, String(windowMs)]),
          signal: AbortSignal.timeout(3000),
        });
        const payload = await response.json();
        count = Number(payload.result);
        if (!response.ok || !Number.isSafeInteger(count) || count < 1) {
          console.error(
            'quota primary store rejected response',
            response.status,
            payload?.error ? String(payload.error).slice(0, 120) : '',
          );
          throw new Error('Invalid quota response');
        }
      } catch (error) {
        console.error(
          'quota primary store unavailable',
          error?.name || 'Error',
          error?.cause?.code || '',
          error?.message ? String(error.message).slice(0, 100) : '',
        );
        return res.status(503).json({ error: 'Protection anti-abus indisponible.' });
      }
    } else if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({ error: 'Protection anti-abus non configurée.' });
    } else {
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
