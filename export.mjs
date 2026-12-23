#!/usr/bin/env node
// Offline frame exporter. Requires Node.js 22, playwright-core and Chrome or Edge.
import { constants as fsFlags } from 'node:fs';
import { copyFile, link, lstat, mkdir, open, opendir, readFile, unlink, writeFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

import { resolve as select } from './modes.js';
import { normalizePose, snapshotTrack } from './recording.js';

const RATE = 48000;
const STRIDE = 4; // Stereo PCM16
const usage = `Usage   node export.mjs [options]
  --html FILE       Local HTML file (default INFALL.html next to this script)
  --browser PATH    Browser executable (default Chrome, then Edge)
  --out DIR         Output folder (default ./frames). Completed files are skipped.
  --mode ID         classic-astro, classic-cinema, 10rs-astro (default), 10rs-cinema,
                    34rs-astro, 34rs-cinema, kerr-10rs-astro, kerr-10rs-cinema,
                    kerr-34rs-astro, kerr-34rs-cinema, kerr-eva, orbit-lab or custom-eva. Alias --modeId.
  --orbit FILE      Saved flight or preset JSON (alias of --replay)
  --projection sphere   Equirectangular sky in the current camera frame, use 2:1
  --replay FILE     Orbit Lab, Custom Flight or EVA JSON. A partial recording
                    ends at its saved time. Omit to use the director's flight.
  --quaternion Q    Kerr camera x,y,z,w in transported coordinates, e.g. 0,0,0,1
  --track FILE      Kerr camera recording saved in the player, or JSON keys
                    [{time,quaternion}]. Use in place of --quaternion.
  --reduce-motion   Reduce camera motion and sway in Kerr shots
  --pass NAME       Kerr beauty (default), skyMask, direction, redshift,
                    diskOnly, steps, grid, vacuum or sheet
  --tile-size PX    Force native Kerr tiles up to this size
  --view NAME       Legacy Classic preset, astronaut or original, if no mode is set
  --hold            Include the silent black hold after a proper-time shot
  --start N         First frame, inclusive (default 0)
  --end N           Last frame boundary, exclusive (default end of shot)
  --fps N           Frames per second (default 60, legacy --view 24)
  --width PX        Width in pixels (default 3840)
  --height PX       Height in pixels (default 2160)
  --samples N       Samples per frame, 1 to 128 (default 16)
  --wav             Also save the full soundtrack. --end 0 exports audio only.
  --wav-range       Save sound for the selected frame interval (implies --wav).
  --audio-start N   First stereo sample frame, inclusive (implies --wav)
  --audio-end N     End stereo sample frame, exclusive (implies --wav)
  --estimate        Print duration, frame count and byte budget without exporting
  --timeout S       Seconds per startup step, frame or audio block (default 300)
  --help, -h        Show this help

Example   node export.mjs --mode 10rs-astro --out preview --width 1280 --height 720 --samples 2 --end 5 --wav-range`;

// Avoid crossing a sample boundary due to decimal frame-rate rounding.
function ceilGrid(value) {
  const nearest = Math.round(value);
  return Math.abs(value - nearest) <= Math.abs(value) * Number.EPSILON * 2 ? nearest : Math.ceil(value);
}

async function options() {
  const string = { type: 'string' };
  const { values: args } = parseArgs({ options: {
    html: string, browser: string, out: string, start: string, end: string, fps: string,
    width: string, height: string, samples: string, timeout: string, view: string,
    mode: string, modeId: string, 'audio-start': string, 'audio-end': string,
    quaternion: string, track: string, replay: string, orbit: string, pass: string, projection: string, 'tile-size': string, 'reduce-motion': {type:'boolean'},
    'wav-range': { type: 'boolean' }, hold: { type: 'boolean' }, estimate: { type: 'boolean' },
    wav: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
  } });
  if (args.help) return null;
  if (args.mode !== undefined && args.modeId !== undefined && args.mode !== args.modeId) {
    throw new Error('--mode and --modeId specify different modes. Supply a single mode ID.');
  }
  const inputPath = args.orbit ?? args.replay;
  const replay = inputPath !== undefined ? JSON.parse(await readFile(resolve(inputPath),'utf8')) : undefined;
  const id = args.mode ?? args.modeId ?? replay?.modeId ?? (replay ? replay.orbit?'orbit-lab':'kerr-eva' : undefined);
  if (replay !== undefined && (!['orbit-lab','custom-eva','kerr-eva'].includes(id) || !replay || typeof replay !== 'object' || Array.isArray(replay)
      || (replay.modeId && replay.modeId !== id))) throw new Error('Choose a valid mission or orbit JSON file.');
  const mode = select({ modeId: id, view: args.view, replay });
  const { modeId, view } = mode;
  const duration = replay?.complete===false && Number.isFinite(replay.elapsed)
    ? Math.min(mode.duration,Math.max(0,replay.elapsed)) : mode.duration + (args.hold ? mode.endHold : 0);
  const wav = args.wav || args['wav-range'] || args['audio-start'] != null || args['audio-end'] != null;
  function numeric(key, fallback, min, max = Number.MAX_SAFE_INTEGER, fractional = false) {
    const raw = args[key] ?? String(fallback);
    const n = Number(raw);
    if (!raw.trim() || !Number.isFinite(n) || (!fractional && !Number.isSafeInteger(n)) || n < min || n > max) {
      const range = max === Number.MAX_SAFE_INTEGER ? `of at least ${min}` : `from ${min} to ${max}`;
      throw new Error(`--${key} must be ${fractional ? 'a number' : 'an integer'} ${range}.`);
    }
    return n;
  }
  const fps = numeric('fps', id === undefined && args.view !== undefined ? 24 : 60, 0.001, 1000, true);
  const total = ceilGrid(duration * fps);
  const start = numeric('start', 0, 0, total);
  const end = numeric('end', total, 0, total);
  if (start > end || (start === end && !wav)) {
    throw new Error('--start must be less than --end. Use --end 0 --wav for audio only.');
  }
  const length = Math.ceil(duration * RATE);
  const index = i => Math.min(length, ceilGrid(i * RATE / fps));
  const first = numeric('audio-start', args['wav-range'] ? index(start) : 0, 0, length);
  const last = numeric('audio-end', args['wav-range'] ? index(end) : length, 0, length);
  if (wav && last <= first) {
    throw new Error('Empty audio range. Choose --audio-start < --audio-end or a nonempty --wav-range frame interval.');
  }
  const width = numeric('width', 3840, 1), height = numeric('height', 2160, 1);
  if (width * height > 35e6) throw new Error('Frame dimensions exceed the studio limit of 35,000,000 pixels.');
  const camera = {};
  if(replay){
    camera.replayDigest=createHash('sha256').update(JSON.stringify(replay)).digest('hex');
    if(replay.reduceMotion===true)camera.reduceMotion=true;
  }
  let track;
  if (args.quaternion !== undefined && args.track !== undefined) throw new Error('Choose --track or --quaternion.');
  if (args.track !== undefined) {
    const input = JSON.parse(await readFile(resolve(args.track), 'utf8'));
    if (input.modeId && input.modeId !== modeId) throw new Error('Camera recording is for '+input.modeId+', not '+modeId+'.');
    if (input.reduceMotion === true) camera.reduceMotion = true;
    track = snapshotTrack(input.track ?? input);
    camera.trackDigest = createHash('sha256').update(JSON.stringify(track)).digest('hex');
  }
  if (args.quaternion !== undefined)
    camera.quaternion = normalizePose(args.quaternion.split(',').map(part=>part.trim()?Number(part):NaN));
  if (args['reduce-motion']) camera.reduceMotion = true;
  if (args.pass !== undefined && args.pass !== 'beauty') {
    if (!['skyMask','direction','redshift','diskOnly','steps','grid','vacuum','sheet'].includes(args.pass))
      throw new Error('Unknown Kerr pass '+args.pass+'.');
    camera.pass = args.pass;
  }
  if (args['tile-size'] !== undefined) camera.tileSize = numeric('tile-size',4096,1);
  if (Object.keys(camera).length && !mode.lab && mode.metric !== 'kerr') throw new Error('Kerr camera and diagnostic options require a Kerr mode.');
  return {
    estimate: args.estimate, first, last, duration, track, replay,
    html: args.html ? resolve(args.html) : join(import.meta.dirname, 'INFALL.html'),
    browser: args.browser && resolve(args.browser), out: resolve(args.out ?? 'frames'),
    start, end, wav, timeout: numeric('timeout', 300, 0.1, 2147483, true) * 1000,
    render: {
      modeId, view, fps, width, height, projection:args.projection, ...camera,
      samples: numeric('samples', 16, 1, 128), format: 'png',
    },
  };
}

// Only publish finished files. A second exporter cannot overwrite a completed file.
async function publishPart(temp, file) {
  try {
    await link(temp, file);
  } catch (err) {
    if (!['ENOSYS', 'ENOTSUP', 'EPERM', 'EINVAL'].includes(err.code)) throw err;
    await copyFile(temp, file, fsFlags.COPYFILE_EXCL); // Volumes without hard links.
  }
}

async function publish(file, data) {
  const temp = file + '.' + randomUUID() + '.part';
  try {
    await writeFile(temp, data, { flag: 'wx' });
    await publishPart(temp, file);
  } finally {
    await unlink(temp).catch(() => {});
  }
}

async function prepare({ html, out, render, duration }) {
  const source = await readFile(html);
  const sha256 = createHash('sha256').update(source).digest('hex');
  const manifest = JSON.stringify({ version: 3, sha256, duration, ...render }, null, 2) + '\n';
  const name = 'infall-settings.json';
  const file = join(out, name);
  await mkdir(out, { recursive: true });
  const existing = await readFile(file, 'utf8').catch(err => {
    if (err.code !== 'ENOENT') throw err;
  });
  if (existing === undefined) {
    // No large directory listing when resuming hundreds of thousands of files.
    for await (const entry of await opendir(out)) {
      throw new Error(`The folder ${out} contains ${entry.name} but has no ${name}. Choose an empty --out folder.`);
    }
    await publish(file, manifest);
  } else if (existing !== manifest) {
    throw new Error(`The HTML file, mode, duration or render settings differ from ${file}. Restore the previous settings or choose a new --out folder.`);
  }
}

function waveHeader(count) {
  const header = Buffer.alloc(44), bytes = count * STRIDE;
  header.write('RIFF');
  header.writeUInt32LE(bytes + 36, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(2, 22);
  header.writeUInt32LE(RATE, 24);
  header.writeUInt32LE(RATE * STRIDE, 28);
  header.writeUInt16LE(STRIDE, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(bytes, 40);
  return header;
}

const pngStart = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
const pngEnd = Buffer.from('0000000049454e44ae426082', 'hex');
function valid(head, tail, size, render) {
  if (render.format === 'wav') return size === 44 + render.count * STRIDE && head.equals(waveHeader(render.count));
  return size > 56 && head.subarray(0, 16).equals(pngStart) && tail.equals(pngEnd)
    && head.readUInt32BE(16) === render.width && head.readUInt32BE(20) === render.height;
}

// On resume, inspect the header and trailer without re-reading gigabytes of image data.
async function completed(file, render) {
  const fd = await open(file, 'r').catch(err => {
    if (err.code !== 'ENOENT') throw err;
  });
  if (!fd) return false;
  try {
    const { size } = await fd.stat();
    const head = Buffer.alloc(44), tail = Buffer.alloc(12);
    await fd.read(head, 0, head.length, 0);
    await fd.read(tail, 0, tail.length, Math.max(0, size - tail.length));
    if (!valid(head, tail, size, render)) {
      throw new Error(`The existing file ${file} has an invalid format or size. Move it aside and rerun the command to resume.`);
    }
    return true;
  } finally {
    await fd.close();
  }
}

async function launch(path, signal, timeout) {
  const { chromium } = await import('playwright-core').catch(err => {
    throw new Error(`Could not load playwright-core. Install it in the script directory.\n${err.message}`);
  });
  const failures = [];
  for (const browser of path ? [{ executablePath: path }] : [{ channel: 'chrome' }, { channel: 'msedge' }]) {
    signal.throwIfAborted();
    try {
      return await chromium.launch({
        ...browser, args: ['--enable-gpu', '--enable-webgl'], headless: true, timeout,
        handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false,
      });
    } catch (err) {
      failures.push(err.message.split('\n')[0]);
    }
  }
  throw new Error('Could not start a browser. Use --browser to specify a Chrome or Edge executable.\n' + failures.join('\n'));
}

async function openStudio(browser, { html, timeout, render, track, replay }) {
  const page = await browser.newPage();
  page.on('pageerror', err => console.error('Page error', err.message));
  page.on('console', msg => { if (msg.type() === 'error') console.error('Browser console', msg.text().slice(0, 2000)); });
  const url = pathToFileURL(html);
  url.hash = 'studio';
  await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout });
  await page.waitForFunction(() => {
    if (document.body.dataset.state === 'failed') {
      throw new Error(document.getElementById('status')?.textContent || 'Studio initialization failed.');
    }
    return window.studio?.ready === true;
  }, undefined, { timeout, polling: 100 })
    .catch(err => { throw new Error(`The page did not signal window.studio.ready. Check the HTML file and WebGL2 support.\n${err.message}`); });
  // A dual-view build can silently treat a new mode as its Classic counterpart.
  const modes = await page.evaluate(() => window.studio.modes?.());
  const expected = select({...render,replay});
  if (modes || expected.clock !== 'classic') {
    const m = replay ? await page.evaluate(r=>{
      window.infallReplay=r;
      return window.studio.state(0,r.modeId??(r.orbit?'orbit-lab':'kerr-eva'),r);
    },replay) : modes?.find(entry => entry.modeId === render.modeId);
    if (!m || m.view !== render.view || Math.abs(m.duration - expected.duration) > 1e-7) {
      throw new Error(`The selected HTML file does not match the local settings for ${render.modeId}. Check --html.`);
    }
  }
  // Send keys just once. Subsequent frames only need an immutable local
  // track reference. The content digest participates in resume validation.
  if (track) await page.evaluate(keys=>{ window.infallTrack = window.studio.track(keys); },track);
  return page;
}

async function renderBytes(page, params, timeout) {
  let timer;
  try {
    const url = await Promise.race([
      page.evaluate(p => {
        if (window.infallReplay) p.replay = window.infallReplay;
        if (p.format === 'pcm') return window.studio.pcm(p);
        if (p.format === 'wav') return window.studio.wav(p);
        if (p.trackDigest) {
          delete p.trackDigest;
          p.track = window.infallTrack;
        }
        return window.studio.frame(p);
      }, params),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`Timed out after ${timeout / 1000} seconds. Increase --timeout to allow more time.`)), timeout);
      }),
    ]);
    const comma = typeof url === 'string' ? url.indexOf(',') : -1;
    if (comma < 0 || !/^data:[^,]*;base64$/i.test(url.slice(0, comma))) {
      throw new Error('The page did not return a Base64 data URL.');
    }
    return Buffer.from(url.slice(comma + 1), 'base64');
  } finally {
    clearTimeout(timer);
  }
}

