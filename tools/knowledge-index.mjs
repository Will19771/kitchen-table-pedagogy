// Writes knowledge/evidence/INDEX.md: every evidence card, by strand, with its strength.
//
//   node tools/knowledge-index.mjs          write the file
//   node tools/knowledge-index.mjs --check  say whether the file is up to date, and change nothing
//
// The index is made from the JSON files, so it is never edited by hand.

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

export const FOLDER = new URL('../knowledge/evidence/', import.meta.url);
export const INDEX = new URL('INDEX.md', FOLDER);

export function strandFiles() {
  return readdirSync(FOLDER)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .map((name) => ({ name, strand: JSON.parse(readFileSync(new URL(name, FOLDER), 'utf8')) }));
}

export function indexText(files = strandFiles()) {
  const cards = files.reduce((sum, file) => sum + file.strand.cards.length, 0);
  const sources = files.reduce((sum, file) => sum + file.strand.cards.reduce((inner, card) => inner + card.sources.length, 0), 0);
  const lines = [
    '# Evidence cards',
    '',
    'This file is made by `node tools/knowledge-index.mjs`. Do not edit it by hand.',
    '',
    `${cards} cards in ${files.length} strands, drawing on ${sources} source entries. What the strength labels mean, how the cards were made and how to correct one are in [README.md](README.md).`,
    '',
  ];
  for (const { name, strand } of files) {
    lines.push(`## ${strand.title}`, '', `File: [${name}](${name}). Checked on ${strand.checked_on}.`, '', '| Card | Strength | Sources |', '|---|---|---|');
    for (const card of strand.cards) lines.push(`| ${card.title.replaceAll('|', '\\|')} (\`${card.id}\`) | ${card.evidence_strength} | ${card.sources.length} |`);
    lines.push('');
  }
  return lines.join('\n');
}

if (import.meta.url === new URL(process.argv[1], 'file://').href) {
  const text = indexText();
  if (process.argv.includes('--check')) {
    const current = readFileSync(INDEX, 'utf8');
    if (current !== text) {
      console.error('knowledge/evidence/INDEX.md is out of date. Run: node tools/knowledge-index.mjs');
      process.exit(1);
    }
    console.log('knowledge/evidence/INDEX.md is up to date.');
  } else {
    writeFileSync(INDEX, text);
    console.log('Wrote knowledge/evidence/INDEX.md');
  }
}
