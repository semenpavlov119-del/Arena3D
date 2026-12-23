import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, '..', '..');

const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.txt': 'text/plain; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.mp3': 'audio/mpeg',
    '.ogg': 'audio/ogg',
    '.glb': 'model/gltf-binary',
    '.fbx': 'application/octet-stream'
};

export function findChromeExecutable() {
    const candidates = [
        process.env.CHROME_PATH,
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
        '/usr/bin/google-chrome',
        '/usr/bin/chromium',
        '/usr/bin/chromium-browser'
    ].filter(Boolean);
    for (const candidate of candidates) {
        if (fs.existsSync(candidate)) return candidate;
    }
    throw new Error('Chrome/Edge executable not found. Set CHROME_PATH environment variable.');
}

function encodeWsFrame(opcode, payloadBuf) {
    const len = payloadBuf.length;
    let header;
    if (len < 126) {
        header = Buffer.alloc(2);
        header[0] = 0x80 | opcode;
        header[1] = len;
    } else if (len < 65536) {
        header = Buffer.alloc(4);
        header[0] = 0x80 | opcode;
        header[1] = 126;
        header.writeUInt16BE(len, 2);
    } else {
        header = Buffer.alloc(10);
        header[0] = 0x80 | opcode;
        header[1] = 127;
        header.writeBigUInt64BE(BigInt(len), 2);
    }
    return Buffer.concat([header, payloadBuf]);
}

function createWsPeer(socket) {
    let closed = false;
    let buffer = Buffer.alloc(0);
    const handlers = { message: [], close: [] };

    const peer = {
        get closed() { return closed; },
        on(event, fn) { handlers[event].push(fn); },
        sendJson(obj) {
            if (closed || socket.destroyed) return;
            socket.write(encodeWsFrame(0x1, Buffer.from(JSON.stringify(obj), 'utf8')));
        },
        close(code = 1000, reason = '') {
            if (closed) return;
            closed = true;
            if (!socket.destroyed) {
                const reasonBuf = Buffer.from(reason, 'utf8');
                const body = Buffer.alloc(2 + reasonBuf.length);
                body.writeUInt16BE(code, 0);
                reasonBuf.copy(body, 2);
                try { socket.end(encodeWsFrame(0x8, body)); } catch {}
            }
            for (const fn of handlers.close) fn();
        }
    };

    socket.on('data', chunk => {
        buffer = Buffer.concat([buffer, chunk]);
        while (buffer.length >= 2) {
            const first = buffer[0];
            const second = buffer[1];
            const opcode = first & 0x0f;
            const masked = (second & 0x80) !== 0;
            let len = second & 0x7f;
            let offset = 2;
            if (len === 126) {
                if (buffer.length < 4) return;
                len = buffer.readUInt16BE(2);
                offset = 4;
            } else if (len === 127) {
                if (buffer.length < 10) return;
                len = Number(buffer.readBigUInt64BE(2));
                offset = 10;
            }
            const maskLen = masked ? 4 : 0;
            if (buffer.length < offset + maskLen + len) return;
            let payload = buffer.subarray(offset + maskLen, offset + maskLen + len);
            if (masked) {
                const mask = buffer.subarray(offset, offset + 4);
                const unmasked = Buffer.allocUnsafe(len);
                for (let i = 0; i < len; i++) unmasked[i] = payload[i] ^ mask[i & 3];
                payload = unmasked;
            }
            buffer = buffer.subarray(offset + maskLen + len);
            if (opcode === 0x8) {
                peer.close(1000);
                return;
            }
            if (opcode === 0x9) {
                if (!socket.destroyed) socket.write(encodeWsFrame(0xA, payload));
                continue;
            }
            if (opcode === 0x1 || opcode === 0x2) {
                const text = payload.toString('utf8');
                for (const fn of handlers.message) fn(text);
            }
        }
    });

    socket.on('close', () => {
        if (!closed) {
            closed = true;
            for (const fn of handlers.close) fn();
        }
    });
    socket.on('error', () => peer.close(1011));
    return peer;
}

/**
 * Starts a local HTTP + WebSocket /multiplayer relay server matching arena_server.py.
 */
