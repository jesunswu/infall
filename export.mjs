#!/usr/bin/env node
// Offline frame exporter. Requires Node.js 22, playwright-core and Chrome or Edge.
import { constants as fsFlags } from 'node:fs';
import { copyFile, link, mkdir, open, readFile, readdir, unlink, writeFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const duration = 80;
const usage = `Usage   node export.mjs [options]
  --html FILE       Local HTML file (default index.html next to this script)
  --browser PATH    Browser executable (default Chrome, then Edge)
  --out DIR         Output folder (default ./frames). Completed files are skipped.
  --view NAME       View for frames and audio, astronaut (default) or original
  --start N         First frame, inclusive (default 0)
  --end N           Last frame boundary, exclusive (default 80 seconds)
  --fps N           Frames per second (default 24)
  --width PX        Width in pixels (default 3840)
  --height PX       Height in pixels (default 2160)
  --samples N       Samples per frame, 1 to 64 (default 16)
  --wav             Save the full soundtrack.wav. Use --end 0 for audio only.
  --timeout S       Seconds to wait for startup, each frame or audio (default 300)
  --help, -h        Show this help

Example   node export.mjs --view original --out preview --width 1280 --height 720 --samples 2 --end 5`;

function options() {
  const string = { type: 'string' };
  const { values: args } = parseArgs({ options: {
    html: string, browser: string, out: string, start: string, end: string, fps: string,
    width: string, height: string, samples: string, timeout: string, view: string,
    wav: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
  } });
  if (args.help) return null;
  const view = args.view ?? 'astronaut';
  if (!['astronaut', 'original'].includes(view)) {
    throw new Error('--view must be astronaut or original.');
  }
  function numeric(key, fallback, min, max = Number.MAX_SAFE_INTEGER, fractional = false) {
    const raw = args[key] ?? String(fallback);
    const n = Number(raw);
    if (!raw.trim() || !Number.isFinite(n) || (!fractional && !Number.isSafeInteger(n)) || n < min || n > max) {
      const range = max === Number.MAX_SAFE_INTEGER ? `of at least ${min}` : `from ${min} to ${max}`;
      throw new Error(`--${key} must be ${fractional ? 'a number' : 'an integer'} ${range}.`);
    }
    return n;
  }
  const fps = numeric('fps', 24, 0.001, 1000, true);
  const total = Math.ceil(duration * fps);
  const start = numeric('start', 0, 0, total);
  const end = numeric('end', total, 0, total);
  if (start > end || (start === end && !args.wav)) {
    throw new Error('--start must be less than --end. Use --end 0 --wav for audio only.');
  }
  return {
    html: args.html ? resolve(args.html) : join(import.meta.dirname, 'index.html'),
    browser: args.browser && resolve(args.browser), out: resolve(args.out ?? 'frames'),
    start, end, wav: args.wav, timeout: numeric('timeout', 300, 0.1, 2147483, true) * 1000,
    render: {
      view, fps, width: numeric('width', 3840, 1), height: numeric('height', 2160, 1),
      samples: numeric('samples', 16, 1, 64), format: 'png',
    },
  };
}

// Publish only finished files. Neither a second exporter nor a stale file can be overwritten.
async function publish(file, data) {
  const temp = file + '.' + randomUUID() + '.part';
  try {
    await writeFile(temp, data, { flag: 'wx' });
    try {
      await link(temp, file);
    } catch (err) {
      if (!['ENOSYS', 'ENOTSUP', 'EPERM', 'EINVAL'].includes(err.code)) throw err;
      await copyFile(temp, file, fsFlags.COPYFILE_EXCL); // Volumes without hard links.
    }
  } finally {
    await unlink(temp).catch(() => {});
  }
}

async function prepare({ html, out, render }) {
  const source = await readFile(html);
  const sha256 = createHash('sha256').update(source).digest('hex');
  const manifest = JSON.stringify({ version: 2, sha256, duration, ...render }, null, 2) + '\n';
  const name = 'infall-settings.json';
  const file = join(out, name);
  await mkdir(out, { recursive: true });
  const names = await readdir(out);
  if (names.includes(name)) {
    if (await readFile(file, 'utf8') !== manifest) {
      throw new Error(`The HTML file, view or render settings differ from ${file}. Restore the previous settings or choose a new --out folder.`);
    }
  } else {
    if (names.length) throw new Error(`The folder ${out} contains files but has no ${name}. Choose an empty --out folder.`);
    await publish(file, manifest);
  }
}

const pngStart = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
const pngEnd = Buffer.from('0000000049454e44ae426082', 'hex');
function valid(head, tail, size, render) {
  if (render.format === 'wav') return size > 44 && head.toString('ascii', 0, 4) === 'RIFF'
    && head.toString('ascii', 8, 12) === 'WAVE' && head.readUInt32LE(4) + 8 === size;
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
    const head = Buffer.alloc(24), tail = Buffer.alloc(12);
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

async function launch(path, signal) {
  const { chromium } = await import('playwright-core').catch(err => {
    throw new Error(`Could not load playwright-core. Install it in the script directory.\n${err.message}`);
  });
  const failures = [];
  for (const browser of path ? [{ executablePath: path }] : [{ channel: 'chrome' }, { channel: 'msedge' }]) {
    signal.throwIfAborted();
    try {
      return await chromium.launch({
        ...browser, args: ['--enable-gpu', '--enable-webgl'], headless: true,
        handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false,
      });
    } catch (err) {
      failures.push(err.message.split('\n')[0]);
    }
  }
  throw new Error('Could not start a browser. Use --browser to specify a Chrome or Edge executable.\n' + failures.join('\n'));
}

async function openStudio(browser, { html, timeout }) {
  const page = await browser.newPage();
  page.on('pageerror', err => console.error('Page error', err.message));
  page.on('console', msg => { if (msg.type() === 'error') console.error('Browser console', msg.text().slice(0, 2000)); });
  const url = pathToFileURL(html);
  url.hash = 'studio';
  await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout });
  await page.waitForFunction(() => window.studio?.ready === true, undefined, { timeout, polling: 100 })
    .catch(err => { throw new Error(`The page did not signal window.studio.ready. Check the HTML file and WebGL2 support.\n${err.message}`); });
  return page;
}

