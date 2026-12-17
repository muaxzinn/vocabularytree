import fs from 'node:fs';
import path from 'node:path';

const WORDSET_DIR = '/tmp/wordset';
const OXFORD_PACK_PATH = path.resolve('public/data/oxford-5000-pack.json');
const DICT_OUT_DIR = path.resolve('public/data/dict');

const POS_MAP = {
  noun: 'noun',
  verb: 'verb',
  adjective: 'adjective',
  adverb: 'adverb',
  pronoun: 'pronoun',
  preposition: 'preposition',
  conjunction: 'conjunction',
  interjection: 'interjection',
};

function normPos(raw) {
  const lower = String(raw || '').toLowerCase().trim();
  return POS_MAP[lower] || 'other';
}

const letters = 'abcdefghijklmnopqrstuvwxyz'.split('');
fs.mkdirSync(DICT_OUT_DIR, { recursive: true });

// Load existing Oxford 5000 pack so we can enrich it with real Wordset definitions & synonyms
const oxfordPack = JSON.parse(fs.readFileSync(OXFORD_PACK_PATH, 'utf8'));
const oxfordWordMap = new Map(oxfordPack.words.map((w) => [w.id, w]));
const oxfordRelSet = new Set(
  oxfordPack.relations.map(([s, t, type]) => `${s}::${type}::${t}`),
);

let totalDictWords = 0;
let totalShardBytes = 0;
let oxfordEnrichedDefs = 0;
let oxfordAddedSyns = 0;
const shardCounts = {};

for (const ch of letters) {
  const filePath = path.join(WORDSET_DIR, `${ch}.json`);
  if (!fs.existsSync(filePath)) continue;
  const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));

  // Compact dictionary object: { [wordId]: [ [pos, def, example|null, synonyms[]] ] }
  const compact = {};
  let count = 0;

  for (const [rawKey, entry] of Object.entries(raw)) {
    if (!entry || !Array.isArray(entry.meanings) || entry.meanings.length === 0) {
      continue;
    }
    const id = String(entry.word || rawKey).trim().toLowerCase().replace(/\s+/g, ' ');
    if (!id || id.length < 2) continue;

    const meanings = [];
    for (const m of entry.meanings.slice(0, 4)) {
      if (!m?.def) continue;
      const pos = normPos(m.speech_part);
      const def = String(m.def).trim();
      const ex = m.example ? String(m.example).trim() : null;
      const syns = Array.isArray(m.synonyms)
        ? m.synonyms
            .map((s) => String(s).trim().toLowerCase())
            .filter((s) => s && s !== id && s.length >= 2)
            .slice(0, 5)
        : [];
      meanings.push([pos, def, ex, syns]);
    }

    if (meanings.length === 0) continue;

    compact[id] = meanings;
    count++;

    // Enrich Oxford 5000 base pack if this word is in Oxford 5000
    const oxWord = oxfordWordMap.get(id);
    if (oxWord) {
      if (!oxWord.defs || oxWord.defs.length === 0) {
        oxWord.defs = meanings.slice(0, 2).map(([pos, def, _ex, syns]) => [pos, def, syns.slice(0, 4)]);
        oxfordEnrichedDefs++;
      }
      // Add verified synonym relations between words that both exist in Oxford 5000
      for (const [, , , syns] of meanings.slice(0, 2)) {
        for (const syn of syns) {
          if (oxfordWordMap.has(syn) && syn !== id) {
            const relKey = `${id}::synonym::${syn}`;
            if (!oxfordRelSet.has(relKey)) {
              oxfordRelSet.add(relKey);
              oxfordPack.relations.push([
                id,
                syn,
                'synonym',
                `WordNet/Wordset synonym of "${id}"`,
              ]);
              oxfordAddedSyns++;
            }
          }
        }
      }
    }
  }

  const outPath = path.join(DICT_OUT_DIR, `${ch}.json`);
  const serialized = JSON.stringify(compact);
  fs.writeFileSync(outPath, serialized);
  totalDictWords += count;
  totalShardBytes += Buffer.byteLength(serialized, 'utf8');
  shardCounts[ch] = count;
}

// Update Oxford 5000 pack with enriched definitions & synonym relations
oxfordPack.relationCount = oxfordPack.relations.length;
oxfordPack.source = 'Oxford 3000 / 5000 (CEFR A1–C1) + Wordset (WordNet)';
oxfordPack.generatedAt = new Date().toISOString();
fs.writeFileSync(OXFORD_PACK_PATH, JSON.stringify(oxfordPack));

const indexMeta = {
  source: 'Wordset Open English Dictionary (WordNet) + Oxford 3000/5000',
  totalDictionaryWords: totalDictWords,
  oxfordBaseWords: oxfordPack.wordCount,
  oxfordBaseRelations: oxfordPack.relationCount,
  shards: shardCounts,
  generatedAt: new Date().toISOString(),
};
fs.writeFileSync(path.join(DICT_OUT_DIR, 'index.json'), JSON.stringify(indexMeta, null, 2));

console.log(
  JSON.stringify(
    {
      totalDictionaryWords: totalDictWords,
      totalShardsMB: Number((totalShardBytes / (1024 * 1024)).toFixed(2)),
      oxfordEnrichedDefs,
      oxfordAddedSyns,
      oxfordTotalRelations: oxfordPack.relationCount,
      oxfordPackMB: Number((fs.statSync(OXFORD_PACK_PATH).size / (1024 * 1024)).toFixed(2)),
    },
    null,
    2,
  ),
);
