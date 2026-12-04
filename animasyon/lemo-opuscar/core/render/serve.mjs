// Minimal static server (ES modules can't load over file://). Listens on 127.0.0.1 only; requests must fall inside the root (or the film folder mounted at /@film/).
import http from 'http'; import fs from 'fs'; import path from 'path';
import { KAFES } from './kafes.mjs';
// all text types declare UTF-8: if a page forgets <meta charset>, Chinese text still won't turn into mojibake
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.cjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.hdr': 'application/octet-stream', '.bin': 'application/octet-stream', '.gltf': 'model/gltf+json', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf',
  '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.txt': 'text/plain; charset=utf-8', '.map': 'application/json' };
// film projects outside the repo (in skill mode, in the user's own folder) are mounted under /@film/; /core/…, /styles/…, /node_modules/… still come from the repo root
const MOUNT = '/@film/'; let filmDir = null;
const CSP = [
  "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:", "font-src 'self' data:", "connect-src 'self'",
  "worker-src 'none'", "child-src 'none'", "frame-src 'none'", "object-src 'none'",
  "base-uri 'none'", "form-action 'none'",
].join('; ');
const STYLE_SUGGESTIONS = 'stil/oneriler.json';
// The episode template loads these alongside its top-level src modules and fonts.
const FILM_FILES = new Set([
  'index.html', 'sahne.html', 'kapak-sahne.html', 'script/lines.json', 'script/kanal.json', 'script/narration.json',
  'events.json', 'stil/secim.json', STYLE_SUGGESTIONS,
]);
function filmPathAllowed(relative, episodeDir) {
  if (relative === 'timeline.json') {
    // The PA scene needs song timing. Its canonical series file identifies the PA template.
    return fs.lstatSync(path.join(episodeDir, 'script/series.json'), { throwIfNoEntry: false })?.isFile() ?? false;
  }
  if (relative.split('/').some(part => part.startsWith('.'))) return false;
  return FILM_FILES.has(relative) || relative.startsWith('fonts/') ||
    (/^src\/[^/]+\.m?js$/.test(relative) && !relative.endsWith('.test.mjs'));
}

export function pageURL(root, port, dir, caged = KAFES, entry = 'index.html') {
  if (caged) return `http://127.0.0.1:${port}${MOUNT}${entry}`;
  const abs = path.resolve(dir), rel = path.relative(root, abs);
  if (rel.startsWith('..') || path.isAbsolute(rel)) { filmDir = abs; return `http://127.0.0.1:${port}${MOUNT}${entry}`; }
  return `http://127.0.0.1:${port}/${rel ? rel.split(path.sep).map(encodeURIComponent).join('/') + '/' : ''}${entry}`;
}
// URL path → file on disk; outside the root / decoding failure / contains NUL returns { status }
export function resolveRequest(root, url, episodeDir, caged = KAFES) {
  let u; try { u = decodeURIComponent(url.split('?')[0].split('#')[0]); } catch { return { status: 400 }; }
  if (u.includes('\0')) return { status: 400 };
  if (caged) return resolveCagedRequest(root, u, episodeDir);
  const mounted = episodeDir ?? filmDir;
  const [base, rest] = mounted && u.startsWith(MOUNT) ? [mounted, u.slice(MOUNT.length)] : [root, u];
  const p = path.resolve(base, '.' + path.sep + rest.replace(/^\/+/, ''));
  if (p !== base && !p.startsWith(base + path.sep)) return { status: 403 };
  return { path: p };
}
function resolveCagedRequest(root, url, episodeDir) {
  if (url.includes('\\') || url.split('/').includes('..')) return { status: 403 };
  // The episode template uses relative modules and assets. No style or npm package is needed.
  const prefix = url.startsWith('/core/') ? '/core/' : episodeDir && url.startsWith(MOUNT) ? MOUNT : null;
  if (!prefix) return { status: 404 };
  const relative = url.slice(prefix.length);
  try {
    if (prefix === MOUNT && !filmPathAllowed(relative, episodeDir)) return { status: 404 };
    const base = fs.realpathSync(prefix === MOUNT ? episodeDir : root);
    const mountRoot = prefix === MOUNT ? base : path.join(base, 'core');
    let requested = base;
    for (const part of (prefix === MOUNT ? relative : `core/${relative}`).split('/')) {
      if (!part || !fs.readdirSync(requested).includes(part)) return { status: 404 };
      requested = path.join(requested, part);
    }
    const file = fs.realpathSync(requested);
    if (!file.startsWith(mountRoot + path.sep)) return { status: 403 };
    if (file !== requested) return { status: 404 };
    if (prefix === MOUNT) {
      if (relative === STYLE_SUGGESTIONS) {
        return { path: file, styleSuggestions: true };
      }
    }
    return { path: file };
  } catch {
    return { status: 404 };
  }
}

function previewSuggestions(data) {
  const { oneriler } = JSON.parse(data);
  return JSON.stringify({ oneriler: oneriler.map(({ id, palet }) => ({
    id, palet: { zemin: palet.zemin, murekkep: palet.murekkep, vurgu: palet.vurgu },
  })) });
}

export function serve(root, port = 0, episodeDir, caged = KAFES) {
  return new Promise((res, reject) => {
    const s = http.createServer((q, r) => {
      if (caged) r.setHeader('Content-Security-Policy', CSP);
      const send = (code, body) => { r.writeHead(code, { 'Content-Type': 'text/plain' }); r.end(body); };
      try {
        if (caged) {
          if (q.headers.host !== `127.0.0.1:${s.address().port}`) return send(403, 'bad host');
          if (!q.url.startsWith('/')) return send(404, 'not found');   // never forward HTTP proxy requests
        } else if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(q.headers.host || '')) return send(403, 'bad host');   // blocks DNS rebinding
        const x = resolveRequest(root, q.url, episodeDir, caged);
        if (caged && x.status === 404) return send(404, 'not found');
        if (x.status) return send(x.status, x.status === 403 ? 'outside root' : 'bad request');
        fs.readFile(x.path, (e, d) => {
          if (e) return send(404, 'not found');
          if (x.styleSuggestions) {
            let body;
            try { body = previewSuggestions(d); }
            catch { return send(500, 'invalid style suggestions'); }
            r.writeHead(200, { 'Content-Type': T['.json'] });
            return r.end(body);
          }
          r.writeHead(200, { 'Content-Type': T[path.extname(x.path).toLowerCase()] || 'application/octet-stream' }); r.end(d);
        });
      } catch { send(400, 'bad request'); }
    });
    s.once('error', reject);
    if (caged) {
      s.on('connect', (_, socket) => socket.destroy());
      s.on('upgrade', (_, socket) => socket.destroy());
    }
    s.listen(port, '127.0.0.1', () => res({ server: s, port: s.address().port }));
  });
}
