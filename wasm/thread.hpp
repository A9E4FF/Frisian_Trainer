#ifndef THREAD_HPP
#define THREAD_HPP
// single-threaded WebAssembly build: no threads, no input listener
#include <string>
#include <atomic>
#include "libmy.hpp"

struct Thread_Stub {
   Thread_Stub () {}
   template <class F, class... A> Thread_Stub (F &&, A &&...) {}
   Thread_Stub & operator= (Thread_Stub &&) { return *this; }
   void join () {}
   void detach () {}
};

class Lockable {
public:
   void lock   () const {}
   void unlock () const {}
};

class Waitable : public Lockable {
public:
   void wait   () {}
   void signal () {}
};

inline void listen_input () {}
inline bool has_input () { return false; }
inline bool peek_line (std::string &) { return false; }
inline bool get_line  (std::string &) { return false; }

#endif
