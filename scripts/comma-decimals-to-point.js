/**
 * Zet komma-decimalen in een aangeleverde buurt-CSV om naar punten.
 *
 * De app normaliseert geen komma's: parseFloat("0,17") wordt 0 en +"0,17" wordt
 * NaN. Een komma-CSV laadt dus zonder foutmelding en toont verkeerde waarden.
 * Dataset 20261209 werd zo aangeleverd (alle 219 getalkolommen).
 *
 * Alleen cellen die helemaal een getal zijn (-?123,456 eventueel met exponent)
 * worden omgezet. Tekst met komma's blijft ongemoeid, zoals buurtnamen
 * ("Klavergriend, Klippriend en Wilgengriend") en AHN-jaren ("2010, 2009").
 * BOM, regeleinden en kolomvolgorde blijven gelijk. Het script stopt als een
 * regel een afwijkend aantal kolommen heeft.
 *
 * Gebruik:
 *   node scripts/comma-decimals-to-point.js <aangeleverd.csv> generated/<naam>.csv
 *
 * Controleer daarna of er niets anders veranderd is dan komma's:
 *   cmp <(tr ',' '.' < aangeleverd.csv) <(tr ',' '.' < generated/<naam>.csv)
 * en kijk of er geen getallen met een duizendtalpunt in staan (bv. "1.234,5"):
 * die zet dit script niet om, het telt ze bij "overgeslagen".
 */

import fs from 'fs';

const [inPath, outPath] = process.argv.slice(2);
if (!inPath || !outPath) {
  console.error('Gebruik: node scripts/comma-decimals-to-point.js <in.csv> <uit.csv>');
  process.exit(1);
}

const SEPARATOR = ';';
const COMMA_NUMBER = /^-?\d+,\d+([eE][-+]?\d+)?$/;
// Ziet eruit als een getal met komma maar is het niet eenvoudig (bv. 1.234,5)
const SUSPICIOUS = /^-?[\d.]+,\d+$/;

const raw = fs.readFileSync(inPath, 'utf8');
const hasBom = raw.charCodeAt(0) === 0xfeff;
const body = hasBom ? raw.slice(1) : raw;
const eol = body.includes('\r\n') ? '\r\n' : '\n';
const endsWithEol = body.endsWith(eol);
const lines = body.split(eol);
if (endsWithEol) lines.pop();

const columnCount = lines[0].split(SEPARATOR).length;
let converted = 0;
let skipped = 0;
const out = lines.map((line, index) => {
  if (index === 0) return line;
  const cells = line.split(SEPARATOR);
  if (cells.length !== columnCount) {
    throw new Error(`Regel ${index + 1} heeft ${cells.length} kolommen, verwacht ${columnCount}`);
  }
  return cells
    .map((value) => {
      if (COMMA_NUMBER.test(value)) {
        converted++;
        return value.replace(',', '.');
      }
      if (SUSPICIOUS.test(value)) skipped++;
      return value;
    })
    .join(SEPARATOR);
});

fs.writeFileSync(outPath, (hasBom ? '﻿' : '') + out.join(eol) + (endsWithEol ? eol : ''));
console.log(`Omgezet: ${converted} cellen in ${lines.length - 1} rijen x ${columnCount} kolommen`);
if (skipped > 0) {
  console.warn(`LET OP: ${skipped} cellen lijken op een getal met duizendtalpunt en zijn NIET omgezet`);
}
console.log(`Geschreven naar ${outPath}`);
