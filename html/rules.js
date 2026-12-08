// Frisian draughts on the 10 x 10 board: a port of rules/frisian_ref.py (checked against it, see test_rules.js)
const N = 10, MAN = 1000, KING = 1999;
const DIAG = [[-1,-1],[-1,1],[1,-1],[1,1]], ORTH = [[-2,0],[2,0],[0,-2],[0,2]], STEPS = DIAG.concat(ORTH);
const W = 'w', B = 'b';
const other = s => s === W ? B : W;
const key = (r, c) => r * 16 + c;                 // board key
const rowOf = k => k >> 4, colOf = k => k & 15;
const inside = (r, c) => r >= 0 && r < N && c >= 0 && c < N && (r + c) % 2 === 1;
const numOf = k => rowOf(k) * 5 + (colOf(k) >> 1) + 1;
const keyOf = n => { const i = n - 1, r = Math.floor(i / 5); return key(r, 2 * (i % 5) + (r % 2 === 0 ? 1 : 0)); };

class Pos {
  constructor(board, side, streak) {
    this.board = board;                          // Map key -> 'wm' | 'wk' | 'bm' | 'bk'
    this.side = side;
    this.streak = streak || {w: null, b: null};  // {sq, n}
  }
  hasMen(side) { for (const v of this.board.values()) if (v[0] === side && v[1] === 'm') return true; return false; }
}

function captureSequences(pos) {
  const out = new Map();
  for (const [start, piece] of pos.board) {
    if (piece[0] !== pos.side) continue;
    const king = piece[1] === 'k';
    const work = new Map(pos.board); work.delete(start);
    rec(pos, king, start, start, work, [], 0, 0, out);
  }
  return [...out.values()];
}

function rec(pos, king, start, at, work, taken, value, ncap, out) {
  let found = false;
  const ar = rowOf(at), ac = colOf(at);
  for (const [dr, dc] of STEPS) {
    if (king) {
      let r = ar + dr, c = ac + dc;
      while (inside(r, c) && !work.has(key(r, c))) { r += dr; c += dc; }
      if (!inside(r, c)) continue;
      const over = key(r, c), pc = work.get(over);
      if (pc[0] === pos.side || taken.includes(over)) continue;
      const v = value + (pc[1] === 'k' ? KING : MAN);
      let lr = r + dr, lc = c + dc;
      while (inside(lr, lc) && !work.has(key(lr, lc))) {
        found = true;
        rec(pos, true, start, key(lr, lc), work, taken.concat(over), v, ncap + 1, out);
        lr += dr; lc += dc;
      }
    } else {
      const or = ar + dr, oc = ac + dc, lr = ar + 2 * dr, lc = ac + 2 * dc;
      if (!inside(or, oc) || !inside(lr, lc)) continue;
      const over = key(or, oc), pc = work.get(over);
      if (!pc || pc[0] === pos.side || taken.includes(over) || work.has(key(lr, lc))) continue;
      found = true;
      rec(pos, false, start, key(lr, lc), work, taken.concat(over), value + (pc[1] === 'k' ? KING : MAN), ncap + 1, out);
    }
  }
  if (!found && ncap > 0) {
    const t = taken.slice().sort((a, b) => a - b);
    out.set(`${value}|${king}|${start}|${at}|${t}`, {value, king, start, end: at, taken: t});
  }
}

function legalCaptures(pos) {
  const seqs = captureSequences(pos);
  if (!seqs.length) return [];
  const best = Math.max(...seqs.map(s => s.value));
  let b = seqs.filter(s => s.value === best);
  if (b.some(s => s.king)) b = b.filter(s => s.king);
  const seen = new Set(), moves = [];
  for (const s of b) {
    const k = `${s.start}|${s.end}|${s.taken}`;
    if (!seen.has(k)) { seen.add(k); moves.push([s.start, s.end, s.taken]); }
  }
  return moves.sort((x, y) => numOf(x[0]) - numOf(y[0]) || numOf(x[1]) - numOf(y[1]) || cmpArr(x[2].map(numOf).sort((a, b) => a - b), y[2].map(numOf).sort((a, b) => a - b)));
}
const cmpArr = (a, b) => { for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] - b[i]; return a.length - b.length; };