async function capture(page, file, params, timeout) {
  try {
    const bytes = await renderBytes(page, params, timeout);
    if (!valid(bytes.subarray(0, 44), bytes.subarray(-12), bytes.length, params)) {
      throw new Error(params.format === 'wav' ? 'The WAV file is incomplete.' : 'The PNG file is incomplete or has unexpected dimensions.');
    }
    await publish(file, bytes);
  } catch (err) {
    throw new Error(`Failed to export ${file}.\n${err.message}`);
  }
}

async function writeAt(fd, bytes, position) {
  let offset = 0;
  while (offset < bytes.length) {
    const { bytesWritten } = await fd.write(bytes, offset, bytes.length - offset, position + offset);
    if (!bytesWritten) throw new Error('Could not advance the PCM checkpoint. Check free disk space.');
    offset += bytesWritten;
  }
}

// The mode and exact sample interval are in the filename. Keep completed PCM
// on disk and overwrite just the incomplete stereo sample after an interruption.
async function streamScore(page, file, cfg, signal) {
  const { first, last, render: { modeId }, timeout } = cfg;
  const part = file + '.part', count = last - first;
  const header = waveHeader(count);
  let fd;
  try {
    try {
      fd = await open(part, 'wx+');
    } catch (err) {
      if (err.code !== 'EEXIST') throw err;
      const stats = await lstat(part);
      if (!stats.isFile() || stats.nlink !== 1) throw new Error('Refusing to write through a linked checkpoint.');
      fd = await open(part, 'r+');
    }
    const { size } = await fd.stat();
    const head = Buffer.alloc(Math.min(44, size));
    if (size) await fd.read(head, 0, head.length, 0);
    if (!head.equals(header.subarray(0, head.length)) || size > 44 + count * STRIDE) {
      throw new Error('Invalid checkpoint header or length. Move the .part file aside and retry.');
    }
    if (size < 44) await writeAt(fd, header, 0);
    let done = Math.floor(Math.max(0, size - 44) / STRIDE);
    if (done) console.log(`Resuming PCM at ${done}/${count} stereo samples.`);
    while (done < count) {
      signal.throwIfAborted();
      const n = Math.min(RATE * 12, count - done);
      const block = await renderBytes(page, {
        modeId, format: 'pcm', startSample: first + done, count: n,
      }, timeout);
      signal.throwIfAborted();
      if (block.length !== n * STRIDE) throw new Error(`Incomplete PCM block at sample ${first + done}.`);
      await writeAt(fd, block, 44 + done * STRIDE);
      done += n;
      console.log(`PCM ${done}/${count} stereo samples.`);
    }
    if ((await fd.stat()).size !== 44 + count * STRIDE) throw new Error('Unexpected PCM file length.');
    await fd.sync();
  } catch (err) {
    throw new Error(`Failed to export ${part}.\n${err.message}`);
  } finally {
    await fd?.close();
  }
  signal.throwIfAborted();
  await publishPart(part, file);
  await unlink(part);
}

