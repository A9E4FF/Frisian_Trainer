#!/bin/sh
# Build rún as WebAssembly (html/scan.wasm).
#   needs: wasi-sdk (github.com/WebAssembly/wasi-sdk, tested with 25) and the rún sources
#   usage: wasm/build.sh PATH/TO/run/engine/src PATH/TO/wasi-sdk
# The wasm build is single threaded, has no endgame bitbases, opening book or sockets, and loads the network from memory.
set -e
SRC=$(cd "$1" && pwd); SDK=$(cd "$2" && pwd); HERE=$(cd "$(dirname "$0")" && pwd)
WB=$(mktemp -d); trap 'rm -rf "$WB"' EXIT
cp "$SRC"/*.cpp "$SRC"/*.hpp "$WB"/
cd "$WB"
rm -f thread.cpp socket.cpp dxp.cpp main.cpp bb_base.cpp bb_comp.cpp bb_index.cpp
cp "$HERE"/thread.hpp "$HERE"/wasm_api.cpp "$HERE"/eh_stub.cpp .
sed -i 's/std::thread m_thread;/Thread_Stub m_thread;/; s/m_thread = std::thread(/m_thread = Thread_Stub(/' search.cpp
python3 - <<'PY'
s = open('nnet10.cpp').read()
s = s.replace('''bool net_load(Net & net, const std::string & file_name, std::string & error) {
''', '''const unsigned char * g_wasm_net = nullptr; // set by the WebAssembly front end: the network file in memory
std::size_t g_wasm_net_size = 0;

bool net_load(Net & net, const std::string & file_name, std::string & error) {

   if (g_wasm_net != nullptr) {
      const std::size_t head = 8 + 4 * sizeof(int32_t);
      if (g_wasm_net_size != head + sizeof(Net) || std::memcmp(g_wasm_net, Magic, 8) != 0) { error = "bad network"; return false; }
      int32_t d[4]; std::memcpy(d, g_wasm_net + 8, sizeof d);
      if (d[0] != H || d[1] != Windows || d[2] != Configs || d[3] != Mat_Size) { error = "different network size"; return false; }
      std::memcpy(&net, g_wasm_net + head, sizeof(Net));
      return true;
   }
''', 1)
open('nnet10.cpp', 'w').write(s)
PY
FLAGS="--target=wasm32-wasip1 --sysroot=$SDK/share/wasi-sysroot"
for f in *.cpp; do
  "$SDK/bin/clang++" $FLAGS -std=c++14 -O2 -fno-rtti -fwasm-exceptions -DNDEBUG -msimd128 -I. -c "$f" -o "${f%.cpp}.o" &
  while [ "$(jobs -r | wc -l)" -ge 8 ]; do sleep 0.2; done
done
wait
"$SDK/bin/clang++" $FLAGS -fwasm-exceptions -mexec-model=reactor -O2 *.o -o scan.wasm -Wl,--no-entry \
  -Wl,--export=scan_alloc -Wl,--export=scan_init -Wl,--export=scan_go -Wl,--export=malloc \
  -Wl,--stack-first -Wl,-z,stack-size=4194304 -Wl,--initial-memory=134217728 -Wl,--max-memory=1073741824 -Wl,--export-memory
cp scan.wasm "$HERE"/../html/scan.wasm
ls -la "$HERE"/../html/scan.wasm
