import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';

const [template, javascript, css, notices, license] = await Promise.all([
  readFile('index.html', 'utf8'),
  readFile('dist-offline/player.js', 'utf8'),
  readFile('dist-offline/player.css', 'utf8'),
  readFile('dist-offline/THIRD_PARTY_NOTICES.txt', 'utf8'),
  readFile('LICENSE', 'utf8'),
]);

const escapedNotices = (license + '\n\nThird-party notices\n\n' + notices).replaceAll('&', '&amp;').replaceAll('<', '&lt;');
const entry = '<script type="module" src="/src/main.tsx"></script>';
const hosted = template.replace(entry, '<script src="./assets/player.js"></script>')
  .replace('</head>', '  <link rel="stylesheet" href="./assets/player.css">\n</head>');
const offline = template
  .replace(entry, () => `<template id="license-notices"><pre>${escapedNotices}</pre></template>\n  <script>${javascript.replace(/<\/script/gi, '<\\/script')}</script>`)
  .replace('</head>', () => `  <style>${css}</style>\n</head>`);

await mkdir('dist/assets', { recursive: true });
await Promise.all([
  copyFile('dist-offline/player.js', 'dist/assets/player.js'),
  copyFile('dist-offline/player.css', 'dist/assets/player.css'),
  writeFile('dist/index.html', hosted),
  writeFile('dist/offline-player.html', offline),
  writeFile('dist/THIRD_PARTY_NOTICES.txt', notices),
  writeFile('dist/LICENSE', license),
]);