async function main(cfg) {
  const { out, start, end, wav, render, timeout } = cfg;
  const { view, modeId, fps, width, height, samples } = render;
  const frames = end - start;
  const rawRGBA = width * height * 4 * frames;
  const wavBytes = wav ? (cfg.last - cfg.first) * STRIDE + 44 : 0;
  console.log(modeId, JSON.stringify({
    seconds: cfg.duration, frames, rawRGBA, wavBytes, fps,
    rangeSeconds: Math.max(0, Math.min(cfg.duration, end / fps) - start / fps),
    audioRange: wav ? [cfg.first, cfg.last] : undefined,
  }));
  if (cfg.estimate) return;
  let browser, page;
  const controller = new AbortController();
  const { signal } = controller;
  function stop() {
    controller.abort(new Error('Interrupted. Completed files are safe. Rerun the command to resume.'));
    process.exitCode = 130;
    void browser?.close().catch(() => {});
  }
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(s, stop);
  try {
    await prepare(cfg);
    console.log(`${view} · ${width}×${height} · ${fps} fps · ${samples} sample${samples === 1 ? '' : 's'} per frame · frames [${start}, ${end})\n${out}`);
    let written = 0, skipped = 0;
    const count = end - start + Number(!!wav);
    for (let index = 0; index < count; index++) {
      signal.throwIfAborted();
      const i = start + index;
      const audio = i === end;
      const suffix = audio ? `pcm_${cfg.first}-${cfg.last}.wav` : `frame_${String(i).padStart(6, '0')}.png`;
      const name = `INFALL-${modeId}-${suffix}`;
      const file = join(out, name);
      const params = audio
        ? { format: 'wav', view, modeId, startSample: cfg.first, count: cfg.last - cfg.first }
        : { time: i / fps, ...render };
      if (await completed(file, params)) {
        skipped++;
        if (skipped % 1000 === 0) console.log(`[${index + 1}/${count}] Verified ${skipped} existing files.`);
        continue;
      }
      if (!page) {
        browser = await launch(cfg.browser, signal, timeout);
        signal.throwIfAborted();
        page = await openStudio(browser, cfg);
      }
      const t = performance.now();
      if (audio && !modeId.startsWith('classic-')) await streamScore(page, file, cfg, signal);
      else await capture(page, file, params, timeout);
      written++;
      console.log(`[${index + 1}/${count}] ${name} · ${((performance.now() - t) / 1000).toFixed(2)} s`);
    }
    signal.throwIfAborted();
    console.log(`Done. Files written ${written} · Files skipped ${skipped}.`);
  } catch (err) {
    throw signal.reason ?? err;
  } finally {
    await browser?.close().catch(() => {});
  }
}

try {
  const cfg = await options();
  if (cfg) await main(cfg);
  else console.log(usage);
} catch (err) {
  console.error(err.message);
  process.exitCode ??= 1;
}
