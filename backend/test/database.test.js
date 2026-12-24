const assert = require('node:assert/strict');
const test = require('node:test');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const { PGlite } = require('@electric-sql/pglite');

test('database schema, tenant isolation, permissions and arithmetic', async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`
    CREATE ROLE anon;
    CREATE ROLE authenticated;
    CREATE ROLE service_role BYPASSRLS;
    CREATE SCHEMA auth;
    CREATE TABLE auth.users(id uuid PRIMARY KEY, email text, raw_user_meta_data jsonb DEFAULT '{}');
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.role',true),'') $$;
    GRANT USAGE ON SCHEMA public,auth TO anon,authenticated,service_role;
    GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA auth TO anon,authenticated,service_role;
  `);
  const schema = await readFile(path.join(__dirname, '../../database/schema.sql'), 'utf8');
  await db.exec(schema);
  // Simulate grants and secrets left by older deployments before upgrading.
  await db.exec(`ALTER TABLE students ADD COLUMN pin_code text;
    GRANT SELECT(pin_code) ON students TO authenticated;
    GRANT UPDATE(role,school_id) ON profiles TO authenticated;
    GRANT SELECT ON schools TO anon,authenticated;
    GRANT SELECT(restriction_reason,restricted_at,admin_email) ON schools TO anon,authenticated;
    CREATE POLICY legacy_school_read ON schools FOR SELECT USING (true);`);
  await db.exec(schema);
  const schoolA = '10000000-0000-4000-8000-000000000001';
  const schoolB = '10000000-0000-4000-8000-000000000002';
  const admin = '20000000-0000-4000-8000-000000000001';
  const teacher = '20000000-0000-4000-8000-000000000002';
  const parent = '20000000-0000-4000-8000-000000000003';
  const classA = '30000000-0000-4000-8000-000000000001';
  const classB = '30000000-0000-4000-8000-000000000002';
  const subjectA = '40000000-0000-4000-8000-000000000001';
  const subjectB = '40000000-0000-4000-8000-000000000002';
  const studentA = '50000000-0000-4000-8000-000000000001';
  const studentB = '50000000-0000-4000-8000-000000000002';
  await db.exec(`
    INSERT INTO schools(id,nom,abreviation) VALUES('${schoolA}','École A','EAA'),('${schoolB}','École B','EBB');
    INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES
      ('${admin}','admin@example.test','{"role":"super_admin","school_id":"${schoolA}"}'),
      ('${teacher}','teacher@example.test','{}'),('${parent}','parent@example.test','{}');
  `);
  await t.test('signup metadata never grants privileges', async () => {
    const { rows } = await db.query('SELECT role,school_id FROM profiles WHERE id=$1', [admin]);
    assert.deepEqual(rows[0], { role: 'parent', school_id: null });
  });
  await db.exec(`
    UPDATE profiles SET role='admin',school_id='${schoolA}' WHERE id='${admin}';
    UPDATE profiles SET role='teacher',school_id='${schoolA}',classe_assignee='["CP"]',matiere='["Maths"]' WHERE id='${teacher}';
    UPDATE profiles SET school_id='${schoolA}' WHERE id='${parent}';
    INSERT INTO classes(id,school_id,nom,cycle) VALUES('${classA}','${schoolA}','CP','primaire'),('${classB}','${schoolB}','CP','primaire');
    INSERT INTO matieres(id,school_id,classe_id,nom) VALUES('${subjectA}','${schoolA}','${classA}','Maths'),('${subjectB}','${schoolB}','${classB}','Maths');
    INSERT INTO students(id,school_id,matricule,nom,prenom,classe_id,parent_id) VALUES
      ('${studentA}','${schoolA}','0001 EAA 26','A','Alice','${classA}','${parent}'),
      ('${studentB}','${schoolB}','0001 EBB 26','B','Bob','${classB}',NULL);
  `);
  async function asUser(user, sql) {
    await db.exec('BEGIN');
    try {
      await db.query("SELECT set_config('request.jwt.claim.sub',$1,true)", [user]);
      await db.exec(
        "SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.role','authenticated',true)",
      );
      return await db.query(sql);
    } finally {
      await db.exec('ROLLBACK');
    }
  }
  await t.test('anonymous clients have no direct school access after upgrade', async () => {
    await db.exec('BEGIN; SET LOCAL ROLE anon');
    try {
      for (const column of [
        'id',
        'status',
        'restriction_reason',
        'restricted_at',
        'restricted_until',
        'admin_email',
      ]) {
        await db.exec('SAVEPOINT denied_read');
        await assert.rejects(db.query(`SELECT ${column} FROM schools`), /permission denied/);
        await db.exec('ROLLBACK TO SAVEPOINT denied_read');
      }
    } finally {
      await db.exec('ROLLBACK');
    }
  });
  await t.test('authenticated school reads are scoped to the profile tenant', async () => {
    for (const user of [admin, teacher, parent]) {
      assert.deepEqual(
        (await asUser(user, 'SELECT id,status,restricted_until FROM schools')).rows,
        [{ id: schoolA, status: 'active', restricted_until: null }],
      );
    }
    await db.exec(`UPDATE profiles SET school_id='${schoolB}' WHERE id='${teacher}'`);
    try {
      assert.deepEqual((await asUser(teacher, 'SELECT id FROM schools')).rows, [{ id: schoolB }]);
    } finally {
      await db.exec(`UPDATE profiles SET school_id='${schoolA}' WHERE id='${teacher}'`);
    }
  });
  await t.test(
    'internal school fields are server-only even for signed-in superadmins',
    async () => {
      for (const column of ['restriction_reason', 'restricted_at', 'admin_email']) {
        await assert.rejects(asUser(admin, `SELECT ${column} FROM schools`), /permission denied/);
      }
      await db.exec(`UPDATE profiles SET role='super_admin' WHERE id='${admin}'`);
      try {
        assert.deepEqual((await asUser(admin, 'SELECT id FROM schools ORDER BY id')).rows, [
          { id: schoolA },
          { id: schoolB },
        ]);
        await assert.rejects(
          asUser(admin, 'SELECT restriction_reason FROM schools'),
          /permission denied/,
        );
      } finally {
        await db.exec(`UPDATE profiles SET role='admin' WHERE id='${admin}'`);
      }
    },
  );
  await t.test('an authenticated profile without a school cannot enumerate schools', async () => {
    await db.exec(`UPDATE profiles SET school_id=NULL WHERE id='${teacher}'`);
    try {
      assert.deepEqual((await asUser(teacher, 'SELECT id FROM schools')).rows, []);
    } finally {
      await db.exec(`UPDATE profiles SET school_id='${schoolA}' WHERE id='${teacher}'`);
    }
  });
  await t.test(
    'service role retains internal restriction data for the superadmin backend',
    async () => {
      await db.exec('BEGIN');
      try {
        await db.exec(`UPDATE schools SET status='suspended',restriction_reason='Internal review' WHERE id='${schoolB}';
        SET LOCAL ROLE service_role`);
        assert.deepEqual(
          (await db.query('SELECT id,status,restriction_reason FROM schools ORDER BY id')).rows,
          [
            { id: schoolA, status: 'active', restriction_reason: null },
            { id: schoolB, status: 'suspended', restriction_reason: 'Internal review' },
          ],
        );
        const { rows } = await db.query('SELECT list_schools_with_stats() AS school');
        assert.equal(rows.length, 2);
        assert.equal(
          rows.find(({ school }) => school.id === schoolB).school.restriction_reason,
          'Internal review',
        );
      } finally {
        await db.exec('ROLLBACK');
      }
    },
  );
  await t.test('parent can only read their own child', async () => {
    const { rows } = await asUser(parent, 'SELECT id FROM students');
    assert.deepEqual(
      rows.map((row) => row.id),
      [studentA],
    );
  });
  await t.test('admin cannot promote their account', async () => {
    await assert.rejects(
      asUser(admin, `UPDATE profiles SET role='super_admin' WHERE id='${admin}'`),
      /permission denied/,
    );
  });
  await t.test('upgrade revokes legacy column grants rather than only table grants', async () => {
    await assert.rejects(asUser(admin, 'SELECT pin_code FROM students'), /permission denied/);
    await assert.rejects(
      asUser(admin, `UPDATE profiles SET school_id='${schoolB}' WHERE id='${admin}'`),
      /permission denied/,
    );
  });
  await t.test('embedded resources have exactly one foreign-key relationship', async () => {
    const { rows } = await db.query(
      "SELECT count(*)::int AS count FROM pg_constraint WHERE contype='f' AND conrelid='public.students'::regclass AND confrelid='public.classes'::regclass",
    );
    assert.equal(rows[0].count, 1);
  });
  await t.test('teacher cannot read another tenant', async () => {
    const { rows } = await asUser(teacher, 'SELECT id FROM students');
    assert.deepEqual(
      rows.map((row) => row.id),
      [studentA],
    );
  });
  await t.test('cross-tenant stats are rejected', async () => {
    await assert.rejects(
      asUser(parent, `SELECT get_detailed_stats('${studentB}',1,'2026-2027')`),
      /Access denied/,
    );
  });
  await t.test('public verification RPC is not executable by a signed-in client', async () => {
    await assert.rejects(
      asUser(
        parent,
        "SELECT verify_bulletin_by_token('00000000000000000000000000000000',1,'2026-2027')",
      ),
      /permission denied/,
    );
  });
  await t.test('server writes must also preserve tenant coherence', async () => {
    await assert.rejects(
      db.exec(
        `INSERT INTO students(school_id,matricule,nom,prenom,classe_id) VALUES('${schoolA}','BAD','A','A','${classB}')`,
      ),
      /foreign key constraint/,
    );
  });
  await t.test('unassigned teachers cannot write grades', async () => {
    await db.exec(`UPDATE profiles SET matiere='[]' WHERE id='${teacher}'`);
    await assert.rejects(
      asUser(
        teacher,
        `INSERT INTO grades(school_id,student_id,matiere_id,composition,trimestre,school_year,period_label) VALUES('${schoolA}','${studentA}','${subjectA}',10,1,'2026-2027','Janvier')`,
      ),
      /row-level security/,
    );
    await db.exec(`UPDATE profiles SET matiere='["Maths"]' WHERE id='${teacher}'`);
  });
  await t.test('restricted schools lose existing-session data access', async () => {
    await db.exec(
      `UPDATE schools SET status='restricted',restricted_until=now()+interval '1 day' WHERE id='${schoolA}'`,
    );
    assert.equal((await asUser(parent, 'SELECT id FROM students')).rows.length, 0);
    assert.deepEqual((await asUser(parent, 'SELECT id,status FROM schools')).rows, [
      { id: schoolA, status: 'restricted' },
    ]);
    await db.exec(`UPDATE schools SET status='active' WHERE id='${schoolA}'`);
  });
  await t.test('zero is a valid stored score but scores above twenty are rejected', async () => {
    await db.exec(
      `INSERT INTO grades(school_id,student_id,matiere_id,composition,trimestre,school_year,period_label) VALUES('${schoolA}','${studentA}','${subjectA}',0,1,'2026-2027','Janvier')`,
    );
    assert.equal(Number((await db.query('SELECT composition FROM grades')).rows[0].composition), 0);
    await assert.rejects(db.exec('UPDATE grades SET composition=21'), /Invalid mark/);
  });
  await t.test('SQL arithmetic matches partial assessment rules', async () => {
    const { rows } = await db.query(
      "SELECT calc_subject_avg('secondaire',12,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'composition') AS mark",
    );
    assert.equal(Number(rows[0].mark), 12);
  });
  await t.test('monthly verification returns the matching period including zero', async () => {
    const { rows } = await db.query(
      `SELECT verify_bulletin_by_token(verify_token,1,'2026-2027','Janvier') AS bulletin FROM students WHERE id='${studentA}'`,
    );
    assert.equal(rows[0].bulletin.moyenne, 0);
    assert.equal(rows[0].bulletin.periodLabel, 'Janvier');
  });
  await t.test('teachers cannot choose lesson creation timestamps', async () => {
    await assert.rejects(
      asUser(
        teacher,
        `INSERT INTO cahier_texte(school_id,teacher_id,classe_id,matiere_id,chapitre,school_year,created_at) VALUES('${schoolA}','${teacher}','${classA}','${subjectA}','Cours','2026-2027',now()+interval '1 year')`,
      ),
      /permission denied/,
    );
  });
  await t.test(
    'moving a student cannot silently reassign existing results to another class',
    async () => {
      const nextClass = '30000000-0000-4000-8000-000000000003';
      await db.exec(
        `INSERT INTO classes(id,school_id,nom) VALUES('${nextClass}','${schoolA}','CE1')`,
      );
      await assert.rejects(
        db.exec(`UPDATE students SET classe_id='${nextClass}' WHERE id='${studentA}'`),
        /historical assessments/,
      );
    },
  );
  await t.test(
    'deleting a student with results removes dependent data and their orphaned parent account',
    async () => {
      await db.exec('BEGIN');
      try {
        await db.query("SELECT delete_school_account($1,$2,'students')", [schoolA, studentA]);
        assert.equal(
          (await db.query('SELECT id FROM students WHERE id=$1', [studentA])).rows.length,
          0,
        );
        assert.equal(
          (await db.query('SELECT id FROM grades WHERE student_id=$1', [studentA])).rows.length,
          0,
        );
        assert.equal(
          (await db.query('SELECT id FROM auth.users WHERE id=$1', [parent])).rows.length,
          0,
        );
      } finally {
        await db.exec('ROLLBACK');
      }
    },
  );
  await t.test('a linked administrator account is never deleted with a student', async () => {
    await db.exec('BEGIN');
    try {
      await db.query('UPDATE students SET parent_id=$1 WHERE id=$2', [admin, studentB]);
      await db.query("SELECT delete_school_account($1,$2,'students')", [schoolB, studentB]);
      assert.equal(
        (await db.query('SELECT id FROM auth.users WHERE id=$1', [admin])).rows.length,
        1,
      );
    } finally {
      await db.exec('ROLLBACK');
    }
  });
  await t.test(
    'reapplying the schema preserves populated school data and account roles',
    async () => {
      const before = await db.query('SELECT id,role,school_id FROM profiles ORDER BY id');
      await db.exec(schema);
      assert.deepEqual(
        (await db.query('SELECT id,role,school_id FROM profiles ORDER BY id')).rows,
        before.rows,
      );
      assert.equal((await db.query('SELECT id FROM grades')).rows.length, 1);
    },
  );
  await t.test(
    'school deletion fails closed on a parent linked to another establishment',
    async () => {
      await db.exec('BEGIN');
      try {
        await db.query('UPDATE students SET parent_id=$1 WHERE id=$2', [parent, studentB]);
        await assert.rejects(
          db.query('SELECT delete_school_data($1)', [schoolA]),
          /cross-school account/,
        );
      } finally {
        await db.exec('ROLLBACK');
      }
    },
  );
  await t.test(
    'shared rate-limit quota increments atomically and resets after its window',
    async () => {
      const first = await db.query("SELECT consume_rate_limit('test','client',60000) AS count");
      const second = await db.query("SELECT consume_rate_limit('test','client',60000) AS count");
      assert.equal(Number(first.rows[0].count), 1);
      assert.equal(Number(second.rows[0].count), 2);
      await db.query(
        "UPDATE rate_limit_counters SET window_started_at=now()-interval '2 minutes' WHERE prefix='test' AND key='client'",
      );
      const reset = await db.query("SELECT consume_rate_limit('test','client',60000) AS count");
      assert.equal(Number(reset.rows[0].count), 1);
      await assert.rejects(
        asUser(admin, "SELECT consume_rate_limit('forged','client',60000)"),
        /permission denied/,
      );
      await db.query("DELETE FROM rate_limit_counters WHERE prefix='test'");
    },
  );
  await t.test(
    'SQL and browser arithmetic agree for representative missing and zero assessments',
    async () => {
      const { default: calculator } = await import('../../frontend/src/utils/GradeCalculator.js');
      const fixtures = [
        [null, null, null, null, null, null],
        [0, 12, null, null, null, null],
        [null, null, null, 10, 14, 16],
        [12, 16, null, 10, 14, 16],
        [12, null, null, null, 0, null],
        [1, 2, 3, 4, 5, 6],
      ];
      for (const marks of fixtures) {
        const { rows } = await db.query(
          "SELECT calc_subject_avg('secondaire',$1,$2,$3,$4,$5,$6,NULL,NULL,NULL,'composition') AS mark",
          marks,
        );
        assert.equal(Number(rows[0].mark), calculator.calculateSubjectAverage(...marks));
      }
    },
  );
});
