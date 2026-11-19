import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

function bundledNotices(): Plugin {
  return {
    name: 'bundled-notices',
    async generateBundle(_options, bundle) {
      const packageDirectories = new Set<string>();
      for (const output of Object.values(bundle)) {
        if (output.type !== 'chunk') continue;
        for (const id of Object.keys(output.modules)) {
          const marker = '/node_modules/';
          const boundary = id.lastIndexOf(marker);
          if (boundary < 0 || id.startsWith('\0')) continue;
          const prefix = id.slice(0, boundary + marker.length);
          const parts = id.slice(prefix.length).split('/');
          const name = parts.slice(0, parts[0].startsWith('@') ? 2 : 1).join('/');
          packageDirectories.add(join(prefix, name));
        }
      }
      const notices = [];
      for (const directory of [...packageDirectories].sort()) {
        const { name, version } = JSON.parse(await readFile(join(directory, 'package.json'), 'utf8'));
        const licenses = (await readdir(directory)).filter(file => /^(?:licen[cs]e|notice|copying)(?:\.(?:md|txt))?$/i.test(file));
        if (!licenses.length) throw new Error(`No third-party license found for ${name}.`);
        for (const file of licenses.sort()) {
          notices.push(`${name} ${version} — ${file}\n\n${await readFile(join(directory, file), 'utf8')}`);
        }
      }
      this.emitFile({
        type: 'asset',
        fileName: 'THIRD_PARTY_NOTICES.txt',
        source: notices.join('\n\n------------------------------------------------------------\n\n'),
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), bundledNotices()],
  publicDir: false,
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  build: {
    target: 'es2022',
    outDir: 'dist-offline',
    cssCodeSplit: false,
    lib: { entry: 'src/main.tsx', name: 'StudioViewer', formats: ['iife'], fileName: () => 'player.js', cssFileName: 'player' },
  },
});
