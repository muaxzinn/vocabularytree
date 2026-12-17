import fs from 'node:fs';
import path from 'node:path';

const INPUT_PATH = '/tmp/oxford5000.json';
const OUTPUT_PATH = path.resolve('public/data/oxford-5000-pack.json');

const VALID_CEFR = new Set(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
const CEFR_RANK = { A1: 1, A2: 2, B1: 3, B2: 4, C1: 5, C2: 6, Unknown: 99 };

const POS_MAP = {
  noun: 'noun',
  verb: 'verb',
  adjective: 'adjective',
  adverb: 'adverb',
  pronoun: 'pronoun',
  preposition: 'preposition',
  conjunction: 'conjunction',
  exclamation: 'interjection',
  interjection: 'interjection',
};

const PREFIXES = [
  'un', 'in', 'im', 'ir', 'il', 'dis', 're', 'de', 'pre', 'mis',
  'over', 'under', 'inter', 'trans', 'non', 'sub', 'super', 'anti', 'out',
];

const SUFFIXES = [
  'ation', 'ition', 'ment', 'ness', 'able', 'ible', 'less', 'ship',
  'tion', 'sion', 'tive', 'sive', 'ical', 'ious', 'eous', 'ful',
  'ism', 'ist', 'ity', 'ive', 'ize', 'ise', 'ous', 'ing', 'ary', 'ory',
  'al', 'er', 'or', 'ic', 'ly', 'en', 'y',
];

function normalizePos(raw) {
  const lower = String(raw || '').toLowerCase().trim();
  for (const [k, v] of Object.entries(POS_MAP)) {
    if (lower.includes(k)) return v;
  }
  return 'other';
}

const rawData = JSON.parse(fs.readFileSync(INPUT_PATH, 'utf8'));

const wordMap = new Map();

for (const item of rawData) {
  const v = item?.value;
  if (!v?.word) continue;
  const rawWord = String(v.word).trim();
  const id = rawWord.toLowerCase().replace(/\s+/g, ' ');
  if (!id || id.length < 2) continue;

  const level = VALID_CEFR.has(v.level) ? v.level : 'Unknown';
  const pos = normalizePos(v.type);
  const ipa = v.phonetics?.us || v.phonetics?.uk || null;
  const audioUrl = v.us?.mp3 || v.uk?.mp3 || null;
  const examples = Array.isArray(v.examples)
    ? v.examples
        .map((e) => String(e).trim())
        .filter((e) => e.length >= 12 && e.length <= 180)
        .slice(0, 2)
    : [];

  const existing = wordMap.get(id);
  if (!existing) {
    wordMap.set(id, {
      id,
      word: rawWord,
      cefr: level,
      ipa,
      audioUrl,
      posList: [pos],
      examples,
      href: v.href || null,
    });
  } else {
    if (!existing.posList.includes(pos)) existing.posList.push(pos);
    if (CEFR_RANK[level] < CEFR_RANK[existing.cefr]) existing.cefr = level;
    if (!existing.ipa && ipa) existing.ipa = ipa;
    if (!existing.audioUrl && audioUrl) existing.audioUrl = audioUrl;
    for (const ex of examples) {
      if (existing.examples.length < 2 && !existing.examples.includes(ex)) {
        existing.examples.push(ex);
      }
    }
  }
}

const allIds = new Set(wordMap.keys());
const relations = [];
const seenRel = new Set();

function addRel(source, target, type, evidence) {
  if (source === target) return;
  const key = `${source}::${type}::${target}`;
  if (seenRel.has(key)) return;
  seenRel.add(key);
  relations.push([source, target, type, evidence]);
}

// Derive verified intra-dataset morphological links ONLY when both base and derived words exist in Oxford 5000
for (const id of allIds) {
  if (id.includes(' ') || id.includes('-') || id.length < 5) continue;

  // 1. Prefix check: prefix + base === id
  for (const pre of PREFIXES) {
    if (id.startsWith(pre)) {
      const base = id.slice(pre.length);
      if (base.length >= 4 && allIds.has(base)) {
        addRel(base, id, 'prefix', `prefix ${pre}- + ${base}`);
        const entry = wordMap.get(id);
        if (entry && !entry.prefixes?.includes(`${pre}-`)) {
          entry.prefixes = [...(entry.prefixes || []), `${pre}-`];
        }
        break;
      }
    }
  }

  // 2. Suffix check: base + suffix === id (handling silent-e drop & y->i)
  for (const suf of SUFFIXES) {
    if (!id.endsWith(suf)) continue;
    const stem = id.slice(0, -suf.length);
    if (stem.length < 3) continue;

    const candidates = [stem, `${stem}e`];
    if (stem.endsWith('i')) candidates.push(`${stem.slice(0, -1)}y`);
    if (stem.length >= 4 && stem[stem.length - 1] === stem[stem.length - 2]) {
      candidates.push(stem.slice(0, -1));
    }

    const matchedBase = candidates.find((c) => c.length >= 4 && c !== id && allIds.has(c));
    if (matchedBase) {
      addRel(matchedBase, id, 'suffix', `${matchedBase} + suffix -${suf}`);
      const entry = wordMap.get(id);
      if (entry && !entry.suffixes?.includes(`-${suf}`)) {
        entry.suffixes = [...(entry.suffixes || []), `-${suf}`];
      }
      break;
    }
  }
}

const wordsArray = Array.from(wordMap.values()).sort((a, b) => a.id.localeCompare(b.id));

const pack = {
  packId: 'oxford-5000-cefr',
  name: 'Oxford 3000 & 5000 CEFR Core Lexicon',
  source: 'Oxford 3000 / 5000 Wordlist (CEFR A1–C1)',
  generatedAt: new Date().toISOString(),
  wordCount: wordsArray.length,
  relationCount: relations.length,
  words: wordsArray,
  relations,
};

fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
fs.writeFileSync(OUTPUT_PATH, JSON.stringify(pack));

const sizeKB = Math.round(fs.statSync(OUTPUT_PATH).size / 1024);
console.log(
  JSON.stringify(
    {
      output: OUTPUT_PATH,
      sizeKB,
      wordCount: pack.wordCount,
      relationCount: pack.relationCount,
      sampleRelations: relations.slice(0, 12),
    },
    null,
    2,
  ),
);
