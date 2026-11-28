import { appendFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/**
 * Development-only helper. When MESHPROOF_DIAG_FILE is set, the dev server
 * appends the JSON events the page posts to /__diag to that file, so results
 * of manual browser steps can be read from the terminal. Never part of a build.
 */
function devDiagnostics(): Plugin {
  return {
    name: 'meshproof-dev-diagnostics',
    apply: 'serve',
    configureServer(server) {
      const file = process.env.MESHPROOF_DIAG_FILE;
      if (!file) return;
      server.middlewares.use('/__diag', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end();
          return;
        }
        let body = '';
        req.on('data', (chunk) => {
          body += chunk;
          if (body.length > 50_000) req.destroy();
        });
        req.on('end', () => {
          let event: unknown;
          try {
            event = JSON.parse(body);
          } catch {
            event = { unparsed: body.slice(0, 500) };
          }
          appendFileSync(file, `${JSON.stringify({ at: new Date().toISOString(), event })}\n`);
          res.statusCode = 204;
          res.end();
        });
      });
    },
  };
}

export default defineConfig({
  // Relative asset paths: the build works at a domain root or under a sub-path.
  base: './',
  plugins: [react(), devDiagnostics()],
  // The Pollar app allows http://localhost:5173 and http://127.0.0.1:5173.
  // The example STL files are served from the repository's fixtures folder.
  server: { host: '127.0.0.1', port: 5173, strictPort: true, fs: { allow: ['..'] } },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
  worker: { format: 'es' },
});
