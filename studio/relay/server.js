#!/usr/bin/env node
/*
 * Town Studio relay
 *
 * Browsers can't send RTMP, so this small program does it for them.
 * The studio page sends its live video over a WebSocket, and ffmpeg
 * pushes it to YouTube, Twitch or any RTMP server, to several at once.
 *
 * It also serves the studio page at http://localhost:8090 so the page
 * runs on a secure "localhost" address where cameras and screen capture work.
 *
 * Settings (environment variables):
 *   PORT          port to listen on (default 8090)
 *   HOST          address to listen on (default 127.0.0.1, this computer only)
 *   FFMPEG        path to ffmpeg (default "ffmpeg" from PATH)
 *   ALLOW_ORIGIN  extra web page origins allowed to stream through the relay,
 *                 comma separated, e.g. https://you.github.io
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn, execFile } = require('child_process');
const { WebSocketServer } = require('ws');

const PORT = +process.env.PORT || 8090;
const HOST = process.env.HOST || '127.0.0.1';
const FFMPEG = process.env.FFMPEG || 'ffmpeg';
const ROOT = path.resolve(__dirname, '..', '..');
const EXTRA = (process.env.ALLOW_ORIGIN || '').split(',').map(s => s.trim()).filter(Boolean);
const PRESETS = new Set(['ultrafast', 'superfast', 'veryfast', 'faster', 'fast', 'medium']);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.mp4': 'video/mp4', '.webm': 'video/webm', '.woff2': 'font/woff2' };

let ffmpegVersion = '';
execFile(FFMPEG, ['-version'], (err, out) => {
  if (err) { console.warn(`\n  ffmpeg was not found ("${FFMPEG}"). Install it, or set FFMPEG to its full path.\n`); return; }
  ffmpegVersion = (String(out).match(/ffmpeg version (\S+)/) || [])[1] || 'unknown';
  console.log(`  ffmpeg ${ffmpegVersion} found.`);
});

/* ---------- static files: the studio and the game ---------- */
const server = http.createServer((req, res) => {
  let p;
  try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
  if (p === '/') { res.writeHead(302, { Location: '/studio/' }).end(); return; }
  if (p.endsWith('/')) p += 'index.html';
  const file = path.join(ROOT, p);
  const rel = path.relative(ROOT, file);
  if (rel.startsWith('..') || path.isAbsolute(rel) || rel.split(path.sep).some(s => s.startsWith('.') || s === 'node_modules')) { res.writeHead(404).end('Not found'); return; }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) {
      if (!err && st.isDirectory()) { res.writeHead(302, { Location: p + '/' }).end(); return; }
      res.writeHead(404).end('Not found'); return;
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': 'no-cache' });
    fs.createReadStream(file).pipe(res);
  });
});

/* ---------- who may stream through us ---------- */
function okOrigin(origin) {
  if (!origin) return true; // not a web page (e.g. a script on this computer)
  if (EXTRA.includes(origin)) return true;
  try {
    const u = new URL(origin);
    return ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
  } catch { return false; }
}

const wss = new WebSocketServer({
  server,
  path: '/ingest',
  maxPayload: 64 * 1024 * 1024,
  verifyClient: ({ origin }, cb) => okOrigin(origin) ? cb(true) : (console.warn(`  Refused a connection from ${origin}. Add it to ALLOW_ORIGIN to allow it.`), cb(false, 403, 'Origin not allowed')),
});

const num = (v, lo, hi, d) => { v = Number(v); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : d; };

function checkTargets(list) {
  if (!Array.isArray(list) || !list.length) throw new Error('No platforms to stream to.');
  if (list.length > 6) throw new Error('At most 6 platforms at once.');
  return list.map(t => {
    const name = String(t.name || 'RTMP').slice(0, 40);
    const base = String(t.url || '').trim();
    const key = String(t.key || '').trim();
    if (!/^rtmps?:\/\/[^\s|[\]\\]+$/i.test(base)) throw new Error(`${name}: the server must start with rtmp:// or rtmps://`);
    if (/[\s|[\]\\]/.test(key)) throw new Error(`${name}: the stream key has characters that are not allowed.`);
    return { name, url: key ? base.replace(/\/+$/, '') + '/' + key : base, key };
  });
}

