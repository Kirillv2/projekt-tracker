// Prüft, ob jede FR-ID aus scripts/fr-liste.txt in mindestens einem Testnamen vorkommt.
// Start im Hauptordner: npm run fr-abdeckung
import fs from 'node:fs';
import path from 'node:path';

// 1. Alle FR-IDs aus der Liste lesen (eine pro Zeile, # = Kommentar)
const liste = fs.readFileSync('scripts/fr-liste.txt', 'utf8')
  .split(/\r?\n/)
  .map((zeile) => zeile.split('#')[0].trim())
  .filter((zeile) => zeile !== '');

// 2. Alle Testdateien finden
const ordner = ['backend/tests', 'frontend/e2e'];
const testDateien = [];

function suche(dir) {
  if (!fs.existsSync(dir)) return;
  for (const name of fs.readdirSync(dir)) {
    const voll = path.join(dir, name);
    if (fs.statSync(voll).isDirectory()) suche(voll);
    else if (/\.(test|spec)\.(js|mjs|jsx)$/.test(name)) testDateien.push(voll);
  }
}
ordner.forEach(suche);

// 3. Alle Testnamen sammeln: test('...'), it('...'), describe('...')
let alleNamen = '';
const muster = /\b(?:test|it|describe)\s*\(\s*(['"`])(.*?)\1/g;
for (const datei of testDateien) {
  const inhalt = fs.readFileSync(datei, 'utf8');
  for (const treffer of inhalt.matchAll(muster)) alleNamen += treffer[2] + '\n';
}

// 4. Vergleichen
const fehlend = liste.filter((id) => !alleNamen.includes(id));
const abgedeckt = liste.length - fehlend.length;

console.log(`Testdateien gefunden: ${testDateien.length}`);
console.log(`FR-Abdeckung: ${abgedeckt} von ${liste.length}`);

if (fehlend.length > 0) {
  console.log('\nOhne Test:');
  fehlend.forEach((id) => console.log('  - ' + id));
  process.exit(1);
}
console.log('\nAlle FR-IDs sind abgedeckt ✅');