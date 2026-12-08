# Frisian trainer: endgame drills against rún

Replay your own lost endgames against rún, in a browser, locally. Built for the conversion problem: positions where you
were winning (**convert**) must be won against full-strength rún; positions that were level (**hold**) must not be lost.

Look and feel follow [Lidraughts](https://github.com/RoepStoep/lidraughts): its colour tokens, the maple board and the
`wide_crown` pieces (see `static/NOTICE.md`).

## Use

    # 0. get and build the engine (github.com/A9E4FF/run), then point the trainer at it
    git clone https://github.com/A9E4FF/run && make -C run/engine/src
    export RUN_ENGINE_DIR=$PWD/run/engine      # default: ./run/engine

    # 1. make the drills from the error CSV of the loss review (about 20 s for 300 positions)
    python3 build_drills.py errors.csv

    # 2. start the trainer
    python3 server.py                          # --depth 16 --port 8099
    # then open http://localhost:8099

`build_drills.py` keeps the endgame and "kings on board" errors, scores each position with rún and sorts it into
*convert* (rún gives you +1.0 or more) or *hold* (-0.6 to +1.0). Positions that were already lost are dropped.

## How a drill works

- You play the side that was to move in the game. rún answers at fixed depth (default 16).
- **Coach** (on by default): a move that throws away the win (+1.0 down to below it) or lets a hold slip (below -0.6),
  or drops two points or more, is not played. The board shows what rún thought of it and you try again.
  Hints show rún's move and count against a "clean" run.
- Convert drills are won by capturing everything or blocking rún; a draw counts as failed. Hold drills are done on a draw,
  a win, or after 120 plies with rún still giving you better than -0.6.
- Draws: king against king, two kings against one king not won in seven moves, and a third repetition.
- Spaced repetition: a clean success moves the drill up a box (1, 3, 7, 14, 30, 60 days); anything else brings it back tomorrow.
  Progress is in `data/progress.json`.

## Files

| File | What |
|---|---|
| `engine.py` | talks to rún's `scan hub` (`RUN_ENGINE_DIR`) |
| `rules/frisian_ref.py` | copy of rún's reference rules |
| `board.py` | Lidraughts FEN, rún hub strings, move labels, on top of `rules/frisian_ref.py` |
| `build_drills.py` | error CSV to `data/drills.json` |
| `server.py` | local web server and drill logic (standard library only) |
| `static/` | the page |

`data/` holds your games and progress and is not committed. Keys: `f` flips the board, `n` starts the next position
once a drill is over.

## Single-file version (`trainer.html`)

The same trainer as one HTML file that needs no server and no Python: rún runs inside the page as WebAssembly (about
1.4 s to load, 0.4 s per reply at depth 14), the drills and the Lidraughts board are embedded, and progress is kept in the
browser's local storage. Open the file in any current browser.

    python3 build_drills.py errors.csv                       # as above, makes data/drills.json
    python3 html/build_html.py --net run/engine/data/eval_frisian10.net   # writes trainer.html (about 11 MB)

`trainer.html` contains your drills, so it is git-ignored. In the page, *Load drills* swaps in another `drills.json` and
*Reset progress* clears the spaced-repetition state.

Limits compared with the server version: depth 14 instead of 16, one thread, no endgame bitbases or opening book
(the engine has none for Frisian anyway), and progress lives in one browser, not in `data/progress.json`.

Files: `html/rules.js` (rules, checked against `rules/frisian_ref.py` by `html/test_rules.js` on 8,691 positions),
`html/local.js` (drill logic), `html/worker.js` (runs the engine), `html/scan.wasm` (the engine) and `wasm/` (how it was
built: `wasm/build.sh PATH/TO/run/engine/src PATH/TO/wasi-sdk`). The network file is not stored here; it is read from rún
when the page is built.
