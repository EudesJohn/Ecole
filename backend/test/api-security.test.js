const assert = require('node:assert/strict');
const test = require('node:test');
const { once } = require('node:events');

// Replace the external boundary BEFORE loading any application module. No .env
// loading, SDK initialization or real Supabase request is possible in this file.
process.env.NODE_ENV = 'test';
delete process.env.UPSTASH_REDIS_REST_URL;
delete process.env.UPSTASH_REDIS_REST_TOKEN;
const external = [];
const boundaryFailures = [];
const USER = '11111111-1111-4111-8111-111111111111';
const SCHOOL = '22222222-2222-4222-8222-222222222222';
const OTHER = '33333333-3333-4333-8333-333333333333';

function expectCall(method, args, result, reject = false) {
  external.push({ method, args, result, reject });
}
async function call(method, ...args) {
  const expected = external.shift();
  try {
    assert.ok(expected, `Unexpected external call: ${method}`);
    assert.equal(method, expected.method);
    assert.deepEqual(args, expected.args);
  } catch (error) {
    // Routes intentionally catch service errors; preserve mock failures so a
    // generic 500 cannot accidentally make a failed expectation pass.
    boundaryFailures.push(error.message);
    throw error;
  }
  if (expected.reject) throw expected.result;
  return expected.result;
}
function query(client, table) {
  const steps = [];
  const chain = new Proxy(
    {},
    {
      get(_target, method) {
        if (method === 'then')
          return (resolve, reject) => call(`${client}.from`, table, steps).then(resolve, reject);
        return (...args) => {
          steps.push([method, ...args]);
          return chain;
        };
      },
    },
  );
  return chain;
}
const boundary = {
  supabase: {
    from: (table) => query('service', table),
    rpc: (...args) => call('rpc', ...args),
    auth: {
      getUser: (...args) => call('getUser', ...args),
      admin: {
        createUser: (...args) => call('createUser', ...args),
        deleteUser: (...args) => call('deleteUser', ...args),
        updateUserById: (...args) => call('updateUserById', ...args),
      },
    },
  },
  createUserClient(token) {
    assert.equal(token, 'test-token');
    return { from: (table) => query('user', table) };
  },
  createAuthClient() {
    return {
      auth: {
        signInWithPassword: (...args) => call('signInWithPassword', ...args),
        resetPasswordForEmail: (...args) => call('resetPasswordForEmail', ...args),
      },
    };
  },
};
const boundaryPath = require.resolve('../src/supabase');
require.cache[boundaryPath] = {
  id: boundaryPath,
  filename: boundaryPath,
  loaded: true,
  exports: boundary,
};
const app = require('../src/app');

function identity(role = 'admin', schoolId = SCHOOL, school = { status: 'active' }) {
  expectCall('getUser', ['test-token'], {
    data: { user: { id: USER, email: 'test@example.invalid' } },
    error: null,
  });
  expectCall(
    'service.from',
    [
      'profiles',
      [
        ['select', 'id, role, school_id, matiere, classe_assignee'],
        ['eq', 'id', USER],
        ['maybeSingle'],
      ],
    ],
    { data: { id: USER, role, school_id: schoolId }, error: null },
  );
  if (role !== 'super_admin' && ['admin', 'teacher', 'parent'].includes(role) && schoolId) {
    expectCall(
      'service.from',
      [
        'schools',
        [['select', 'status, restricted_until'], ['eq', 'id', schoolId], ['maybeSingle']],
      ],
      { data: school, error: null },
    );
  }
}