async function capture(page, file, params, timeout) {
  let timer;
  try {
    const url = await Promise.race([
      page.evaluate(p => p.format === 'wav' ? window.studio.wav({ view: p.view }) : window.studio.frame(p), params),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`Timed out after ${timeout / 1000} seconds. Increase --timeout to allow more time.`)), timeout);
      }),
    ]);
    const comma = typeof url === 'string' ? url.indexOf(',') : -1;
    if (comma < 0 || !/^data:[^,]*;base64$/i.test(url.slice(0, comma))) {
      throw new Error('The page did not return a Base64 data URL.');
    }
    const bytes = Buffer.from(url.slice(comma + 1), 'base64');
    if (!valid(bytes.subarray(0, 24), bytes.subarray(-12), bytes.length, params)) {
      throw new Error(params.format === 'wav' ? 'The WAV file is incomplete.' : 'The PNG file is incomplete or has unexpected dimensions.');
    }
    await publish(file, bytes);
  } catch (err) {
    throw new Error(`Failed to export ${file}.\n${err.message}`);
  } finally {
    clearTimeout(timer);
  }
}

async function main(cfg) {
  const { out, start, end, wav, render, timeout } = cfg;
  const { view, fps, width, height, samples } = render;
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
    console.log(`${view} · ${width}×${height} · ${fps} fps · ${samples} samples per frame · frames [${start}, ${end})\n${out}`);
    let written = 0, skipped = 0;
    const count = end - start + Number(!!wav);
    for (let index = 0; index < count; index++) {
      signal.throwIfAborted();
      const i = start + index;
      const audio = i === end;
      const name = audio ? 'soundtrack.wav' : `frame_${String(i).padStart(6, '0')}.png`;
      const file = join(out, name);
      const params = audio ? { format: 'wav', view } : { time: i / fps, ...render };
      if (await completed(file, params)) {
        skipped++;
        continue;
      }
      if (!page) {
        browser = await launch(cfg.browser, signal);
        signal.throwIfAborted();
        page = await openStudio(browser, cfg);
      }
      const t = performance.now();
      await capture(page, file, params, timeout);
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
  const cfg = options();
  if (cfg) await main(cfg);
  else console.log(usage);
} catch (err) {
  console.error(err.message);
  process.exitCode ??= 1;
}
