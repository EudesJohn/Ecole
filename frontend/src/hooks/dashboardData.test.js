import test from 'node:test';
import assert from 'node:assert/strict';
import { runScopedRequest } from './scopedRequest.js';
import { buildGradeUpserts } from './teacherGrades.js';

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((accept, fail) => {
    resolve = accept;
    reject = fail;
  });
  return { promise, resolve, reject };
}

test('a late previous selection cannot replace the current selection, even when transport ignores abort', async () => {
  const previous = deferred();
  const current = deferred();
  const controller = new AbortController();
  const published = [];
  const oldTask = runScopedRequest(
    (signal) => {
      assert.equal(signal, controller.signal);
      return previous.promise;
    },
    controller.signal,
    (result) => published.push(result),
  );
  controller.abort();
  const newTask = runScopedRequest(
    () => current.promise,
    new AbortController().signal,
    (result) => published.push(result),
  );
  current.resolve({ selection: 'B', grades: [] });
  await newTask;
  previous.resolve({ selection: 'A', grades: [20] });
  await oldTask;
  assert.deepEqual(published, [
    { status: 'ready', data: { selection: 'B', grades: [] }, error: null },
  ]);
});

test('current errors remain visible; cancelled errors do not overwrite a later success', async () => {
  const failure = new Error('Permissions insuffisantes');
  const published = [];
  await runScopedRequest(
    () => Promise.reject(failure),
    new AbortController().signal,
    (result) => published.push(result),
  );
  assert.equal(published[0].status, 'error');
  assert.equal(published[0].error, failure);
  const request = deferred();
  const controller = new AbortController();
  const task = runScopedRequest(
    () => request.promise,
    controller.signal,
    (result) => published.push(result),
  );
  controller.abort();
  request.reject(new Error('Late error'));
  await task;
  assert.equal(published.length, 1);
});

const scope = {
  school_id: 'school',
  school_year: '2026-2027',
  trimestre: 2,
  matiere_id: 'subject',
  period_label: 'Février',
  evaluation_type: 'composition',
};

test('only edited students of the current roster are saved, with scoped writable fields', () => {
  const rows = {
    a: {
      id: 'old-row',
      school_year: '2025-2026',
      interro1: '0',
      d1: '12.5',
      d2: '',
      compositions: [8, 10],
      created_at: 'yesterday',
      other: 'never copy',
    },
    b: { composition: 20 },
    outsider: { composition: 19 },
  };
  const result = buildGradeUpserts(
    { rows, dirty: { a: ['interro1'], outsider: ['composition'] } },
    [{ id: 'a' }, { id: 'b' }],
    scope,
  );
  assert.equal(result.length, 1);
  assert.deepEqual(result[0], {
    interro1: 0,
    interro2: null,
    interro3: null,
    dw: null,
    d1: 12.5,
    d2: null,
    composition: null,
    note_cm: null,
    note_cp: null,
    compositions: [8, 10],
    ...scope,
    student_id: 'a',
  });
  assert.equal(rows.a.interro1, '0');
});

test('editing or clearing a single composition clears legacy JSON precedence', () => {
  for (const [raw, expected] of [
    ['15.5', 15.5],
    ['', null],
    ['0', 0],
  ]) {
    const [result] = buildGradeUpserts(
      { rows: { a: { composition: raw, compositions: [19] } }, dirty: { a: ['composition'] } },
      [{ id: 'a' }],
      scope,
    );
    assert.equal(result.composition, expected);
    assert.deepEqual(result.compositions, []);
  }
});

test('no edits produce no upsert and invalid grades fail before any write', () => {
  assert.deepEqual(
    buildGradeUpserts({ rows: { a: { composition: 12 } }, dirty: {} }, [{ id: 'a' }], scope),
    [],
  );
  for (const composition of [-1, 21, 'NaN', Infinity, 'not a number']) {
    assert.throws(
      () =>
        buildGradeUpserts(
          { rows: { a: { composition } }, dirty: { a: ['composition'] } },
          [{ id: 'a' }],
          scope,
        ),
      /entre 0 et 20/,
    );
  }
});