wss.on('connection', (ws, req) => {
  let ff = null, keys = [], stopping = false, countIn = () => {};
  const send = m => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); };
  const hide = s => keys.reduce((a, k) => k ? a.split(k).join('****') : a, String(s));
  console.log(`  Studio connected (${req.headers.origin || 'no origin'}).`);

  ws.on('message', (data, isBinary) => {
    if (isBinary) {
      if (ff && ff.stdin.writable) { ff.stdin.write(data); countIn(data.length); }
      return;
    }
    let m; try { m = JSON.parse(String(data)); } catch { return; }
    if (m.type === 'hello') { send({ type: 'hello', ffmpeg: ffmpegVersion }); return; }
    if (m.type === 'stop') { stopping = true; ff?.stdin.end(); return; }
    if (m.type !== 'start' || ff) return;

    let targets;
    try { targets = checkTargets(m.targets); } catch (e) { send({ type: 'error', text: e.message }); return; }
    if (!ffmpegVersion) { send({ type: 'error', text: `ffmpeg was not found on the computer running the relay. Install ffmpeg, then restart the relay.` }); return; }
    keys = targets.map(t => t.key);
    const fps = num(m.fps, 10, 60, 30), vbr = num(m.vbr, 300, 50000, 6000), abr = num(m.abr, 64, 320, 160);
    const preset = PRESETS.has(m.preset) ? m.preset : 'veryfast';
    const copy = m.mode === 'copy';

    const args = ['-hide_banner', '-loglevel', 'error', '-stats', '-stats_period', '1',
      '-thread_queue_size', '1024', '-i', 'pipe:0', '-map', '0:v:0', '-map', '0:a:0?'];
    if (copy) args.push('-c:v', 'copy');
    else args.push('-c:v', 'libx264', '-preset', preset, '-tune', 'zerolatency', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
      '-b:v', `${vbr}k`, '-maxrate', `${vbr}k`, '-bufsize', `${vbr * 2}k`,
      '-r', String(fps), '-g', String(fps * 2), '-keyint_min', String(fps * 2), '-sc_threshold', '0');
    args.push('-c:a', 'aac', '-b:a', `${abr}k`, '-ar', '48000', '-ac', '2');
    if (targets.length === 1) args.push('-f', 'flv', targets[0].url);
    else args.push('-flags', '+global_header', '-f', 'tee', targets.map(t => `[f=flv:onfail=ignore]${t.url}`).join('|'));

    console.log(`  Going live to ${targets.map(t => t.name).join(', ')} (${copy ? 'browser H.264' : `x264 ${preset}`}, ${vbr} kbps, ${fps} fps).`);
    try { ff = spawn(FFMPEG, args, { stdio: ['pipe', 'ignore', 'pipe'] }); }
    catch (e) { send({ type: 'error', text: 'Could not start ffmpeg: ' + e.message }); return; }
    ff.stdin.on('error', () => {});
    ff.on('error', e => send({ type: 'error', text: 'Could not start ffmpeg: ' + e.message }));

    let lastErr = '', buf = '', lastT = null, lastNow = 0, speedAvg = 1, inBytes = 0, inKbps = 0;
    const meter = setInterval(() => { inKbps = Math.round(inBytes * 8 / 1000); inBytes = 0; }, 1000);
    ff.on('close', () => clearInterval(meter));
    countIn = n => { inBytes += n; };
    ff.stderr.on('data', d => {
      buf += d;
      const parts = buf.split(/[\r\n]+/);
      buf = parts.pop();
      for (const line of parts) {
        if (!line.trim()) continue;
        if (/\btime=/.test(line) && /\b(speed|bitrate)=/.test(line)) {
          const g = k => (line.match(new RegExp(k + '=\\s*([\\d.]+)')) || [])[1];
          const now = Date.now(), t = timeSec(line);
          if (t != null && lastT != null && now > lastNow) speedAvg = (t - lastT) / ((now - lastNow) / 1000);
          if (t != null) { lastT = t; lastNow = now; }
          send({ type: 'stats', fps: g('fps') ? Math.round(+g('fps')) : null, kbps: g('bitrate') ? +g('bitrate') : inKbps, speed: g('speed') ? +g('speed') : +speedAvg.toFixed(2), drop: +g('drop') || 0 });
          continue;
        }
        if (stopping && /ended prematurely|Error during demuxing|Error retrieving a packet/.test(line)) continue;
        const clean = hide(line);
        lastErr = clean;
        console.warn('  ffmpeg: ' + clean);
        const bad = targets.find(t => line.includes(t.url) || (t.key && line.includes(t.key)));
        if (bad) send({ type: 'target', name: bad.name, status: 'failed' });
        send({ type: 'log', text: clean });
      }
    });
    ff.on('close', code => {
      console.log(`  Stream ended${code ? ` (ffmpeg exit ${code})` : ''}.`);
      ff = null;
      send({ type: 'ended', code, text: stopping || !code ? '' : friendly(lastErr) });
      ws.close();
    });
    send({ type: 'ready' });
  });

  ws.on('close', () => {
    if (ff) {
      ff.stdin.end();
      const p = ff;
      setTimeout(() => { if (p.exitCode === null) p.kill('SIGKILL'); }, 5000);
    }
    console.log('  Studio disconnected.');
  });
});

const timeSec = l => { const m = l.match(/time=\s*(\d+):(\d+):([\d.]+)/); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : null; };

function friendly(e) {
  if (!e) return 'ffmpeg stopped.';
  if (/Connection refused|Connection timed out|Cannot open connection|Network is unreachable|Failed to resolve/i.test(e)) return 'Could not reach the streaming server. Check the server address and your internet.';
  if (/Input\/output error|Broken pipe|End of file|Connection reset/i.test(e)) return 'The streaming server closed the connection. Check the stream key, and that only one program is streaming with it.';
  if (/Unknown encoder|libx264/i.test(e)) return 'This ffmpeg has no x264. Install a full ffmpeg build, or choose "Browser encodes H.264".';
  return e;
}

server.listen(PORT, HOST, () => {
  const url = `http://${HOST === '0.0.0.0' || HOST === '127.0.0.1' ? 'localhost' : HOST}:${PORT}`;
  console.log(`\n  Town Studio relay is running.\n  Open ${url} in Chrome or Edge.\n  Press Ctrl+C to stop.\n`);
});
server.on('error', e => {
  if (e.code === 'EADDRINUSE') console.error(`\n  Port ${PORT} is already in use. Is the relay already running? Or set PORT to another number.\n`);
  else console.error(e);
  process.exit(1);
});
