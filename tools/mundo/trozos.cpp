// trozos <fichero> <índice>: parte un fichero por donde dice su contenido y apunta la huella de cada trozo.
//
// Al salir una versión nueva de un mapa, casi todas las teselas son las mismas pero en otro sitio del fichero. Los cortes dependen solo
// de los 64 bytes anteriores, así que un trozo que no cambia da la misma huella esté donde esté: el teléfono parte igual el mapa que ya
// tiene (Deltas.java), compara y baja solo lo que falta. El fichero entero se comprueba después con su SHA-256, como siempre: si esta
// huella corta coincidiera por azar, se descubriría ahí.
//
// Índice: «ATD1», cuántos trozos (u32) y, por cada uno, su longitud (u32) y su huella (u64). Todo little-endian.
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <vector>
static uint64_t G[256];
static const uint32_t LOW = 16 << 10, HIGH = 256 << 10;
static const uint64_t MASK = 0xFFFF000000000000ull;
static uint64_t mix(uint64_t x) { x += 0x9E3779B97F4A7C15ull; x = (x ^ (x >> 30)) * 0xBF58476D1CE4E5B9ull; x = (x ^ (x >> 27)) * 0x94D049BB133111EBull; return x ^ (x >> 31); }
static uint64_t mark(const uint8_t *p, uint32_t n) {
  uint64_t h = 0xCBF29CE484222325ull ^ n; uint32_t i = 0;
  for (; i + 8 <= n; i += 8) { uint64_t w; memcpy(&w, p + i, 8); h = (h ^ w) * 0x9FB21C651E98DF25ull; h ^= h >> 32; }
  for (; i < n; i++) { h = (h ^ p[i]) * 0x100000001B3ull; }
  return mix(h);
}
int main(int c, char **v) {
  if (c < 3) return 2;
  for (int i = 0; i < 256; i++) G[i] = mix(0xA7A30ull + i * 0x9E3779B97F4A7C15ull);
  FILE *f = fopen(v[1], "rb"); if (!f) { perror(v[1]); return 1; }
  std::vector<uint8_t> b(4 << 20); std::vector<std::pair<uint32_t, uint64_t>> out;
  size_t have = 0, at = 0; bool end = false;
  for (;;) {
    if (have - at < HIGH && !end) { memmove(b.data(), b.data() + at, have - at); have -= at; at = 0; size_t n = fread(b.data() + have, 1, b.size() - have, f); have += n; end = n == 0; if (!end) continue; }
    uint32_t left = have - at > HIGH ? HIGH : (uint32_t)(have - at), n = left; if (!left) break;
    uint64_t h = 0; const uint8_t *p = b.data() + at;
    for (uint32_t i = left > LOW ? LOW - 64 : left; i < left; i++) { h = (h << 1) + G[p[i]]; if (i >= LOW && !(h & MASK)) { n = i + 1; break; } }
    out.push_back({n, mark(p, n)}); at += n;
  }
  fclose(f); FILE *o = fopen(v[2], "wb"); if (!o) { perror(v[2]); return 1; }
  uint32_t k = out.size(); fwrite("ATD1", 1, 4, o); fwrite(&k, 4, 1, o); for (auto &x : out) { fwrite(&x.first, 4, 1, o); fwrite(&x.second, 8, 1, o); }
  fclose(o); printf("%u trozos\n", k); return 0;
}
