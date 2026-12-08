#!/usr/bin/env python3
"""Build trainer.html: the whole trainer in one file, rún included (WebAssembly).

usage: build_html.py [--drills data/drills.json] [--net PATH/eval_frisian10.net] [--out trainer.html]

The file holds the page, rún compiled to WebAssembly (html/scan.wasm), its network, your drills and the Lidraughts
board and pieces. Open it in a browser (Chrome, Edge, Firefox, Safari); nothing is sent anywhere. Progress is kept
in the browser's local storage."""

import argparse
import base64
import gzip
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
STATIC = os.path.join(ROOT, "static")


def read(p, mode="r"):
    with open(p, mode) as f:
        return f.read()


def b64(data):
    return base64.b64encode(data).decode()


def data_uri(path, mime):
    return "data:%s;base64,%s" % (mime, b64(read(path, "rb")))


def main(argv):
    ap = argparse.ArgumentParser()
    ap.add_argument("--drills", default=os.path.join(ROOT, "data", "drills.json"))
    ap.add_argument("--net", default=os.path.join(os.environ.get("RUN_ENGINE_DIR") or os.path.join(ROOT, "run", "engine"),
                                                  "data", "eval_frisian10.net"))
    ap.add_argument("--wasm", default=os.path.join(HERE, "scan.wasm"))
    ap.add_argument("--out", default=os.path.join(ROOT, "trainer.html"))
    a = ap.parse_args(argv)
    for p in (a.drills, a.net, a.wasm):
        if not os.path.exists(p):
            sys.exit("missing %s" % p)

    page = read(os.path.join(STATIC, "index.html"))
    css = read(os.path.join(STATIC, "trainer.css"))
    css = css.replace("url(board/maple_100.jpg)", "url(%s)" % data_uri(os.path.join(STATIC, "board", "maple_100.jpg"), "image/jpeg"))
    css = re.sub(r"\.board\[data-board=\w+\]\{[^}]*\}\n", "", css)

    pieces = {f[:2]: data_uri(os.path.join(STATIC, "piece", "wide_crown", f), "image/svg+xml")
              for f in os.listdir(os.path.join(STATIC, "piece", "wide_crown")) if f.endswith(".svg")}
    drills = json.load(open(a.drills, encoding="utf-8"))

    gz = lambda p: gzip.compress(read(p, "rb"), 9)
    wasm_gz, net_gz = gz(a.wasm), gz(a.net)

    scripts = [("rules", read(os.path.join(HERE, "rules.js"))), ("local", read(os.path.join(HERE, "local.js"))),
               ("trainer", read(os.path.join(STATIC, "trainer.js")))]
    boot = """
window.PIECES = %s;
window.ready = (async () => {
  const msg = document.getElementById('title');
  msg.textContent = 'Loading rún…';
  const dec = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  await Local.startWorker(dec(document.getElementById('wasm-b64').textContent.trim()), dec(document.getElementById('net-b64').textContent.trim()));
})();
document.getElementById('load-drills').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  try { const list = JSON.parse(await f.text()); if (!Array.isArray(list) || !list[0].fen) throw 0; Local.importDrills(list); location.reload(); }
  catch (err) { alert('That is not a drills.json made by build_drills.py'); }
};
document.getElementById('reset-progress').onclick = () => { if (confirm('Forget all progress?')) { Local.resetProgress(); location.reload(); } };
""" % json.dumps(pieces)

    out = page.replace('<link rel="stylesheet" href="trainer.css">', "<style>\n%s\n</style>" % css)
    out = out.replace("<title>rún · endgame trainer</title>", "<title>rún · endgame trainer</title>")
    out = out.replace('<button class="theme" id="theme"', '<label class="hbtn" title="Replace the built-in drills">Load drills<input type="file" id="load-drills" accept=".json" hidden></label>'
                      '<button class="hbtn" id="reset-progress">Reset progress</button><button class="theme" id="theme"')
    out = out.replace('<script src="trainer.js"></script>', "")
    extra_css = ".hbtn{background:none;border:1px solid #666;color:var(--header-font);border-radius:3px;padding:4px 9px;font-size:.75em;text-transform:uppercase;letter-spacing:.5px;cursor:pointer}.hbtn:hover{color:#fff;border-color:#aaa}"
    out = out.replace("</style>", extra_css + "\n</style>", 1)
    tail = [
        '<script id="drills-json" type="application/json">%s</script>' % json.dumps(drills, separators=(",", ":")).replace("</", "<\\/"),
        '<script id="wasm-b64" type="text/plain">%s</script>' % b64(wasm_gz),
        '<script id="net-b64" type="text/plain">%s</script>' % b64(net_gz),
        '<script id="worker-src" type="text/plain">\n%s\n</script>' % read(os.path.join(HERE, "worker.js")).replace("</", "<\\/"),
    ]
    for name, src in scripts:
        tail.append("<script>\n%s\n</script>" % src.replace("</script", "<\\/script"))
    tail.append("<script>\n%s\n</script>" % boot)
    # the boot script must run before trainer.js reads window.ready, so it goes before it
    tail = tail[:4] + [tail[4], tail[5], tail[-1], tail[6]]
    out = out.replace("</body>", "\n".join(tail) + "\n</body>")
    with open(a.out, "w", encoding="utf-8") as f:
        f.write(out)
    print("wrote %s (%.1f MB): %d drills" % (a.out, os.path.getsize(a.out) / 1e6, len(drills)))


if __name__ == "__main__":
    main(sys.argv[1:])
