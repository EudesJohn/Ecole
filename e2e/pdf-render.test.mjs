import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { createElement } from 'react';
import { renderToBuffer } from '@react-pdf/renderer';

const require = createRequire(import.meta.url);

test('SecureBulletin renders real offline PDFs for secondary and primary cycles', async () => {
  const tempRoot = process.env.LOCALAPPDATA
    ? path.join(process.env.LOCALAPPDATA, 'Temp', 'opencode')
    : tmpdir();
  const directory = await mkdtemp(path.join(tempRoot, 'ecole-pdf-'));
  const previousWindow = globalThis.window;
  const previousFetch = globalThis.fetch;
  const networkRequests = [];
  try {
    const result = await build({
      entryPoints: [
        fileURLToPath(new URL('../frontend/src/components/SecureBulletin.jsx', import.meta.url)),
      ],
      bundle: true,
      write: false,
      format: 'esm',
      platform: 'node',
      jsx: 'automatic',
      plugins: [
        {
          name: 'resolve-installed-packages-outside-repository',
          setup(builder) {
            builder.onResolve({ filter: /^[^./]/ }, (args) => {
              if (path.isAbsolute(args.path)) return undefined;
              return {
                path: pathToFileURL(require.resolve(args.path)).href,
                external: true,
              };
            });
          },
        },
      ],
    });
    const bundle = path.join(directory, 'SecureBulletin.mjs');
    await writeFile(bundle, result.outputFiles[0].contents);
    const { default: SecureBulletin } = await import(pathToFileURL(bundle).href);
    globalThis.window = { location: { host: 'offline.example.test' } };
    globalThis.fetch = async (url) => {
      // Yoga initializes its embedded WASM via a data URL, not a network request.
      if (String(url).startsWith('data:')) return previousFetch(url);
      networkRequests.push(String(url));
      throw new Error('PDF rendering must not require network access');
    };
    for (const cycle of ['secondaire', 'primaire']) {
      const buffer = await renderToBuffer(
        createElement(SecureBulletin, {
          student: {
            nom: 'Élève',
            prenom: 'Démo',
            matricule: '0001 ECO 26',
            classe: cycle === 'primaire' ? 'CM2' : '6e',
            cycle,
          },
          gradesBySubject: [
            {
              matiere_id: 'maths',
              matiere: 'Mathématiques',
              interro1: 12,
              interro2: 14,
              interro3: 13,
              d1: 15,
              d2: 12,
              note_cm: 14,
              note_cp: 12,
            },
          ],
          matieres: [{ id: 'maths', coefficient: 2, category: 'ECRITE' }],
          classStats: { effectif: 24, rang: 3 },
          schoolYear: '2026-2027',
          schoolInfo: { nom: 'École de démonstration', abreviation: 'ECO', pays: 'Bénin' },
        }),
      );
      assert.ok(Buffer.isBuffer(buffer));
      assert.equal(buffer.subarray(0, 5).toString(), '%PDF-');
      assert.ok(buffer.length > 2000, `${cycle}: expected a nonempty rendered document`);
      assert.match(buffer.toString('latin1'), /\/Type\s*\/Page\b/);
      assert.match(buffer.subarray(-100).toString(), /%%EOF/);
    }
    assert.deepEqual(networkRequests, []);
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
    globalThis.fetch = previousFetch;
    await rm(directory, { recursive: true, force: true });
  }
});
