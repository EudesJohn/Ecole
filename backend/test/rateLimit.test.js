const assert = require('node:assert/strict');
const test = require('node:test');
const rateLimit = require('../src/middleware/rateLimit');

// Never inherit live quota credentials from a developer shell.
process.env.NODE_ENV = 'test';
delete process.env.UPSTASH_REDIS_REST_URL;
delete process.env.UPSTASH_REDIS_REST_TOKEN;

function response() {
  return {
    statusCode: 200,
    setHeader() {},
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
