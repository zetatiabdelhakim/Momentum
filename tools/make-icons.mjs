// Renders icons/icon.svg to the PNG app icons using a headless Chrome or Edge.
// Usage: node tools/make-icons.mjs   (set BROWSER=/path/to/chrome to choose the browser)
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(import.meta.dirname, '..');
const svg = readFileSync(join(root, 'icons/icon.svg'), 'utf8');

// Maskable icons are cropped by the OS: fill the whole square and shrink the mark into the safe zone.
const maskable = svg
  .replace(/<rect id="tile-shape"([^>]*)rx="114"/, '<rect id="tile-shape"$1rx="0"')
  .replace(/<rect x="1.5"[^>]*\/>/, '')
  .replace('<g id="mark"', '<g id="mark" transform="translate(256 256) scale(0.86) translate(-256 -256)"');

const outputs = [
  { file: 'icon-192.png', size: 192, source: svg },
  { file: 'icon-512.png', size: 512, source: svg },
  { file: 'icon-maskable-512.png', size: 512, source: maskable },
];

const candidates = [
  process.env.BROWSER,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);
const browser = candidates.find((path) => existsSync(path));
if (!browser) throw new Error('No Chrome/Edge found. Set BROWSER=/path/to/browser.');

const work = mkdtempSync(join(tmpdir(), 'momentum-icons-'));

for (const { file, size, source } of outputs) {
  const page = join(work, `${file}.html`);
  writeFileSync(page, `<!doctype html><style>html,body{margin:0;background:transparent;overflow:hidden}
    svg{display:block;width:${size}px;height:${size}px}</style>${source}`);
  execFileSync(browser, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
    '--default-background-color=00000000', `--window-size=${size},${size}`,
    `--user-data-dir=${join(work, 'profile')}`,
    `--screenshot=${join(root, 'icons', file)}`, pathToFileURL(page).href,
  ], { stdio: 'ignore' });
  console.log(`icons/${file}  ${size}×${size}`);
}
