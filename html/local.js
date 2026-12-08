// The server of the Python version, in the page: drills, rún (WebAssembly worker), coach, spaced repetition.
(function () {
  const R = Rules, fr = R;
  const WIN = 1.0, LOSS = -0.6, CAP_PLIES = 120, INTERVALS = [1, 3, 7, 14, 30, 60], DEPTH = 14;
  const today = () => new Date().toLocaleDateString('sv-SE');           // YYYY-MM-DD, local time
  const addDays = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE'); };
  const fmt = x => (x >= 0 ? '+' : '') + x.toFixed(2);

  // ---- engine ----
  let worker = null, nextId = 1; const pending = new Map();
  function startWorker(wasmGz, netGz) {
    const src = document.getElementById('worker-src').textContent;
    worker = new Worker(URL.createObjectURL(new Blob([src], {type: 'text/javascript'})));
    worker.onmessage = e => { const p = pending.get(e.data.id); pending.delete(e.data.id); e.data.error ? p.reject(new Error(e.data.error)) : p.resolve(e.data.result || true); };
    return call({cmd: 'init', wasm: wasmGz, net: netGz});
  }
  function call(msg) { return new Promise((resolve, reject) => { msg.id = nextId++; pending.set(msg.id, {resolve, reject}); worker.postMessage(msg); }); }
  const search = (s, moves) => call({cmd: 'go', pos: R.toHub(s.start), moves, depth: DEPTH});

  // ---- storage ----
  const DRILLS_KEY = 'frisian-trainer-drills', PROG_KEY = 'frisian-trainer-progress';
  let drills = JSON.parse(localStorage.getItem(DRILLS_KEY) || 'null') || JSON.parse(document.getElementById('drills-json').textContent);
  let progress = JSON.parse(localStorage.getItem(PROG_KEY) || '{}');
  const byId = () => Object.fromEntries(drills.map(d => [d.id, d]));
  const save = () => localStorage.setItem(PROG_KEY, JSON.stringify(progress));
  const entry = id => { const p = progress[id] || {}; return {box: p.box || 0, due: p.due || null, attempts: p.attempts || []}; };

  function record(id, result, clean, mistakes, hints) {
    const p = progress[id] = progress[id] || {box: 0, due: null, attempts: []};
    p.attempts.push({date: today(), result, mistakes, hints});
    let days;
    if (result === 'success' && clean) { p.box = Math.min(p.box + 1, INTERVALS.length - 1); days = INTERVALS[p.box]; }
    else { if (result !== 'success') p.box = 0; days = 1; }
    p.due = addDays(days); save(); return p;
  }

  function summary() {
    const t = today();
    return drills.map(d => {
      const e = entry(d.id), att = e.attempts;
      return {id: d.id, kind: d.kind, date: d.date, opponent: d.opponent, side: d.side, score: d.score, total: d.total, pieces: d.pieces,
        phase: d.phase, error_type: d.error_type, box: e.box, due: e.due, status: !att.length ? 'new' : ((e.due || t) <= t ? 'due' : 'later'),
        tries: att.length, last: att.length ? att[att.length - 1].result : null};
    });
  }

  function nextId_(ids, order, exclude) {
    const t = today();
    let rows = summary().filter(r => !ids || ids.includes(r.id));
    if (!rows.length) return null;
    const pool = rows.filter(r => r.id !== exclude); const p = pool.length ? pool : rows;
    if (order === 'newest') return p.slice().sort((a, b) => (a.status === 'later') - (b.status === 'later') || b.date.localeCompare(a.date))[0].id;
    if (order !== 'spaced') return p[Math.floor(Math.random() * p.length)].id;
    const due = p.filter(r => r.status === 'due').sort((a, b) => a.due.localeCompare(b.due) || a.box - b.box);
    if (due.length) return due[0].id;
    const nw = p.filter(r => r.status === 'new').sort((a, b) => b.date.localeCompare(a.date));
    if (nw.length) return nw[Math.floor(Math.random() * Math.min(10, nw.length))].id;
    return p.slice().sort((a, b) => (a.due || t).localeCompare(b.due || t))[0].id;
  }

  // ---- sessions ----
  const sessions = new Map();
  function seen(s, pos) { const k = R.toFen(pos) + JSON.stringify(R.streaks(pos)); s.seen[k] = (s.seen[k] || 0) + 1; return s.seen[k]; }

  async function evaluateUserTurn(s) {
    const r = await search(s, s.hubMoves);
    s.userEval = r.score || 0; s.best = r.move; s.evals.push(Math.round(s.userEval * 100) / 100);
  }
  const goalText = s => {
    const colour = s.user === 'w' ? 'white' : 'black';
    return s.drill.kind === 'convert' ? `You play ${colour}. You are winning here: convert it against full-strength rún.`
                                      : `You play ${colour}. The position is holdable: don't lose it.`;
  };
  const labelOf = (pos, hub) => { const m = hub ? R.parseHubMove(pos, hub) : null; return m ? R.moveLabel(m) : hub; };
  function isMistake(before, after) {
    const drop = before - after;
    if (drop < 0.5) return false;
    if (before >= WIN && after < WIN) return true;
    if (before > LOSS && after <= LOSS) return true;
    return drop >= 2.0 && after < 3.0;
  }

  async function startDrill(id, coach) {
    const d = byId()[id];
    const start = R.fromFen(d.fen);
    const s = {id: Math.random().toString(16).slice(2), drill: d, coach, start, user: start.side, pos: start, hubMoves: [], labels: [],
      last: null, seen: {}, kingsOnly: 0, userEval: null, best: null, mistakes: 0, hints: 0, status: 'playing', result: null,
      message: '', feedback: null, evals: [], rep: 1};
    seen(s, start); sessions.set(s.id, s);
    await evaluateUserTurn(s); s.message = goalText(s);
    return state(s);
  }

  function push(s, mv, np) {
    s.labels.push(R.moveLabel(mv)); s.hubMoves.push(R.moveHub(mv));
    s.last = [R.numOf(mv[0]), R.numOf(mv[1]), mv[2].map(R.numOf).sort((a, b) => a - b)];
    s.pos = np; s.rep = seen(s, np);
    const c = R.counts(np);
    if (c.wm === 0 && c.bm === 0 && c.wk + c.bk === 3) { if (c[R.other(np.side) + 'k'] === 2) s.kingsOnly++; } else s.kingsOnly = 0;
  }

  function finish(s, outcome, why, ok) {
    const kind = s.drill.kind;
    if (ok === undefined) ok = kind === 'convert' ? outcome === 'won' : (outcome === 'won' || outcome === 'drawn');
    s.status = outcome; const clean = s.mistakes === 0 && s.hints === 0;
    s.result = ok ? 'success' : 'fail';
    const p = record(s.drill.id, s.result, clean, s.mistakes, s.hints);
    const head = {won: 'You won.', lost: 'You lost.', drawn: 'Draw.', judged: ''}[outcome];
    let verdict;
    if (ok && clean) verdict = `Clean success. Next review in ${INTERVALS[p.box]} days.`;
    else if (ok) verdict = `Done, with ${s.mistakes} mistake(s) and ${s.hints} hint(s). It comes back tomorrow.`;
    else verdict = kind === 'convert' ? 'Not converted. It comes back tomorrow.' : 'Not held. It comes back tomorrow.';
    s.message = [head, why, verdict].filter(Boolean).join(' ');
  }

  function checkEnd(s) {
    const moves = R.legalMoves(s.pos);
    if (!moves.length) { finish(s, s.pos.side !== s.user ? 'won' : 'lost'); return true; }
    const c = R.counts(s.pos);
    if (c.wm === 0 && c.bm === 0 && c.wk === 1 && c.bk === 1 && !moves.some(m => m[2].length)) { finish(s, 'drawn', 'One king against one king is a draw.'); return true; }
    if (s.kingsOnly >= 7) { finish(s, 'drawn', 'Two kings against one king: not won within seven moves, a draw.'); return true; }
    if (s.rep >= 3) { finish(s, 'drawn', 'The same position came up three times: a draw.'); return true; }
    return false;
  }

  async function play(s, hub, force) {
    if (s.status !== 'playing') return;
    s.feedback = null;
    const mv = R.parseHubMove(s.pos, hub);
    if (!mv || s.pos.side !== s.user) { s.message = 'That move is not legal here.'; return; }
    const label = R.moveLabel(mv), after = R.applyMove(s.pos, mv), movesAfter = s.hubMoves.concat(R.moveHub(mv));
    let reply = null;
    if (R.legalMoves(after).length) {
      reply = await search(s, movesAfter);
      const youAfter = -(reply.score || 0), before = s.userEval;
      if (s.coach && !force && R.moveHub(mv) !== s.best && isMistake(before, youAfter)) {
        s.mistakes++;
        s.feedback = {kind: 'mistake', played: label, hub: R.moveHub(mv), before: +before.toFixed(2), after: +youAfter.toFixed(2), best: labelOf(s.pos, s.best)};
        s.message = `${label} lets it slip: rún goes from ${fmt(before)} to ${fmt(youAfter)} for you. Try again.`;
        return;
      }
    }
    push(s, mv, after);
    if (checkEnd(s)) return;
    let rmv = reply && reply.move ? R.parseHubMove(s.pos, reply.move) : null;
    if (!rmv) { const ms = R.legalMoves(s.pos); rmv = ms[Math.floor(Math.random() * ms.length)]; }
    push(s, rmv, R.applyMove(s.pos, rmv));
    if (checkEnd(s)) return;
    await evaluateUserTurn(s);
    if (s.hubMoves.length >= CAP_PLIES) {
      const e = s.userEval, ok = s.drill.kind === 'convert' ? e >= 2.0 : e > LOSS;
      finish(s, 'judged', `Move limit reached; rún gives ${fmt(e)} for you.`, ok); return;
    }
    s.message = 'Your move.';
  }

  function state(s) {
    const pos = s.pos, st = R.streaks(pos), pieces = [];
    for (let n = 1; n <= 50; n++) {
      const pc = pos.board.get(R.keyOf(n));
      if (pc) pieces.push({sq: n, color: pc[0] === 'w' ? 'white' : 'black', role: pc[1] === 'k' ? 'king' : 'man', streak: st[n] || 0});
    }
    const legal = [];
    if (s.status === 'playing' && pos.side === s.user)
      for (const m of R.legalMoves(pos)) legal.push({from: R.numOf(m[0]), to: R.numOf(m[1]), caps: m[2].map(R.numOf).sort((a, b) => a - b), hub: R.moveHub(m), label: R.moveLabel(m)});
    const d = s.drill, pick = {};
    for (const k of ['id', 'kind', 'date', 'link', 'opponent', 'move_number', 'error_type', 'you_played', 'engine_move', 'game_score_before', 'game_score_after', 'score', 'total']) pick[k] = d[k];
    return {sid: s.id, status: s.status, result: s.result, fen: R.toFen(pos), pieces, legal, user: s.user === 'w' ? 'white' : 'black',
      turn: pos.side === 'w' ? 'white' : 'black', last: s.last, moves: s.labels, startWhite: s.start.side === 'w',
      eval: s.userEval === null ? null : Math.round(s.userEval * 100) / 100, evals: s.evals, message: s.message, feedback: s.feedback,
      mistakes: s.mistakes, hints: s.hints, coach: s.coach, plies: s.hubMoves.length, cap: CAP_PLIES, drill: pick, progress: entry(d.id)};
  }

  // ---- the same calls the Python server answers ----
  window.api = async function (path, body) {
    body = body || {};
    if (path === 'drills') return {drills: summary(), today: today()};
    if (path === 'start') {
      const id = body.id || nextId_(body.ids, body.order || 'random', body.exclude);
      if (!id || !byId()[id]) return {error: 'no drill'};
      return startDrill(id, !!body.coach);
    }
    const s = sessions.get(body.sid);
    if (!s) return {error: 'no session'};
    if (path === 'move') await play(s, body.move || '', !!body.force);
    else if (path === 'hint') { if (s.status === 'playing' && s.best) { s.hints++; s.feedback = {kind: 'hint', best: labelOf(s.pos, s.best), hub: s.best}; s.message = `rún's move: ${s.feedback.best}.`; } }
    else if (path === 'resign') { if (s.status === 'playing') finish(s, 'lost', 'You stopped the drill.'); }
    else if (path === 'coach') s.coach = !!body.coach;
    return state(s);
  };

  window.Local = {
    startWorker,
    importDrills(list) { drills = list; localStorage.setItem(DRILLS_KEY, JSON.stringify(list)); },
    resetProgress() { progress = {}; save(); },
    count: () => drills.length,
  };
})();
