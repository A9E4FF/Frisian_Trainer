#!/usr/bin/env python3
"""Random playouts with the Python reference rules, for test_rules.js: make_playouts.py OUT.json"""
import json, random, sys, os
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "rules"))
import frisian_ref as fr
rng = random.Random(5); out = []
for g in range(120):
    pos = fr.start_position(10)
    for ply in range(250):
        mv = fr.legal_moves(pos)
        out.append({"pieces": [[pos.num(p), pc] for p, pc in pos.board.items()], "side": pos.side,
                    "streak": {s: (None if not pos.streak[s] else [pos.num(pos.streak[s][0]), pos.streak[s][1]]) for s in "wb"},
                    "moves": sorted(fr.canonical_moves(pos))})
        if not mv: break
        pos = fr.apply_move(pos, rng.choice(mv))
json.dump(out, open(sys.argv[1], "w")); print(len(out), "positions")
