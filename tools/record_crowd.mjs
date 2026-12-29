// Records the crowd's Bengali calls with Sarvam AI's text to speech and packs them into src/core/cheer.data.js.
//
//   node tools/record_crowd.mjs          asks for a Sarvam API key, records what is missing, packs
//   node tools/record_crowd.mjs --pack   only packs what is in tools/voices
//
// The key is typed out of sight, used for this run only and never written anywhere. Nothing but the phrases below is sent.
// Clips are files called <phrase>-<voice>.mp3 (or .wav, .m4a, .ogg), phrase counting from 0 in src/core/cheer.phrases.js.
// Recordings of real people can be put there too.

import { execFileSync } from 'node:child_process';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { PHRASES } from '../src/core/cheer.phrases.js';

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const VOICES = at('./voices/');
const OUT = at('../src/core/cheer.data.js');
const local = process.argv.find((a) => a.startsWith('--server=http://localhost:'))?.slice(9); // a stand-in, for tests
const URL_ = local || 'https://api.sarvam.ai/text-to-speech';
const V3 = ['rehan', 'roopa', 'suhani', 'shubh', 'ishita', 'kabir', 'shreya', 'sumit', 'pooja', 'aayan'];
const nap = (ms) => new Promise((r) => setTimeout(r, ms));

/** Reads a line without showing it. */
function secret(question) {
  const { stdin, stdout } = process;
  if (!stdin.isTTY) throw new Error('Run this in a terminal, or set SARVAM_API_KEY.');
  stdout.write(question);
  return new Promise((done) => {
    let line = '';
    stdin.setRawMode(true);
    stdin.setEncoding('utf8');
    stdin.resume();
    const read = (keys) => {
      for (const k of keys.replace(/\x1b\[\??[0-9;]*[~a-zA-Z]/g, '')) {
        if (k === '\x03') process.exit(1);
        else if (k === '\r' || k === '\n') {
          stdin.off('data', read);
          stdin.setRawMode(false);
          stdin.pause();
          stdout.write('\n');
          return done(line.trim());
        } else if (k === '\b' || k === '\x7f') line = line.slice(0, -1);
        else line += k;
      }
    };
    stdin.on('data', read);
  });
}

async function ask(key, body) {
  for (let tries = 0; ; tries++) {
    const res = await fetch(URL_, {
      method: 'POST',
      headers: { 'api-subscription-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ language_code: 'bn-IN', output_audio_codec: 'mp3', speech_sample_rate: 24000, ...body }),
    });
    if (res.ok) return { audio: (await res.json()).audios?.[0] };
    const said = (await res.text()).slice(0, 9000);
    if (res.status === 401 || res.status === 403) throw new Error('Sarvam did not accept this key. Check it at https://indus.sarvam.ai/key-management');
    if (res.status === 402) throw new Error('The Sarvam account has no credit left. Run this again after topping up: finished clips are kept.');
    if ((res.status === 429 || res.status >= 500) && tries < 5) {
      await nap(4000 * (tries + 1));
      continue;
    }
    return { status: res.status, said };
  }
}

async function record() {
  const key = process.env.SARVAM_API_KEY || (await secret('Paste your Sarvam API key and press Enter (it stays hidden): '));
  if (!key) throw new Error('No key given.');
  // Which voices the newest model has for Bengali: an unknown name is refused with the full list, free of charge.
  const { said = '' } = await ask(key, { text: PHRASES[0], model: 'bulbul:v4-flash', speaker: 'nobody' });
  const v4 = [...new Set(said.match(/\b[a-z]+_bn_[a-z_]+\b/g) || [])];
  const cast = [...v4.map((speaker) => ({ speaker, model: 'bulbul:v4-flash' })), ...V3.map((speaker) => ({ speaker, model: 'bulbul:v3' }))];
  const have = new Set((await readdir(VOICES)).map((f) => f.replace(/\.\w+$/, '')));
  const jobs = PHRASES.flatMap((text, i) => cast.map((c) => ({ ...c, text, name: `${i}-${c.speaker}` }))).filter((j) => !have.has(j.name));
  const letters = jobs.reduce((n, j) => n + j.text.length, 0);
  console.log(`${cast.length} voices, ${jobs.length} clips to record, about ${letters} characters (roughly Rs ${Math.ceil((letters / 1000) * 3)}).`);
  let done = 0;
  for (const { name, ...job } of jobs) {
    const r = await ask(key, { ...job, temperature: 0.9, pace: 1.1, loudness: 1.6 });
    if (r.audio) await writeFile(`${VOICES}${name}.mp3`, Buffer.from(r.audio, 'base64'));
    else console.log(`\n${name} left out: ${r.status} ${(r.said || '').slice(0, 160)}`);
    process.stdout.write(`\r${++done} of ${jobs.length}`);
    if (!local) await nap(700);
  }
  console.log('');
}

/** Trims the silence and makes clips small and equally loud where ffmpeg is installed; otherwise they go in as they are. */
function squeeze(file) {
  const quiet = 'silenceremove=start_periods=1:start_threshold=-42dB';
  const chain = `${quiet},areverse,${quiet},areverse,loudnorm=I=-16:TP=-1.5:LRA=7`;
  try {
    return execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-af', chain, '-ac', '1', '-ar', '24000', '-b:a', '48k', '-map_metadata', '-1', '-f', 'mp3', 'pipe:1'], { maxBuffer: 1 << 26 });
  } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw e;
  }
}

async function pack() {
  const files = (await readdir(VOICES)).filter((f) => /^\d+-.+\.(mp3|wav|m4a|ogg)$/i.test(f)).sort();
  const lines = [];
  let bytes = 0;
  for (const f of files) {
    const phrase = parseInt(f, 10);
    if (phrase >= PHRASES.length) continue;
    const data = squeeze(VOICES + f) || (await readFile(VOICES + f));
    if (data.length < 600) {
      console.log(`${f} is silent, left out`);
      continue;
    }
    bytes += data.length;
    lines.push(`  [${phrase}, ${JSON.stringify(f.replace(/^\d+-|\.\w+$/g, ''))}, '${data.toString('base64')}'],`);
  }
  if (!lines.length) throw new Error('There are no clips in tools/voices.');
  await writeFile(OUT, `// Made by tools/record_crowd.mjs. Do not edit by hand. Each is [phrase, voice, sound].\nexport const clips = [\n${lines.join('\n')}\n];\n`);
  console.log(`${lines.length} clips packed (${(bytes / 1024).toFixed(0)} KB). Now building the game.`);
  execFileSync(process.execPath, [at('./build.mjs')], { cwd: at('..'), stdio: 'inherit' });
}

try {
  await mkdir(VOICES, { recursive: true });
  if (!process.argv.includes('--pack')) await record();
  await pack();
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