function quietMoves(pos) {
  const moves = [], side = pos.side, fwd = side === W ? -1 : 1;
  for (const [p, piece] of pos.board) {
    if (piece[0] !== side) continue;
    const r = rowOf(p), c = colOf(p);
    if (piece[1] === 'm') {
      for (const dc of [-1, 1]) if (inside(r + fwd, c + dc) && !pos.board.has(key(r + fwd, c + dc))) moves.push([p, key(r + fwd, c + dc), []]);
    } else {
      const st = pos.streak[side];
      if (st && st.sq === p && st.n >= 3 && pos.hasMen(side)) continue;
      for (const [dr, dc] of DIAG) {
        let rr = r + dr, cc = c + dc;
        while (inside(rr, cc) && !pos.board.has(key(rr, cc))) { moves.push([p, key(rr, cc), []]); rr += dr; cc += dc; }
      }
    }
  }
  return moves.sort((x, y) => numOf(x[0]) - numOf(y[0]) || numOf(x[1]) - numOf(y[1]));
}

function legalMoves(pos) { const c = legalCaptures(pos); return c.length ? c : quietMoves(pos); }

function applyMove(pos, mv) {
  const [start, end, taken] = mv, side = pos.side, opp = other(side);
  const board = new Map(pos.board);
  let piece = board.get(start); board.delete(start);
  const wasKing = piece[1] === 'k';
  for (const q of taken) board.delete(q);
  if (!wasKing && ((side === W && rowOf(end) === 0) || (side === B && rowOf(end) === N - 1))) piece = side + 'k';
  board.set(end, piece);
  const np = new Pos(board, opp, {w: null, b: null});
  const quiet = !taken.length && wasKing;
  if (quiet && np.hasMen(side)) {
    const old = pos.streak[side];
    np.streak[side] = {sq: end, n: old && old.sq === start ? old.n + 1 : 1};
  } else np.streak[side] = null;
  const st = pos.streak[opp];
  np.streak[opp] = (st && !(np.hasMen(opp) && board.get(st.sq) === opp + 'k')) ? null : st;
  return np;
}

// ---- FEN and hub strings ----
function fromFen(fen) {
  const parts = fen.trim().split(':');
  const side = parts[0][0].toUpperCase() === 'W' ? W : B;
  const board = new Map();
  for (const part of parts.slice(1)) {
    if (!part) continue;
    const colour = part[0].toUpperCase() === 'W' ? W : B;
    for (let tok of part.slice(1).split(',')) {
      tok = tok.trim(); if (!tok) continue;
      const king = tok[0].toUpperCase() === 'K'; if (king) tok = tok.slice(1);
      tok = tok.split('.')[0];
      let lo, hi; if (tok.includes('-')) [lo, hi] = tok.split('-').map(Number); else lo = hi = Number(tok);
      for (let n = lo; n <= hi; n++) board.set(keyOf(n), colour + (king ? 'k' : 'm'));
    }
  }
  return new Pos(board, side);
}
function toFen(pos) {
  const out = [pos.side === W ? 'W' : 'B'];
  for (const colour of [W, B]) {
    const t = [];
    for (let n = 1; n <= 50; n++) { const pc = pos.board.get(keyOf(n)); if (pc && pc[0] === colour) t.push((pc[1] === 'k' ? 'K' : '') + n); }
    out.push(colour.toUpperCase() + t.join(','));
  }
  return out.join(':');
}
function toHub(pos) {
  const ch = {wm: 'w', bm: 'b', wk: 'W', bk: 'B'};
  let s = pos.side === W ? 'W' : 'B';
  for (let n = 1; n <= 50; n++) s += ch[pos.board.get(keyOf(n))] || 'e';
  return s;
}
const moveHub = m => m[2].length
  ? `${numOf(m[0])}x${numOf(m[1])}` + m[2].map(numOf).sort((a, b) => a - b).map(x => 'x' + x).join('')
  : `${numOf(m[0])}-${numOf(m[1])}`;
const moveLabel = m => `${numOf(m[0])}${m[2].length ? 'x' : '-'}${numOf(m[1])}`;
function parseHubMove(pos, s) {
  const ms = legalMoves(pos);
  for (const m of ms) if (moveHub(m) === s) return m;
  const p = s.replace(/-/g, 'x').split('x').map(Number);
  for (const m of ms) if (numOf(m[0]) === p[0] && numOf(m[1]) === p[1] &&
      m[2].map(numOf).sort((a, b) => a - b).join() === p.slice(2).sort((a, b) => a - b).join()) return m;
  return null;
}
function counts(pos) { const c = {wm: 0, wk: 0, bm: 0, bk: 0}; for (const v of pos.board.values()) c[v]++; return c; }
function streaks(pos) { const o = {}; for (const s of [W, B]) { const st = pos.streak[s]; if (st) o[numOf(st.sq)] = st.n; } return o; }

const Rules = {N, W, B, other, Pos, legalMoves, applyMove, fromFen, toFen, toHub, moveHub, moveLabel, parseHubMove,
  counts, streaks, numOf, keyOf, rowOf, colOf};
if (typeof module !== 'undefined') module.exports = Rules;
