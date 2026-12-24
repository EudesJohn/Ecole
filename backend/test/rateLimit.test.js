const assert = require('node:assert/strict');
const test = require('node:test');
const rateLimit = require('../src/middleware/rateLimit');

// Never inherit live quota credentials from a developer shell.
process.env.NODE_ENV = 'test';
delete process.env.UPSTASH_REDIS_REST_URL;
delete process.env.UPSTASH_REDIS_REST_TOKEN;
delete process.env.SUPABASE_URL;
delete process.env.SUPABASE_SERVICE_ROLE_KEY;

function response() {
  return {
    statusCode: 200,
    headers: {},
    setHeader(name, value) {
      this.headers[name] = value;
    },
    status(value) {
      this.statusCode = value;
      return this;
    },
    json(value) {
      this.body = value;
      return this;
    },
  };
}

test('independent quotas do not consume each other on the same router', async () => {
  const request = { ip: 'quota-test', baseUrl: '/api/schools' };
  const lookup = rateLimit({ max: 2, prefix: 'lookup-test' });
  const register = rateLimit({ max: 1, prefix: 'registration-test' });
  let allowed = 0;
  await lookup(request, response(), () => allowed++);
  await lookup(request, response(), () => allowed++);
  await register(request, response(), () => allowed++);
  assert.equal(allowed, 3);
  const blocked = response();
  await register(request, blocked, () => allowed++);
  assert.equal(blocked.statusCode, 429);
});

test('rate limiter refuses an unnamed quota instead of sharing accidental state', () => {
  assert.throws(() => rateLimit({ max: 1 }), /prefix/);
});

test('production quotas fail closed without distributed storage', async () => {
  process.env.NODE_ENV = 'production';
  try {
    const blocked = response();
    await rateLimit({ prefix: 'production-test' })({ ip: 'test' }, blocked, () =>
      assert.fail('Must not allow requests'),
    );
    assert.equal(blocked.statusCode, 503);
  } finally {
    process.env.NODE_ENV = 'test';
  }
});

test('distributed quota rejects failed and malformed service responses without network access', async () => {
  const originalFetch = global.fetch;
  process.env.UPSTASH_REDIS_REST_URL = 'https://quota.example.invalid';
  process.env.UPSTASH_REDIS_REST_TOKEN = 'test-only';
  try {
    for (const result of [null, 0, -1, 'invalid', 1.5]) {
      global.fetch = async (url, options) => {
        assert.equal(url, 'https://quota.example.invalid');
        assert.equal(options.method, 'POST');
        return { ok: true, json: async () => ({ result }) };
      };
      const blocked = response();
      await rateLimit({ prefix: 'distributed-invalid' })({ ip: 'test' }, blocked, () =>
        assert.fail('Must fail closed'),
      );
      assert.equal(blocked.statusCode, 503);
    }
    global.fetch = async () => {
      throw new Error('private service error');
    };
    const blocked = response();
    await rateLimit({ prefix: 'distributed-unavailable' })({ ip: 'test' }, blocked, () =>
      assert.fail('Must fail closed'),
    );
    assert.equal(blocked.statusCode, 503);
    assert.equal(JSON.stringify(blocked.body).includes('private'), false);
  } finally {
    global.fetch = originalFetch;
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
  }
});

test('shared Supabase quota takes over when the primary store is unreachable', async () => {
  const originalFetch = global.fetch;
  const originalLog = console.error;
  process.env.NODE_ENV = 'production';
  process.env.UPSTASH_REDIS_REST_URL = 'https://quota.example.invalid';
  process.env.UPSTASH_REDIS_REST_TOKEN = 'test-only';
  process.env.SUPABASE_URL = 'https://project.example.invalid/';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-test-only';
  let fallbackCalls = 0;
  let primaryCalls = 0;
  console.error = () => {};
  try {
    global.fetch = async (url, options) => {
      if (url === 'https://quota.example.invalid') {
        primaryCalls++;
        throw new Error('primary unavailable');
      }
      assert.equal(url, 'https://project.example.invalid/rest/v1/rpc/consume_rate_limit');
      assert.equal(options.method, 'POST');
      assert.equal(options.headers.Authorization, 'Bearer service-test-only');
      assert.deepEqual(JSON.parse(options.body), {
        p_prefix: 'fallback-test',
        p_key: 'test-ip',
        p_window_ms: 60000,
      });
      fallbackCalls++;
      return { ok: true, json: async () => fallbackCalls };
    };
    const limiter = rateLimit({ prefix: 'fallback-test', max: 2 });
    const allowed = [];
    for (let index = 0; index < 3; index++) {
      const res = response();
      await limiter({ ip: 'test-ip' }, res, () => allowed.push(index));
      if (index === 2) {
        assert.equal(res.statusCode, 429);
        assert.equal(res.headers['Retry-After'], 60);
      }
    }
    assert.deepEqual(allowed, [0, 1]);
    // The failed primary is skipped during the cooldown instead of slowing every request.
    assert.equal(primaryCalls, 1);
    assert.equal(fallbackCalls, 3);

    const failed = response();
    global.fetch = async () => ({
      ok: true,
      json: async () => ['not', 'a', 'number'],
    });
    await rateLimit({ prefix: 'fallback-test' })({ ip: 'test-ip' }, failed, () =>
      assert.fail('Must fail closed when the shared store is invalid'),
    );
    assert.equal(failed.statusCode, 503);
  } finally {
    console.error = originalLog;
    global.fetch = originalFetch;
    process.env.NODE_ENV = 'test';
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  }
});
