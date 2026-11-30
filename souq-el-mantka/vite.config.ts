import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';

const pkg = JSON.parse(fs.readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };
// Unique id for every build: the installed app compares it with version.json
// on the server to know that an update is available.
const BUILD_ID = `${pkg.version}-${Date.now().toString(36)}`;

function versionFile(): Plugin {
  let outDir = 'dist';
  return {
    name: 'souq-version',
    configResolved(c) { outDir = c.build.outDir; },
    writeBundle() {
      fs.writeFileSync(path.resolve(outDir, 'version.json'), JSON.stringify({ version: pkg.version, build: BUILD_ID, built_at: new Date().toISOString() }));
      // a changed service worker file makes the browser install the new version
      const sw = path.resolve(outDir, 'sw.js');
      if (fs.existsSync(sw)) fs.writeFileSync(sw, fs.readFileSync(sw, 'utf8').replace("const VERSION = 'souq-v1';", `const VERSION = 'souq-${BUILD_ID}';`));
    },
  };
}

// base is overridden by `npm run build:pages` for GitHub Pages (/souq/)
export default defineConfig({
  plugins: [react(), versionFile()],
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version), __APP_BUILD__: JSON.stringify(BUILD_ID) },
  server: { port: 5173, host: true },
  build: { chunkSizeWarningLimit: 900 },
});
