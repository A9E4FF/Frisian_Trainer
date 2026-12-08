// WebAssembly front end for rún: one position in, hub "info"/"done" lines out on stdout
#include <cstdlib>
#include <sstream>
#include <string>



#include "bit.hpp"
#include "eval.hpp"
#include "fen.hpp"
#include "game.hpp"
#include "hash.hpp"
#include "hub.hpp"
#include "libmy.hpp"
#include "move.hpp"
#include "pos.hpp"
#include "search.hpp"
#include "tt.hpp"
#include "var.hpp"

namespace nn10 { extern const unsigned char * g_wasm_net; extern std::size_t g_wasm_net_size; }

static Game G_Game;

extern "C" {

void * scan_alloc(unsigned n) { return std::malloc(n); }

int scan_init(const unsigned char * net, unsigned net_size, int tt_bits) {
   nn10::g_wasm_net = net;
   nn10::g_wasm_net_size = net_size;
   var::init();
   var::set("variant", "frisian10");
   var::set("book", "false");
   var::set("threads", "1");
   var::set("bb-size", "0");
   var::set("tt-size", std::to_string(tt_bits));
   var::update();
   bit::init();
   hash::init();
   pos::init();


   ml::rand_init();
   bit::init();
   eval_init();
   G_TT.set_size(var::TT_Size);
   return 0;
}

// pos: hub position string; moves: space separated hub moves. Returns 0, or 1 bad position, 2 bad move
int scan_go(const char * pos, const char * moves, int depth) {
   try {
      G_Game.init(pos_from_hub(pos));
   } catch (const Bad_Input &) { return 1; }
   std::stringstream ss(moves);
   std::string arg;
   while (ss >> arg) {
      try {
         Move mv = move::from_hub(arg, G_Game.pos());
         if (!move::is_legal(mv, G_Game.pos())) return 2;
         G_Game.add_move(mv);
      } catch (const Bad_Input &) { return 2; }
   }
   Search_Input si;
   si.init();
   si.depth = Depth(depth);
   si.move = false;
   si.book = false;
   si.input = false;
   si.output = Output_Hub;
   Search_Output so;
   search(so, G_Game.node(), si);
   Move mv = so.move;
   if (mv == move::None) mv = quick_move(G_Game.node());
   std::string line = "done";
   if (mv != move::None) hub::add_pair(line, "move", move::to_hub(mv, G_Game.pos()));
   hub::write(line);
   return 0;
}

}