test('API security regressions with a strict, offline Supabase boundary', async (t) => {
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const fetchLocal = global.fetch;
  // Catch accidental additions of remote HTTP in application code as well.
  global.fetch = (url, options) => {
    assert.equal(new URL(url).origin, base, 'Remote network access forbidden');
    return fetchLocal(url, options);
  };
  t.after(async () => {
    global.fetch = fetchLocal;
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  });
  async function request(path, { method = 'GET', body, headers = {}, authenticated = true } = {}) {
    const response = await fetch(`${base}/api${path}`, {
      method,
      headers: {
        ...(authenticated ? { authorization: 'Bearer test-token' } : {}),
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await response.json();
    assert.deepEqual(boundaryFailures, [], 'No unexpected service calls or arguments');
    assert.equal(external.length, 0, 'Every expected external operation must be consumed');
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return { status: response.status, data };
  }

  await t.test('missing bearer authentication never reaches the service', async () => {
    assert.equal(
      (await request('/admin/matricule', { method: 'POST', authenticated: false })).status,
      401,
    );
  });

  await t.test(
    'login rejects missing and nonstring tokens before contacting Supabase',
    async () => {
      for (const body of [
        {},
        { access_token: {} },
        { access_token: '' },
        { access_token: 'a b' },
        { access_token: 'a', role: 'admin' },
      ]) {
        assert.equal(
          (await request('/auth/login', { method: 'POST', body, authenticated: false })).status,
          400,
        );
      }
    },
  );

  await t.test('invalid user data returns 401 rather than leaking or throwing', async () => {
    expectCall('getUser', ['bad'], { data: null, error: { message: 'private' } });
    const result = await request('/auth/login', { method: 'POST', body: { access_token: 'bad' } });
    assert.equal(result.status, 401);
    assert.equal(JSON.stringify(result).includes('private'), false);
  });

  await t.test('unknown profile roles fail closed', async () => {
    identity('unexpected');
    assert.equal((await request('/super-admin')).status, 403);
  });

  await t.test('suspended schools block administrative operations', async () => {
    identity('admin', SCHOOL, { status: 'suspended' });
    assert.equal((await request('/admin/matricule', { method: 'POST' })).status, 403);
  });

  await t.test('ordinary administrators cannot list all schools', async () => {
    identity();
    assert.equal((await request('/super-admin')).status, 403);
  });

  await t.test('a teacher cannot create accounts', async () => {
    identity('teacher');
    assert.equal((await request('/admin/teachers', { method: 'POST', body: {} })).status, 403);
  });

  await t.test('admin tenant selection header cannot redirect a credential reset', async () => {
    identity();
    expectCall(
      'service.from',
      [
        'profiles',
        [
          ['select', 'id'],
          ['eq', 'id', OTHER],
          ['eq', 'school_id', SCHOOL],
          ['eq', 'role', 'teacher'],
          ['maybeSingle'],
        ],
      ],
      { data: null, error: null },
    );
    assert.equal(
      (
        await request('/admin/teachers/reset-password', {
          method: 'POST',
          body: { id: OTHER },
          headers: { 'x-school-id': OTHER },
        })
      ).status,
      404,
    );
  });

  await t.test('student parent reset verifies the linked account role and tenant', async () => {
    identity();
    expectCall(
      'service.from',
      [
        'students',
        [
          ['select', 'parent_id'],
          ['eq', 'id', OTHER],
          ['eq', 'school_id', SCHOOL],
          ['maybeSingle'],
        ],
      ],
      { data: { parent_id: USER }, error: null },
    );
    expectCall(
      'service.from',
      [
        'profiles',
        [
          ['select', 'id'],
          ['eq', 'id', USER],
          ['eq', 'school_id', SCHOOL],
          ['eq', 'role', 'parent'],
          ['maybeSingle'],
        ],
      ],
      { data: null, error: null },
    );
    assert.equal(
      (await request('/admin/students/reset-pin', { method: 'POST', body: { id: OTHER } })).status,
      409,
    );
  });

  await t.test('own password reset requires reauthentication of the exact same user', async () => {
    identity();
    expectCall(
      'signInWithPassword',
      [{ email: 'test@example.invalid', password: 'current-secret' }],
      { data: { user: { id: OTHER } }, error: null },
    );
    assert.equal(
      (
        await request('/admin/reset-own-password', {
          method: 'POST',
          body: { currentPassword: 'current-secret', newPassword: 'new-password-long' },
        })
      ).status,
      401,
    );
    identity();
    expectCall(
      'signInWithPassword',
      [{ email: 'test@example.invalid', password: 'current-secret' }],
      { data: { user: { id: USER } }, error: null },
    );
    expectCall('updateUserById', [USER, { password: 'new-password-long' }], { error: null });
    assert.equal(
      (
        await request('/admin/reset-own-password', {
          method: 'POST',
          body: { currentPassword: 'current-secret', newPassword: 'new-password-long' },
        })
      ).status,
      200,
    );
  });

  await t.test('teacher writes use the user JWT client, never the service client', async () => {
    identity('teacher');
    const body = {
      student_id: OTHER,
      matiere_id: USER,
      trimestre: 1,
      school_year: '2026-2027',
      evaluation_type: 'composition',
      period_label: 'Janvier',
      composition: '0',
    };
    const normalized = {
      ...body,
      composition: 0,
      interro1: null,
      interro2: null,
      interro3: null,
      dw: null,
      d1: null,
      d2: null,
      note_cm: null,
      note_cp: null,
      school_id: SCHOOL,
    };
    expectCall(
      'user.from',
      [
        'grades',
        [
          [
            'upsert',
            normalized,
            {
              onConflict:
                'student_id,matiere_id,trimestre,school_year,evaluation_type,period_label',
            },
          ],
          ['select'],
        ],
      ],
      { data: [], error: null },
    );
    assert.equal((await request('/teacher/grades', { method: 'POST', body })).status, 200);
  });

  await t.test('teacher rejects invalid class UUID before querying student records', async () => {
    identity('teacher');
    assert.equal((await request('/teacher/class/not-a-uuid')).status, 400);
  });

  await t.test(
    'teacher reads a class through the user client and explicit tenant filters',
    async () => {
      identity('teacher');
      const students = [{ id: USER, nom: 'Élève fictif', classe_id: OTHER, school_id: SCHOOL }];
      expectCall(
        'user.from',
        [
          'students',
          [
            [
              'select',
              'id, school_id, matricule, nom, prenom, classe_id, sexe, date_naissance, verify_token, classes(nom)',
            ],
            ['eq', 'classe_id', OTHER],
            ['eq', 'school_id', SCHOOL],
            ['order', 'nom'],
          ],
        ],
        { data: students, error: null },
      );
      assert.deepEqual(await request(`/teacher/class/${OTHER}`), { status: 200, data: students });
    },
  );

  await t.test('teacher records attendance with server-owned tenant and user JWT', async () => {
    identity('teacher');
    const input = {
      student_id: USER,
      classe_id: OTHER,
      matiere_id: OTHER,
      date: '2026-12-23',
      status: 'absent',
      school_year: '2026-2027',
      commentaire: 'Justifiée',
    };
    const saved = [{ ...input, school_id: SCHOOL }];
    expectCall(
      'user.from',
      [
        'absences',
        [
          ['upsert', saved[0], { onConflict: 'student_id,date,matiere_id,school_year' }],
          ['select'],
        ],
      ],
      { data: saved, error: null },
    );
    assert.deepEqual(await request('/teacher/absences', { method: 'POST', body: input }), {
      status: 200,
      data: { success: true, data: saved },
    });
  });

  await t.test('attendance rejects forged tenants and invalid values before writing', async () => {
    const input = {
      student_id: USER,
      classe_id: OTHER,
      matiere_id: OTHER,
      date: '2026-12-23',
      status: 'present',
      school_year: '2026-2027',
    };
    for (const change of [{ school_id: OTHER }, { status: 'unknown' }, { date: '2026-02-30' }]) {
      identity('teacher');
      assert.equal(
        (await request('/teacher/absences', { method: 'POST', body: { ...input, ...change } }))
          .status,
        400,
      );
    }
  });

  await t.test('parent cannot use teacher class or attendance endpoints', async () => {
    identity('parent');
    assert.equal((await request(`/teacher/class/${OTHER}`)).status, 403);
    identity('parent');
    assert.equal((await request('/teacher/absences', { method: 'POST', body: {} })).status, 403);
  });

  await t.test('attendance database failures never expose internal details', async () => {
    identity('teacher');
    const input = {
      student_id: USER,
      classe_id: OTHER,
      matiere_id: OTHER,
      date: '2026-12-23',
      status: 'retard',
      school_year: '2026-2027',
    };
    expectCall(
      'user.from',
      [
        'absences',
        [
          [
            'upsert',
            { ...input, school_id: SCHOOL },
            { onConflict: 'student_id,date,matiere_id,school_year' },
          ],
          ['select'],
        ],
      ],
      { data: null, error: new Error('private attendance database details') },
    );
    const result = await request('/teacher/absences', { method: 'POST', body: input });
    assert.equal(result.status, 500);
    assert.equal(JSON.stringify(result).includes('private'), false);
  });

  await t.test('teacher account creation rolls back a failed profile write', async () => {
    identity();
    const input = {
      email: 'teacher@example.invalid',
      prenom: 'Test',
      nom: 'Prof',
      password: 'test-password-long',
    };
    expectCall(
      'createUser',
      [
        {
          email: input.email,
          password: input.password,
          email_confirm: true,
          user_metadata: { prenom: input.prenom, nom: input.nom },
        },
      ],
      { data: { user: { id: OTHER } }, error: null },
    );
    expectCall(
      'service.from',
      [
        'profiles',
        [
          [
            'upsert',
            {
              prenom: input.prenom,
              nom: input.nom,
              role: 'teacher',
              matiere: [],
              classe_assignee: [],
              school_id: SCHOOL,
              id: OTHER,
              email: input.email,
            },
          ],
        ],
      ],
      { error: new Error('private profile error') },
    );
    expectCall('deleteUser', [OTHER], { error: new Error('private cleanup error') });
    const result = await request('/admin/teachers', { method: 'POST', body: input });
    assert.equal(result.status, 500);
    assert.equal(JSON.stringify(result).includes('private'), false);
  });

  await t.test('administrator creates a teacher with assignments in their own school', async () => {
    identity();
    const input = {
      email: 'teacher@example.invalid',
      prenom: 'Test',
      nom: 'Prof',
      password: 'offline-password-long',
      matiere: ['Maths'],
      classe_assignee: ['CM2'],
    };
    expectCall(
      'createUser',
      [
        {
          email: input.email,
          password: input.password,
          email_confirm: true,
          user_metadata: { prenom: input.prenom, nom: input.nom },
        },
      ],
      { data: { user: { id: OTHER } }, error: null },
    );
    expectCall(
      'service.from',
      [
        'profiles',
        [
          [
            'upsert',
            {
              prenom: input.prenom,
              nom: input.nom,
              role: 'teacher',
              matiere: input.matiere,
              classe_assignee: input.classe_assignee,
              school_id: SCHOOL,
              id: OTHER,
              email: input.email,
            },
          ],
        ],
      ],
      { error: null },
    );
    assert.deepEqual(await request('/admin/teachers', { method: 'POST', body: input }), {
      status: 201,
      data: { success: true, teacherId: OTHER, password: input.password },
    });
  });

  await t.test('administrator cannot create a student in a foreign class', async () => {
    identity();
    expectCall(
      'service.from',
      [
        'classes',
        [['select', 'id'], ['eq', 'id', OTHER], ['eq', 'school_id', SCHOOL], ['maybeSingle']],
      ],
      { data: null, error: null },
    );
    assert.equal(
      (
        await request('/admin/students', {
          method: 'POST',
          body: { nom: 'Fictif', prenom: 'Test', classe_id: OTHER },
        })
      ).status,
      400,
    );
  });

  await t.test('super admin must select a valid tenant for administrative operations', async () => {
    identity('super_admin', null);
    assert.equal((await request('/admin/matricule', { method: 'POST' })).status, 400);
    identity('super_admin', null);
    assert.equal(
      (await request('/admin/matricule', { method: 'POST', headers: { 'x-school-id': 'invalid' } }))
        .status,
      400,
    );
  });

  await t.test('school creation continues school cleanup when auth rollback throws', async () => {
    identity('super_admin', null);
    const input = {
      nom: 'École test',
      abreviation: 'TEST',
      adminEmail: 'admin@example.invalid',
      adminPassword: 'test-password-long',
    };
    expectCall(
      'service.from',
      [
        'schools',
        [
          [
            'insert',
            {
              nom: input.nom,
              abreviation: 'TEST',
              ville: '',
              pays: 'Bénin',
              admin_email: input.adminEmail,
            },
          ],
          ['select'],
          ['single'],
        ],
      ],
      { data: { id: SCHOOL }, error: null },
    );
    expectCall(
      'createUser',
      [{ email: input.adminEmail, password: input.adminPassword, email_confirm: true }],
      { data: { user: { id: OTHER } }, error: null },
    );
    expectCall(
      'service.from',
      [
        'profiles',
        [
          [
            'upsert',
            {
              id: OTHER,
              email: input.adminEmail,
              prenom: 'Admin',
              nom: input.nom,
              role: 'admin',
              school_id: SCHOOL,
            },
          ],
        ],
      ],
      { error: new Error('private database details') },
    );
    expectCall('deleteUser', [OTHER], new Error('private rollback details'), true);
    expectCall('service.from', ['schools', [['delete'], ['eq', 'id', SCHOOL]]], { error: null });
    const result = await request('/super-admin/schools', { method: 'POST', body: input });
    assert.equal(result.status, 500);
    assert.equal(JSON.stringify(result).includes('private'), false);
  });

  await t.test(
    'valid public bulletin preserves the requested period and a zero average',
    async () => {
      const token = 'c'.repeat(32);
      const bulletin = {
        studentNom: 'Fictif',
        studentPrenom: 'Test',
        moyenne: 0,
        trimestre: 1,
        schoolYear: '2026-2027',
        periodLabel: 'Décembre',
      };
      expectCall(
        'rpc',
        [
          'verify_bulletin_by_token',
          {
            p_token: token,
            p_trimestre: 1,
            p_school_year: '2026-2027',
            p_period_label: 'Décembre',
          },
        ],
        { data: bulletin, error: null },
      );
      assert.deepEqual(
        await request(
          `/parent/verify/${token}?trimestre=1&school_year=2026-2027&period_label=${encodeURIComponent('Décembre')}`,
          { authenticated: false },
        ),
        { status: 200, data: bulletin },
      );
    },
  );

  await t.test('invalid public bulletin references never reach the database', async () => {
    for (const suffix of [
      'invalid?trimestre=1&school_year=2026-2027',
      `${'d'.repeat(32)}?trimestre=4&school_year=2026-2027`,
      `${'d'.repeat(32)}?trimestre=1&school_year=invalid`,
    ]) {
      assert.equal(
        (await request(`/parent/verify/${suffix}`, { authenticated: false })).status,
        400,
      );
    }
  });

  await t.test(
    'public bulletin lookup cannot override its path token through query parameters',
    async () => {
      const pathToken = 'a'.repeat(32);
      expectCall(
        'rpc',
        [
          'verify_bulletin_by_token',
          { p_token: pathToken, p_trimestre: 1, p_school_year: '2026-2027', p_period_label: null },
        ],
        { data: null, error: null },
      );
      assert.equal(
        (
          await request(
            `/parent/verify/${pathToken}?token=${'b'.repeat(32)}&trimestre=1&school_year=2026-2027`,
            { authenticated: false },
          )
        ).status,
        404,
      );
    },
  );
});