export async function startArenaServer() {
    const rooms = new Map();
    const sockets = new Set();

    const server = http.createServer(async (req, res) => {
        const reqUrl = new URL(req.url, 'http://127.0.0.1');
        let rel = decodeURIComponent(reqUrl.pathname.replace(/^\/+/, ''));
        if (!rel) rel = 'index.html';
        const parts = rel.split('/');
        if (parts.some(p => !p || p.startsWith('.') || p.includes('\\') || p.includes(':'))) {
            res.writeHead(404).end('Not found');
            return;
        }
        const resolved = path.resolve(REPO_ROOT, rel);
        if (!resolved.startsWith(REPO_ROOT + path.sep) && resolved !== REPO_ROOT) {
            res.writeHead(404).end('Not found');
            return;
        }
        try {
            const stat = await fsp.stat(resolved);
            if (!stat.isFile()) {
                res.writeHead(404).end('Not found');
                return;
            }
            const ext = path.extname(resolved).toLowerCase();
            res.writeHead(200, {
                'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
                'Cache-Control': 'no-store'
            });
            fs.createReadStream(resolved).pipe(res);
        } catch {
            res.writeHead(404).end('Not found');
        }
    });

    server.on('upgrade', (req, socket) => {
        const reqUrl = new URL(req.url, 'http://127.0.0.1');
        if (reqUrl.pathname !== '/multiplayer') {
            socket.destroy();
            return;
        }
        const key = req.headers['sec-websocket-key'];
        if (!key) {
            socket.destroy();
            return;
        }
        const accept = createHash('sha1')
            .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
            .digest('base64');
        socket.write(
            'HTTP/1.1 101 Switching Protocols\r\n' +
            'Upgrade: websocket\r\n' +
            'Connection: Upgrade\r\n' +
            `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
        );

        sockets.add(socket);
        const ws = createWsPeer(socket);
        let code = reqUrl.searchParams.get('join');
        let players;
        if (code === null) {
            do {
                code = randomBytes(4).toString('hex').toUpperCase();
            } while (rooms.has(code));
            players = [ws];
            rooms.set(code, players);
            ws.sendJson({ room: code });
        } else {
            players = rooms.get(code);
            if (!players || players.length !== 1) {
                ws.close(1008, 'unavailable');
                return;
            }
            players.push(ws);
            for (const p of players) p.sendJson({ paired: true });
        }

        ws.on('message', text => {
            if (players.length === 2) {
                const other = ws === players[0] ? players[1] : players[0];
                other.sendJson({ game: text });
            }
        });

        ws.on('close', () => {
            sockets.delete(socket);
            if (rooms.get(code) === players) rooms.delete(code);
            for (const other of players) {
                if (other !== ws && !other.closed) other.close(1000);
            }
        });
    });

    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;
    return {
        port,
        baseUrl: `http://127.0.0.1:${port}/`,
        async close() {
            for (const s of sockets) s.destroy();
            await new Promise(resolve => server.close(resolve));
        }
    };
}

class CdpClient {
    constructor(wsUrl) {
        this.ws = new WebSocket(wsUrl);
        this.nextId = 1;
        this.pending = new Map();
        this.eventListeners = new Map();
        this.ready = new Promise((resolve, reject) => {
            this.ws.addEventListener('open', resolve, { once: true });
            this.ws.addEventListener('error', reject, { once: true });
        });
        this.ws.addEventListener('message', event => {
            const msg = JSON.parse(event.data);
            if (msg.id !== undefined) {
                const entry = this.pending.get(msg.id);
                if (!entry) return;
                this.pending.delete(msg.id);
                if (msg.error) entry.reject(new Error(`${entry.method}: ${msg.error.message}`));
                else entry.resolve(msg.result);
            } else if (msg.method) {
                const list = this.eventListeners.get(msg.method);
                if (list) for (const fn of list) fn(msg.params);
            }
        });
    }

    on(method, fn) {
        let list = this.eventListeners.get(method);
        if (!list) {
            list = [];
            this.eventListeners.set(method, list);
        }
        list.push(fn);
    }

    off(method, fn) {
        const list = this.eventListeners.get(method);
        if (!list) return;
        const idx = list.indexOf(fn);
        if (idx !== -1) list.splice(idx, 1);
    }

    async send(method, params = {}) {
        await this.ready;
        const id = this.nextId++;
        return new Promise((resolve, reject) => {
            this.pending.set(id, { resolve, reject, method });
            this.ws.send(JSON.stringify({ id, method, params }));
        });
    }

    async close() {
        for (const entry of this.pending.values()) entry.reject(new Error('CDP closed'));
        this.pending.clear();
        if (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING) {
            const closed = new Promise(resolve => this.ws.addEventListener('close', resolve, { once: true }));
            this.ws.close();
            await Promise.race([closed, new Promise(r => setTimeout(r, 500))]);
        }
    }
}

export async function launchBrowser() {
    const exe = findChromeExecutable();
    const userDataDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'arena3d-test-'));
    const chrome = spawn(exe, [
        '--headless=new',
        '--no-sandbox',
        '--disable-gpu-sandbox',
        '--enable-webgl',
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
        '--autoplay-policy=no-user-gesture-required',
        '--mute-audio',
        '--disable-background-timer-throttling',
        '--disable-renderer-backgrounding',
        '--remote-debugging-port=0',
        `--user-data-dir=${userDataDir}`,
        'about:blank'
    ], { stdio: ['ignore', 'pipe', 'pipe'] });

    const debugBaseUrl = await new Promise((resolve, reject) => {
        let stderr = '';
        const timer = setTimeout(() => reject(new Error(`Chrome launch timeout. stderr: ${stderr}`)), 15000);
        chrome.stderr.on('data', chunk => {
            stderr += chunk.toString();
            const match = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
            if (match) {
                clearTimeout(timer);
                const u = new URL(match[1]);
                resolve({ wsUrl: match[1], httpOrigin: `http://${u.host}` });
            }
        });
        chrome.once('exit', code => {
            clearTimeout(timer);
            reject(new Error(`Chrome exited early with code ${code}: ${stderr}`));
        });
    });

    const browserCdp = new CdpClient(debugBaseUrl.wsUrl);
    await browserCdp.ready;
    const pages = [];
    const contextIds = [];

    async function newPage({ viewport = { width: 1100, height: 750 }, isolatedContext = false } = {}) {
        let browserContextId;
        if (isolatedContext) {
            const ctx = await browserCdp.send('Target.createBrowserContext', { disposeOnDetach: true });
            browserContextId = ctx.browserContextId;
            contextIds.push(browserContextId);
        }
        const { targetId } = await browserCdp.send('Target.createTarget', {
            url: 'about:blank',
            ...(browserContextId ? { browserContextId } : {})
        });
        const targets = await (await fetch(`${debugBaseUrl.httpOrigin}/json/list`)).json();
        const target = targets.find(t => t.id === targetId);
        if (!target) throw new Error(`Target ${targetId} not found in /json/list`);

        const cdp = new CdpClient(target.webSocketDebuggerUrl);
        await cdp.ready;
        await cdp.send('Page.enable');
        await cdp.send('Runtime.enable');
        await cdp.send('Log.enable');
        await cdp.send('Emulation.setDeviceMetricsOverride', {
            width: viewport.width,
            height: viewport.height,
            deviceScaleFactor: 1,
            mobile: false
        });

        const pageErrors = [];
        const shaderErrors = [];
        cdp.on('Runtime.exceptionThrown', params => {
            const d = params.exceptionDetails;
            const text = d.exception?.description || d.text || 'Uncaught exception';
            pageErrors.push(text);
        });
        cdp.on('Runtime.consoleAPICalled', params => {
            const text = params.args.map(a => a.value ?? a.description ?? '').join(' ');
            if (text.includes('Shader Error') || text.includes('THREE.WebGLProgram')) {
                shaderErrors.push(text);
            }
        });

        const page = {
            targetId,
            pageErrors,
            shaderErrors,
            async goto(url, { waitUntil = 'domcontentloaded' } = {}) {
                const event = waitUntil === 'load' ? 'Page.loadEventFired' : 'Page.domContentEventFired';
                const loaded = new Promise(resolve => {
                    const listener = () => {
                        cdp.off(event, listener);
                        resolve();
                    };
                    cdp.on(event, listener);
                });
                await cdp.send('Page.navigate', { url });
                await loaded;
            },
            async reload({ waitUntil = 'domcontentloaded' } = {}) {
                const event = waitUntil === 'load' ? 'Page.loadEventFired' : 'Page.domContentEventFired';
                const loaded = new Promise(resolve => {
                    const listener = () => {
                        cdp.off(event, listener);
                        resolve();
                    };
                    cdp.on(event, listener);
                });
                await cdp.send('Page.reload', { ignoreCache: true });
                await loaded;
            },
            async evalInPage(fnOrExpr, arg) {
                let expression;
                if (typeof fnOrExpr === 'function') {
                    const serializedArg = arg === undefined ? 'undefined' : JSON.stringify(arg);
                    expression = `(${fnOrExpr.toString()})(${serializedArg})`;
                } else {
                    expression = String(fnOrExpr);
                }
                const res = await cdp.send('Runtime.evaluate', {
                    expression,
                    awaitPromise: true,
                    returnByValue: true
                });
                if (res.exceptionDetails) {
                    const msg = res.exceptionDetails.exception?.description || res.exceptionDetails.text || 'Evaluation failed';
                    throw new Error(`Page eval error: ${msg}`);
                }
                return res.result?.value;
            },
            async waitFor(fnOrExpr, timeoutMs = 15000, arg) {
                const start = Date.now();
                while (Date.now() - start < timeoutMs) {
                    const ok = await page.evalInPage(fnOrExpr, arg).catch(() => false);
                    if (ok) return ok;
                    await new Promise(r => setTimeout(r, 40));
                }
                throw new Error(`waitFor timed out after ${timeoutMs}ms: ${String(fnOrExpr).slice(0, 160)}`);
            },
            async wait(ms) {
                await new Promise(r => setTimeout(r, ms));
            },
            async setViewport(width, height) {
                await cdp.send('Emulation.setDeviceMetricsOverride', {
                    width,
                    height,
                    deviceScaleFactor: 1,
                    mobile: width < 600
                });
            },
            async clickSelector(selector) {
                const box = await page.evalInPage(sel => {
                    const el = document.querySelector(sel);
                    if (!el) return null;
                    el.scrollIntoView({ block: 'center', inline: 'center' });
                    const r = el.getBoundingClientRect();
                    return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
                }, selector);
                assert.ok(box && box.w > 0 && box.h > 0, `Element not clickable: ${selector}`);
                for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
                    await cdp.send('Input.dispatchMouseEvent', {
                        type,
                        x: box.x,
                        y: box.y,
                        button: type === 'mouseMoved' ? 'none' : 'left',
                        clickCount: type === 'mouseMoved' ? 0 : 1
                    });
                }
            },
            async hoverSelector(selector) {
                const box = await page.evalInPage(sel => {
                    const el = document.querySelector(sel);
                    if (!el) return null;
                    const r = el.getBoundingClientRect();
                    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
                }, selector);
                assert.ok(box, `Element not found for hover: ${selector}`);
                await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: box.x, y: box.y });
            },
            async pressKey(code, key = code) {
                const keyMap = {
                    Escape: { key: 'Escape', keyCode: 27 },
                    Enter: { key: 'Enter', keyCode: 13 },
                    Space: { key: ' ', keyCode: 32 },
                    KeyV: { key: 'v', keyCode: 86 },
                    ArrowRight: { key: 'ArrowRight', keyCode: 39 },
                    ArrowLeft: { key: 'ArrowLeft', keyCode: 37 }
                };
                const info = keyMap[code] || { key, keyCode: 0 };
                for (const type of ['rawKeyDown', 'keyUp']) {
                    await cdp.send('Input.dispatchKeyEvent', {
                        type,
                        code,
                        key: info.key,
                        windowsVirtualKeyCode: info.keyCode,
                        nativeVirtualKeyCode: info.keyCode
                    });
                }
            },
            clearErrors() {
                pageErrors.length = 0;
                shaderErrors.length = 0;
            },
            assertNoErrors() {
                assert.deepEqual(pageErrors, [], `Unexpected page errors: ${pageErrors.join(' | ')}`);
                assert.deepEqual(shaderErrors, [], `Unexpected shader errors: ${shaderErrors.join(' | ')}`);
            },
            async close() {
                await cdp.close();
                await browserCdp.send('Target.closeTarget', { targetId }).catch(() => {});
            }
        };
        pages.push(page);
        return page;
    }

    return {
        newPage,
        async close() {
            for (const page of pages) await page.close().catch(() => {});
            for (const browserContextId of contextIds) {
                await browserCdp.send('Target.disposeBrowserContext', { browserContextId }).catch(() => {});
            }
            await browserCdp.close().catch(() => {});
            chrome.kill();
            await new Promise(resolve => {
                chrome.once('exit', resolve);
                setTimeout(resolve, 1000);
            });
            await fsp.rm(userDataDir, { recursive: true, force: true }).catch(() => {});
        }
    };
}

export async function waitForGameReady(page, { removeSplash = true } = {}) {
    await page.waitFor(() =>
        typeof operationCopy !== 'undefined' &&
        typeof EnemyAI !== 'undefined' &&
        typeof campaignStory !== 'undefined' &&
        typeof levelData !== 'undefined' &&
        levelData !== null &&
        typeof player1 !== 'undefined' &&
        Boolean(player1.feedbackLayer) &&
        document.getElementById('campaign-select')?.options.length > 0 &&
        !document.getElementById('main-menu')?.classList.contains('menu-hidden'),
        35000
    );
    if (removeSplash) {
        await page.evalInPage(() => {
            document.getElementById('splash-screen')?.remove();
            window.captureGamePointer = () => {};
        });
    }
}
