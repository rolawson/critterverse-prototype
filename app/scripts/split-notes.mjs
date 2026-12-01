// Splits app/NOTES.md at each "## " heading into app/notes/<slug>.md and writes the index app/notes/README.md.
// Run: node scripts/split-notes.mjs (from app/). Safe to run again: new "## " sections in NOTES.md (say after a merge of
// a branch that still edited it) are split into the same slugs (overwriting a file of the same heading), and the index is
// rebuilt from what is in app/notes/, keeping its order and adding new files at the end.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const notesFile = path.join(app, 'NOTES.md');
const dir = path.join(app, 'notes');
const indexFile = path.join(dir, 'README.md');
const START = '<!-- notes-intro:start -->';
const END = '<!-- notes-intro:end -->';

const slugOf = (heading) => {
  let s = heading.toLowerCase().replace(/[`*_]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (s.length > 50) {
    const cut = s.slice(0, 50);
    const i = cut.lastIndexOf('-');
    s = (i > 20 ? cut.slice(0, i) : cut).replace(/-+$/, '');
  }
  return s || 'section';
};

fs.mkdirSync(dir, { recursive: true });
const text = fs.existsSync(notesFile) ? fs.readFileSync(notesFile, 'utf8') : '';
const lines = text.split('\n');
const sections = []; // { heading, body[] }
let intro = [];
let cur = null;
let fence = false;
for (const line of lines) {
  if (/^```/.test(line)) fence = !fence;
  if (!fence && line.startsWith('## ')) {
    cur = { heading: line.slice(3).trim(), body: [line] };
    sections.push(cur);
  } else if (cur) cur.body.push(line);
  else intro.push(line);
}

const existingIndex = fs.existsSync(indexFile) ? fs.readFileSync(indexFile, 'utf8') : '';
const order = [...existingIndex.matchAll(/\]\(([^)\s]+\.md)\)/g)].map((m) => m[1]).filter((f) => f !== 'README.md');
let keptIntro = null;
const m = existingIndex.match(new RegExp(`${START}\\n([\\s\\S]*?)\\n${END}`));
if (m) keptIntro = m[1];

if (sections.length) {
  // Slugs already taken by other headings stay theirs; the same heading overwrites its own file.
  const headingOfFile = new Map();
  for (const f of fs.readdirSync(dir)) {
    if (f === 'README.md' || !f.endsWith('.md')) continue;
    const first = fs.readFileSync(path.join(dir, f), 'utf8').split('\n', 1)[0];
    headingOfFile.set(f, first.startsWith('## ') ? first.slice(3).trim() : null);
  }
  const used = new Set(headingOfFile.keys());
  for (const sec of sections) {
    let file = [...headingOfFile].find(([, h]) => h === sec.heading)?.[0];
    if (!file) {
      const base = slugOf(sec.heading);
      file = `${base}.md`;
      for (let n = 2; used.has(file); n++) file = `${base}-${n}.md`;
      used.add(file);
      headingOfFile.set(file, sec.heading);
    }
    fs.writeFileSync(path.join(dir, file), sec.body.join('\n').replace(/\n+$/, '') + '\n');
    if (!order.includes(file)) order.push(file);
  }
  if (keptIntro === null) keptIntro = intro.join('\n').trim();
}

// Rebuild the index from what is in the folder.
const onDisk = fs.readdirSync(dir).filter((f) => f.endsWith('.md') && f !== 'README.md');
const final = [...order.filter((f) => onDisk.includes(f)), ...onDisk.filter((f) => !order.includes(f)).sort()];
const rows = final.map((f) => {
  const body = fs.readFileSync(path.join(dir, f), 'utf8');
  const first = body.split('\n', 1)[0];
  const heading = first.replace(/^#+\s*/, '').trim() || f;
  const k = (Buffer.byteLength(body) / 4 / 1000).toFixed(1);
  return `- ${heading} ([${f}](${f})) ${k}k tokens`;
});
const how = `How to use these notes: read this index, then only the file you need (the sizes are rough tokens, bytes / 4). A new pass writes its own file \`app/notes/<pass id>-<slug>.md\` starting with a \`## \` heading, and adds its line here (or run \`node scripts/split-notes.mjs\` from \`app/\`, which rebuilds this list from the folder, keeping the order and adding new files at the end). Don't add to \`app/NOTES.md\`; it only points here. If a merge brings \`## \` sections back into it, run the script again.`;
fs.writeFileSync(indexFile, `${START}\n${keptIntro ?? '# Build notes'}\n${END}\n\n${how}\n\n${rows.join('\n')}\n`);
if (sections.length || !fs.existsSync(notesFile) || !/notes\/README\.md/.test(text)) {
  fs.writeFileSync(notesFile, `# Build notes\n\nThe build notes are split into one file per section: start at [notes/README.md](notes/README.md).\nNew notes go in their own file there, not in this one.\n`);
}
console.log(`${sections.length} sections split; ${final.length} files indexed in ${path.relative(process.cwd(), indexFile)}`);
