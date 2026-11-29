// Packs assets/models/*.glb into dist/models.js so the page also works when opened from disk.
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..', 'assets', 'models');
const out = {};
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.glb'))) out[path.basename(f, '.glb')] = fs.readFileSync(path.join(dir, f)).toString('base64');
fs.writeFileSync(path.join(__dirname, '..', 'dist', 'models.js'), 'window.__HILLTOP_MODELS=' + JSON.stringify(out) + ';');
console.log('packed', Object.keys(out).join(', '));
