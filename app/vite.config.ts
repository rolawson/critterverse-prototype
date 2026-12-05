import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import { childProcess, fs, path } from './scripts/naturalist/node.ts';

/**
 * The dashboard's edit mode (dev server only). One server, one address: `npm run dev`, then /dashboard/ serves the
 * dashboard page (status/dashboard) and its data, so its "The things" tab can change the numbers.
 *   GET  /__effects  the rows that can be changed (key, the game's number), the limits, and what is saved now.
 *   POST /__effects  a map of effect key to number writes effects.json: only known keys, finite numbers in range,
 *                    pretty-printed. The game imports that file, so Vite reloads its tab.
 * The plain preview and the hosted dashboard have no such address, so they stay read-only.
 */
function dashboardEdit(): Plugin {
  const FILES: Record<string, [string, string]> = {
    '/dashboard/preview.html': ['dashboard/preview.html', 'text/html; charset=utf-8'],
    '/dashboard/index.html': ['dashboard/index.html', 'text/html; charset=utf-8'],
    '/dashboard/data.json': ['dashboard-data.json', 'application/json'],
    '/dashboard/pictures.json': ['pictures/pictures.json', 'application/json'],
  };
  return {
    name: 'critters-dashboard-edit',
    apply: 'serve',
    configureServer(server) {
      const statusDir = path.join(server.config.root, '..', 'status');
      const effectsFile = path.join(server.config.root, 'effects.json');
      const send = (res: any, status: number, type: string, body: string): void => {
        res.statusCode = status;
        res.setHeader('Content-Type', type);
        res.setHeader('Cache-Control', 'no-store');
        res.end(body);
      };
      const reply = (res: any, status: number, body: unknown): void => send(res, status, 'application/json', JSON.stringify(body));
      server.middlewares.use((req: any, res: any, next: () => void) => {
        const full = String(req.url ?? '');
        const url = full.split('?')[0];
        if (url === '/dashboard') {
          res.statusCode = 302;
          res.setHeader('Location', '/dashboard/' + (full.includes('?') ? full.slice(full.indexOf('?')) : ''));
          return res.end();
        }
        const file = FILES[url === '/dashboard/' ? '/dashboard/preview.html' : url];
        if (!file) return next();
        try {
          send(res, 200, file[1], fs.readFileSync(path.join(statusDir, file[0]), 'utf8'));
        } catch {
          send(res, 404, 'text/plain', `Not built yet: run "node status/build.mjs" in the project folder (${file[0]}).`);
        }
      });
      server.middlewares.use('/__effects', (req: any, res: any) => {
        if (req.method === 'GET') {
          server
            .ssrLoadModule('/src/core/effect-rows.ts')
            .then((m: any) => {
              let saved = {};
              try {
                saved = JSON.parse(fs.readFileSync(effectsFile, 'utf8'));
              } catch {
                /* none yet */
              }
              const rows = m.effectRows().map((r: any) => ({ key: r.key, given: r.given, genes: r.genes }));
              for (const r of [...m.senseRows(), ...m.tempRows(), m.harmRow()]) rows.push({ key: r.key, given: r.given, genes: false });
              // (EM: the company's, each feeling's build-up and the death clock: with their own limits where the page's -2 to 2 doesn't fit.)
              for (const r of m.emRows()) rows.push({ key: r.key, given: r.given, genes: false, ...(r.min !== undefined ? { min: r.min, max: r.max } : {}), ...(r.full !== undefined ? { full: r.full } : {}) });
              // A feeling added to an action is a key with no game number (0); the page makes the others up as they are added.
              const more = m.actionEffectKeys();
              const have = new Set(rows.map((r: any) => r.key));
              for (const k of Object.keys(saved)) if (!have.has(k) && more.has(k)) rows.push({ key: k, given: more.get(k), genes: false });
              reply(res, 200, { ok: true, min: m.EFFECT_MIN, max: m.EFFECT_MAX, rows, saved });
            })
            .catch((e: unknown) => reply(res, 500, { ok: false, error: e instanceof Error ? e.message : String(e) }));
          return;
        }
        if (req.method !== 'POST') return reply(res, 405, { ok: false, error: 'GET or POST only' });
        let raw = '';
        req.on('data', (c: unknown) => {
          raw += String(c);
          if (raw.length > 200_000) req.destroy();
        });
        req.on('end', async () => {
          try {
            const { cleanEffects } = await server.ssrLoadModule('/src/core/effect-rows.ts');
            const clean = cleanEffects(JSON.parse(raw));
            fs.writeFileSync(effectsFile, JSON.stringify(clean, null, 2) + '\n');
            reply(res, 200, { ok: true, saved: Object.keys(clean).length });
          } catch (e) {
            reply(res, 400, { ok: false, error: e instanceof Error ? e.message : String(e) });
          }
        });
      });
    },
  };
}

/** Which code this is, for the play reports (view/lives.ts): the commit, "+" if files had changed since, and the day. */
function buildStamp(): string {
  const git = (...args: string[]): string => {
    const r = childProcess.spawnSync('git', args, { encoding: 'utf8' });
    return r.status === 0 ? r.stdout.trim() : '';
  };
  const commit = git('rev-parse', '--short', 'HEAD') || 'unknown';
  return `${commit}${git('status', '--porcelain', '.') ? '+' : ''} ${new Date().toISOString().slice(0, 10)}`;
}

export default defineConfig({
  plugins: [dashboardEdit()],
  define: { __BUILD__: JSON.stringify(buildStamp()) },
  // Relative asset paths, so a built copy works from any folder or inside a desktop wrapper.
  base: './',
  server: { port: 5173, strictPort: false },
  // Five pages: the game, the look and screen lab (lab.html, L1), the 3D test (3d.html, pass 3D), the Hearth and Garden mock-up (hearth.html, look only), and the sound board (sound.html, SN).
  build: {
    rollupOptions: {
      input: { main: 'index.html', lab: 'lab.html', three: '3d.html', hearth: 'hearth.html', sound: 'sound.html' },
    },
  },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
    setupFiles: ['src/vitest-setup.ts'],
    // Several tests run a pet for minutes of game time; with every file running at once, 5 s was too tight (twelfth pass), and 20 s on GitHub's two-core runners.
    testTimeout: 60_000,
  },
});
