// The naturalist: reads one pet's event log and writes field notes on what it learned and why.
// Run with: npm run naturalist -- --seed 4 --dry-run
// Needs Node 23.6 or newer (it runs the TypeScript files directly).
//
// Two steps:
//   1. Digest (plain code, src/naturalist/digest.ts): the raw events become a readable timeline.
//   2. Notes (a language model): the timeline goes to a model that writes the notes and must quote
//      a timeline line for every claim. The quotes are then checked against the timeline, in code.
//
// The model sits beside the pet and only reads. Nothing here changes the pet or its brain.
//
// Where the log comes from:
//   --seed N [--minutes M]   a session this script plays itself, with the scripted player (default: seed 4, 4 minutes)
//   --events file.json       a log from somewhere else: a JSON array of events, or { "events": [...] }
//
// How the model is called (--via):
//   auto     (default) the API if ANTHROPIC_API_KEY is set, otherwise the same as --dry-run
//   api      the Anthropic API, key read from the environment. Billed to that key. Needs the SDK: npm i -D @anthropic-ai/sdk
//   claude   the `claude` command-line tool if it is installed, on your Claude Code login (the API key is not passed on)
//   none     same as --dry-run
//   --dry-run prints the digest and the exact prompt and calls nothing.
//
// Other flags: --model NAME (default: the small one), --out notes.md, --save-events log.json

import { createSim, run, step } from '../src/core/sim.ts';
import { handFeed, teachNameByTap, teachNoun, teachVerbByPat, ticks } from '../src/core/testkit.ts';
import type { Command, SimEvent } from '../src/core/types.ts';
import { CLASSES, DRIVES, VERBS } from '../src/core/types.ts';
import type { Digest } from '../src/naturalist/digest.ts';
import { checkReceipts, digest, formatDigest, parseEventLog } from '../src/naturalist/digest.ts';
import { SYSTEM_PROMPT, printablePrompt, userPrompt } from '../src/naturalist/prompt.ts';
import { childProcess, fs, os, path, proc } from './naturalist/node.ts';

const API_MODEL = 'claude-haiku-5-5';
const CLI_MODEL = 'haiku';

// ---------------------------------------------------------------------------------------------
// Arguments

interface Options {
  seed: number;
  minutes: number;
  events: string | null;
  dryRun: boolean;
  via: 'auto' | 'api' | 'claude' | 'none';
  model: string | null;
  out: string | null;
  saveEvents: string | null;
}

function parseArgs(argv: string[]): Options {
  const o: Options = { seed: 4, minutes: 4, events: null, dryRun: false, via: 'auto', model: null, out: null, saveEvents: null };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    const value = (): string => {
      const v = argv[++i];
      if (v === undefined) throw new Error(`${flag} needs a value.`);
      return v;
    };
    if (flag === '--dry-run') o.dryRun = true;
    else if (flag === '--seed') o.seed = Number(value());
    else if (flag === '--minutes') o.minutes = Number(value());
    else if (flag === '--events') o.events = value();
    else if (flag === '--model') o.model = value();
    else if (flag === '--out') o.out = value();
    else if (flag === '--save-events') o.saveEvents = value();
    else if (flag === '--via') {
      const v = value();
      if (v !== 'auto' && v !== 'api' && v !== 'claude' && v !== 'none') throw new Error('--via must be auto, api, claude or none.');
      o.via = v;
    } else throw new Error(`Unknown flag ${flag}. See the top of scripts/naturalist.ts for the list.`);
  }
  if (!Number.isFinite(o.seed)) throw new Error('--seed must be a number.');
  if (!Number.isFinite(o.minutes) || o.minutes <= 0 || o.minutes > 60) throw new Error('--minutes must be between 0 and 60.');
  return o;
}

// ---------------------------------------------------------------------------------------------
// A session it plays itself: teach a few words, feed it, scold it once, then look after it.
// Everything goes through the scripted player, which only does what a person could do.

