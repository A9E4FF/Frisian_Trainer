// Engine worker: rún (Scan 3.1 based) compiled to WebAssembly, search one position per message.
let ex, mem, out = '';
const gunzip = async buf => new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
const cstr = s => { const b = new TextEncoder().encode(s); const p = ex.scan_alloc(b.length + 1); const m = new Uint8Array(mem.buffer); m.set(b, p); m[p + b.length] = 0; return p; };

async function init(wasmGz, netGz) {
  const wasm = await gunzip(wasmGz), net = await gunzip(netGz);
  const wasi = {
    fd_write(fd, iov, cnt, np) {
      const dv = new DataView(mem.buffer); let w = 0;
      for (let i = 0; i < cnt; i++) {
        const p = dv.getUint32(iov + i * 8, true), l = dv.getUint32(iov + i * 8 + 4, true);
        if (fd === 1) out += new TextDecoder().decode(new Uint8Array(mem.buffer, p, l));
        w += l;
      }
      dv.setUint32(np, w, true); return 0;
    },
    clock_time_get(id, pr, tp) { new DataView(mem.buffer).setBigUint64(tp, BigInt(Math.round(performance.now() * 1e6)), true); return 0; },
    random_get(p, n) { crypto.getRandomValues(new Uint8Array(mem.buffer, p, n)); return 0; },
    args_sizes_get(a, b) { const dv = new DataView(mem.buffer); dv.setUint32(a, 0, true); dv.setUint32(b, 0, true); return 0; },
    environ_sizes_get(a, b) { const dv = new DataView(mem.buffer); dv.setUint32(a, 0, true); dv.setUint32(b, 0, true); return 0; },
    proc_exit(c) { throw new Error('engine exit ' + c); },
  };
  const imports = {wasi_snapshot_preview1: new Proxy(wasi, {get: (t, n) => t[n] || (() => 52)})};
  const {instance} = await WebAssembly.instantiate(wasm, imports);
  ex = instance.exports; mem = ex.memory;
  if (ex._initialize) ex._initialize();
  const p = ex.scan_alloc(net.length);
  new Uint8Array(mem.buffer, p, net.length).set(net);
  ex.scan_init(p, net.length, 21);
}

function search(pos, moves, depth) {
  out = '';
  const rc = ex.scan_go(cstr(pos), cstr(moves.join(' ')), depth);
  if (rc) throw new Error('engine rejected the position (' + rc + ')');
  let score = null, pv = [], move = null;
  for (const line of out.split('\n')) {
    if (line.startsWith('info')) {
      const s = /score=(-?[\d.]+)/.exec(line); if (s) score = parseFloat(s[1]);
      const v = /pv="([^"]*)"/.exec(line); if (v) pv = v[1].split(' ');
    } else if (line.startsWith('done')) { const m = /move=(\S+)/.exec(line); if (m) move = m[1]; }
  }
  return {move, score, pv};
}

onmessage = async e => {
  const d = e.data;
  try {
    if (d.cmd === 'init') { await init(d.wasm, d.net); postMessage({id: d.id, ok: true}); }
    else postMessage({id: d.id, result: search(d.pos, d.moves, d.depth)});
  } catch (err) { postMessage({id: d.id, error: String(err.message || err)}); }
};
