// node test_rules.js playouts.json : compares the JS rules with the Python reference on its random playouts
const R = require('./rules.js'), fs = require('fs');
const data = JSON.parse(fs.readFileSync(process.argv[2]));
let bad = 0;
for (const d of data) {
  const board = new Map(d.pieces.map(([n, pc]) => [R.keyOf(n), pc]));
  const st = {w: null, b: null};
  for (const s of ['w', 'b']) if (d.streak[s]) st[s] = {sq: R.keyOf(d.streak[s][0]), n: d.streak[s][1]};
  const pos = new R.Pos(board, d.side, st);
  const mine = R.legalMoves(pos).map(m => `${R.numOf(m[0])}>${R.numOf(m[1])}` + (m[2].length ? '(' + m[2].map(R.numOf).sort((a, b) => a - b).join(',') + ')' : '')).sort();
  if (mine.join(';') !== d.moves.join(';')) { if (bad++ < 3) console.log('MISMATCH', d.side, d.pieces, mine, d.moves); }
}
console.log(bad ? bad + ' mismatches' : 'ok: ' + data.length + ' positions match the Python reference');
process.exit(bad ? 1 : 0);