function playSession(seed: number, minutes: number): SimEvent[] {
  const s = createSim(seed);
  const events: SimEvent[] = [];
  const keep = (more: readonly SimEvent[]): void => {
    for (const e of more) events.push(e);
  };
  const end = ticks(minutes * 60);

  keep(run(s, ticks(10))); // watch it for a moment first
  keep(teachNoun(s, 'food', 'apple', { pat: true }).events);
  keep(teachVerbByPat(s, 'eat', 'eat').events);
  keep(teachNoun(s, 'ball', 'ball', { pat: true }).events);
  keep(teachNameByTap(s, 'spot').events);
  handFeed(s, events);

  // The rest of the time: tell it to eat when it is plainly hungry, and scold it once, the first time it
  // does something daft (bites the ball, whacks the bed).
  const hunger = DRIVES.indexOf('hunger');
  const food = CLASSES.indexOf('food');
  let lastSpoke = -1000;
  let scolded = false;
  let scoldNow = false;
  while (s.tick < end) {
    const commands: Command[] = [];
    if (scoldNow) {
      commands.push({ type: 'scold' });
      scolded = true;
      scoldNow = false;
    }
    const eating = VERBS[s.critters[0].pet.action] === 'eat' && s.critters[0].pet.attention === food;
    const foodThere = s.objects.some((o) => o.cls === food && o.present);
    if (!eating && foodThere && s.critters[0].chem.drives[hunger] > 0.6 && s.tick - lastSpoke > ticks(5)) {
      commands.push({ type: 'say', text: 'eat apple' });
      lastSpoke = s.tick;
    }
    const happened = step(s, commands);
    keep(happened);
    if (!scolded && happened.some((e) => e.type === 'effect' && /yuck|ow\)/.test(e.note))) scoldNow = true;
  }
  return events;
}

// ---------------------------------------------------------------------------------------------
// Calling the model

/** Find a `claude` command-line tool new enough to take a system prompt. Returns its path, or null. */
function findClaude(): string | null {
  for (const candidate of ['claude', path.join(os.homedir(), '.local', 'bin', 'claude')]) {
    const help = childProcess.spawnSync(candidate, ['--help'], { encoding: 'utf8', timeout: 20_000 });
    if (!help.error && help.status === 0 && help.stdout.includes('--system-prompt')) return candidate;
  }
  return null;
}

/** The API path. The key never appears in this repo: the SDK reads it from the environment. */
async function notesFromApi(user: string, model: string): Promise<string> {
  // The SDK is looked up by name at run time so the project still type-checks and runs without it.
  const sdkName = '@anthropic-ai/sdk';
  let Anthropic;
  try {
    Anthropic = (await import(sdkName)).default;
  } catch {
    throw new Error('The API path needs the Anthropic SDK. In app/, run: npm i -D @anthropic-ai/sdk   (or use --via claude, or --dry-run)');
  }
  const client = new Anthropic();
  try {
    const response = await client.messages.create({
      model,
      max_tokens: 16000,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: user }],
    });
    if (response.stop_reason === 'refusal') throw new Error('The model declined to write the notes.');
    if (response.stop_reason === 'max_tokens') throw new Error('The notes were cut off (max_tokens).');
    const text: string = response.content
      .filter((b: { type: string }) => b.type === 'text')
      .map((b: { text: string }) => b.text)
      .join('');
    const u = response.usage;
    console.error(`(api: ${model}, ${u.input_tokens} tokens in, ${u.output_tokens} out)`);
    return text.trim();
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) throw new Error('The API key in ANTHROPIC_API_KEY was not accepted.');
    if (error instanceof Anthropic.NotFoundError) throw new Error(`The API does not know the model "${model}". Try --model with another name.`);
    if (error instanceof Anthropic.RateLimitError) throw new Error('Rate limited by the API. Try again in a minute.');
    if (error instanceof Anthropic.APIError) {
      const apiError = error as { status?: number; message?: string };
      throw new Error(`API error ${apiError.status}: ${apiError.message}`);
    }
    throw error;
  }
}

/**
 * The `claude` command-line path: one print-mode call with no tools, no project settings, no hooks and
 * no saved session, run from a temporary folder. The API key is left out of its environment so it runs on
 * the Claude Code login instead of billing the key.
 */
