import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { mkdir, copyFile, rm } from 'node:fs/promises';
const dir = 'dist/drones-bas-osd';
await mkdir(dir, { recursive: true });
await build({
  entryPoints: ['extension/instruments.mjs'], outfile: dir + '/instruments.js',
  bundle: true, format: 'iife', loader: { '.mcm': 'text' },
  define: { 'import.meta.url': 'location.href' },
});
await copyFile('extension/manifest.json', dir + '/manifest.json');
await copyFile('assets/LICENSE', dir + '/FONT-LICENSE.txt');
await copyFile('README.md', dir + '/README.md');
await rm('dist/osd.zip', {force:true});
execFileSync('zip', ['-q','-X','-r','dist/osd.zip','osd','-x','*/.*']);