function notesFromClaude(command: string, user: string, model: string): string {
  const env = { ...proc.env };
  delete env.ANTHROPIC_API_KEY;
  const args = [
    '-p',
    '--model', model,
    '--system-prompt', SYSTEM_PROMPT,
    '--tools', '',
    '--setting-sources', '',
    '--strict-mcp-config',
    '--disable-slash-commands',
    '--no-session-persistence',
  ];
  const result = childProcess.spawnSync(command, args, {
    input: user,
    encoding: 'utf8',
    env,
    cwd: os.tmpdir(),
    timeout: 180_000,
    maxBuffer: 8 * 1024 * 1024,
  });
  if (result.error) throw new Error(`Could not run ${command}: ${result.error.message}`);
  if (result.status !== 0) throw new Error(`${command} exited with ${result.status}: ${(result.stderr || result.stdout).trim().slice(0, 400)}`);
  return result.stdout.trim();
}

// ---------------------------------------------------------------------------------------------

function receiptReport(notes: string, d: Digest): string {
  const check = checkReceipts(notes, d);
  if (check.quoted === 0) return 'Receipt check: the notes quote no timeline lines. Treat every claim as unbacked.';
  const out: string[] = [];
  if (check.missing.length === 0) out.push(`Receipt check: all ${check.quoted} quoted lines are in the timeline.`);
  else {
    out.push(`Receipt check: ${check.missing.length} of ${check.quoted} quoted lines are NOT in the timeline. Do not trust the claims above them:`);
    for (const q of check.missing) out.push(`  ? ${q}`);
  }
  if (check.unbacked.length > 0) {
    out.push(`${check.unbacked.length} paragraph(s) have no quoted line to back them. Read these as the model's opinion, not as findings:`);
    for (const p of check.unbacked) out.push(`  ? ${p}`);
  }
  out.push('The check confirms each quote is real. It does not confirm that the quote proves the claim: that part is still for a person to read.');
  return out.join('\n');
}

function write(file: string, text: string): void {
  const full = path.resolve(file);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, text.endsWith('\n') ? text : `${text}\n`);
  console.error(`(wrote ${file})`);
}

async function main(): Promise<void> {
  const o = parseArgs(proc.argv.slice(2));

  let events: SimEvent[];
  let label: string;
  if (o.events) {
    events = parseEventLog(JSON.parse(fs.readFileSync(o.events, 'utf8')));
    label = `from the file ${o.events}`;
  } else {
    events = playSession(o.seed, o.minutes);
    label = `pet with seed ${o.seed}, ${o.minutes} minutes with a scripted player`;
  }
  if (o.saveEvents) write(o.saveEvents, JSON.stringify({ label, events }));

  const d = digest(events);
  const user = userPrompt(d, label);

  // Decide how to call the model, if at all.
  let via = o.dryRun ? 'none' : o.via;
  if (via === 'auto') via = proc.env.ANTHROPIC_API_KEY ? 'api' : 'none';
  const claude = via === 'claude' ? findClaude() : null;
  if (via === 'claude' && !claude) {
    console.error('No `claude` command-line tool that takes a system prompt was found. Showing the dry run instead.');
    via = 'none';
  }

  if (via === 'none') {
    console.log(`DIGEST (${label})\n`);
    console.log(formatDigest(d));
    console.log('\n\nPROMPT (exactly what the model would be sent; nothing was called)\n');
    console.log(printablePrompt(d, label));
    if (!o.dryRun && o.via === 'auto') {
      console.error('\nNo ANTHROPIC_API_KEY in the environment, so nothing was called. Use --via claude to use the claude tool if you have it.');
    }
    if (o.out) write(o.out, `${formatDigest(d)}\n`);
    return;
  }

  const model = o.model ?? (via === 'api' ? API_MODEL : CLI_MODEL);
  console.error(`(asking ${model} through ${via === 'api' ? 'the API' : `the ${claude} tool`} for field notes on ${d.lines.length} timeline lines)`);
  const notes = via === 'api' ? await notesFromApi(user, model) : notesFromClaude(claude as string, user, model);
  const report = receiptReport(notes, d);

  console.log(notes);
  console.log(`\n---\n${report}`);
  if (o.out) {
    write(o.out, [`# Field notes: ${label}`, '', `_Model: ${model}, called through ${via === 'api' ? 'the API' : 'the claude tool'}._`, '', notes, '', '---', report, '', '## The timeline the notes were written from', '', '```', formatDigest(d), '```'].join('\n'));
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  proc.exitCode = 1;
});
