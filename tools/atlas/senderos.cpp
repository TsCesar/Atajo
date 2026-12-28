// senderos <rutas.osm.pbf> <salida.geojsonseq>: añade al final las rutas a pie señalizadas (relaciones route=hiking|foot|walking) como
// puntos en su inicio, con su longitud, si vuelven al mismo sitio y el trazado aligerado.
//
// La entrada es el extracto filtrado con `osmium tags-filter r/route=hiking,foot,walking`, que ya trae los caminos y nodos de cada una.
// Los caminos se encadenan en el orden de la relación, dándoles la vuelta cuando hace falta; los desvíos y variantes no cuentan. Si a una
// ruta le faltan trozos (se corta en la frontera, o el mapa la tiene a medias) se dice cuántos: no se inventa el camino que falta.
#include <osmium/handler.hpp>
#include <osmium/io/any_input.hpp>
#include <osmium/visitor.hpp>

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <string>
#include <unordered_map>
#include <vector>
using std::string; using std::vector;
struct P { double x, y; };
static double m(P a, P b) { const double R = M_PI / 180; double la = (b.y - a.y) * R, lo = (b.x - a.x) * R, h = pow(sin(la / 2), 2) + cos(a.y * R) * cos(b.y * R) * pow(sin(lo / 2), 2); return 2 * 6371008.8 * asin(std::min(1.0, sqrt(h))); }
static string esc(const char* s) { string o; for (; *s; s++) { unsigned char c = *s; if (c == '"' || c == '\\') { o += '\\'; o += c; } else if (c < 32) { char b[8]; snprintf(b, 8, "\\u%04x", c); o += b; } else o += c; } return o; }
static void num(string& o, long v) { v = v < 0 ? ~(v << 1) : v << 1; while (v >= 32) { o += (char)((32 | (v & 31)) + 63); v >>= 5; } o += (char)(v + 63); }
static string line(const vector<P>& l) { string o; long px = 0, py = 0; for (auto& p : l) { long y = lround(p.y * 1e5), x = lround(p.x * 1e5); num(o, y - py); num(o, x - px); py = y; px = x; } return o; }
/** Douglas-Peucker con la tolerancia en metros. */
static vector<P> thin(const vector<P>& l, double tol) {
  vector<char> keep(l.size(), 0); if (l.size() < 3) return l; keep.front() = keep.back() = 1; vector<std::pair<size_t, size_t>> st{{0, l.size() - 1}};
  while (!st.empty()) {
    auto [a, b] = st.back(); st.pop_back(); double k = cos(l[a].y * M_PI / 180), best = -1; size_t at = 0;
    for (size_t i = a + 1; i < b; i++) { double ax = l[a].x * k, ay = l[a].y, bx = l[b].x * k, by = l[b].y, px = l[i].x * k, py = l[i].y, dx = bx - ax, dy = by - ay, q = dx * dx + dy * dy, t = q ? std::max(0.0, std::min(1.0, ((px - ax) * dx + (py - ay) * dy) / q)) : 0, d = hypot(px - ax - t * dx, py - ay - t * dy) * 111195; if (d > best) { best = d; at = i; } }
    if (best > tol) { keep[at] = 1; st.push_back({a, at}); st.push_back({at, b}); }
  }
  vector<P> o; for (size_t i = 0; i < l.size(); i++) if (keep[i]) o.push_back(l[i]); return o;
}
struct Load : osmium::handler::Handler {
  std::unordered_map<int64_t, P> n; std::unordered_map<int64_t, vector<int64_t>> w; FILE* out; long total = 0;
  void node(const osmium::Node& x) { if (x.location().valid()) n[x.id()] = {x.location().lon(), x.location().lat()}; }
  void way(const osmium::Way& x) { auto& v = w[x.id()]; for (auto& r : x.nodes()) v.push_back(r.ref()); }
  void relation(const osmium::Relation& r) {
    const char *route = r.tags()["route"], *name = r.tags()["name"];
    if (!route || (strcmp(route, "hiking") && strcmp(route, "foot") && strcmp(route, "walking")) || !name || strlen(name) < 3) return;
    vector<vector<P>> seg; int64_t end = 0, first = 0; int lost = 0; double len = 0; vector<const vector<int64_t>*> ways;
    for (auto& k : r.members()) {
      if (k.type() != osmium::item_type::way) continue;
      string role = k.role(); for (auto& c : role) c = tolower(c);
      if (role.find("altern") != string::npos || role.find("excurs") != string::npos || role.find("approach") != string::npos || role.find("connect") != string::npos || role.find("variant") != string::npos || role.find("side") != string::npos || role.find("link") != string::npos) continue;
      auto it = w.find(k.ref()); if (it == w.end() || it->second.size() < 2) { lost++; continue; } ways.push_back(&it->second);
    }
    if (ways.empty()) return;
    for (size_t i = 0; i < ways.size(); i++) {
      vector<int64_t> v = *ways[i];
      if (i == 0) { if (ways.size() > 1) { auto& q = *ways[1]; if (v.front() == q.front() || v.front() == q.back()) if (v.back() != q.front() && v.back() != q.back()) std::reverse(v.begin(), v.end()); } first = v.front(); }
      else if (v.front() != end && v.back() == end) std::reverse(v.begin(), v.end());
      vector<P> pts; for (auto id : v) { auto it = n.find(id); if (it != n.end()) pts.push_back(it->second); }
      if (pts.size() < 2) { lost++; continue; }
      for (size_t j = 1; j < pts.size(); j++) len += m(pts[j - 1], pts[j]);
      if (i && v.front() == end && !seg.empty()) seg.back().insert(seg.back().end(), pts.begin() + 1, pts.end()); else seg.push_back(pts);
      end = v.back();
    }
    if (seg.empty() || len < 400) return;
    // Los trozos sueltos que siguen a pocos metros son el mismo camino, dibujado con un hueco
    vector<vector<P>> join; for (auto& s : seg) { if (!join.empty() && m(join.back().back(), s.front()) < 60) join.back().insert(join.back().end(), s.begin(), s.end()); else join.push_back(s); }
    P a = join.front().front(), b = join.back().back(); bool ring = first == end || m(a, b) < 200;
    double tol = std::max(4.0, len / 2500); vector<vector<P>> t; size_t k = 0;
    for (;; tol *= 1.6) { t.clear(); k = 0; for (auto& s : join) { t.push_back(thin(s, tol)); k += t.back().size(); } if (k <= 150 || tol > 4000) break; }
    string geo; for (size_t i = 0; i < t.size() && geo.size() < 1400; i++) { if (i) geo += ' '; geo += line(t[i]); }
    fprintf(out, "{\"type\":\"Feature\",\"id\":\"r%lld\",\"geometry\":{\"type\":\"Point\",\"coordinates\":[%.6f,%.6f]},\"properties\":{\"@timestamp\":%lld", (long long)r.id(), a.x, a.y, (long long)r.timestamp().seconds_since_epoch());
    for (auto& x : r.tags()) { static const char* K[] = {"name", "name:es", "name:en", "name:ca", "name:eu", "name:gl", "name:pt", "name:fr", "name:de", "name:it", "alt_name", "route", "network", "ref", "operator", "osmc:symbol", "ascent", "descent", "sac_scale", "from", "to", "website", "url", "description", "description:es", "wikidata", "wikipedia", "wheelchair", "image", "wikimedia_commons", "check_date"}; for (auto k2 : K) if (!strcmp(k2, x.key())) fprintf(out, ",\"%s\":\"%s\"", k2, esc(x.value()).c_str()); }
    fprintf(out, ",\"atajo:km\":\"%.1f\"%s%s,\"atajo:linea\":\"%s\"}}\n", len / 1000, ring ? ",\"atajo:circular\":\"si\"" : "", lost || t.size() > 3 ? ",\"atajo:cortes\":\"si\"" : "", esc(geo.c_str()).c_str());
    total++;
  }
};
int main(int c, char** v) {
  if (c < 3) { fprintf(stderr, "senderos <rutas.osm.pbf> <salida.geojsonseq>\n"); return 2; }
  Load h; h.out = fopen(v[2], "ab"); if (!h.out) { perror(v[2]); return 1; }
  osmium::io::Reader r{v[1]}; osmium::apply(r, h); r.close(); fclose(h.out); fprintf(stderr, "%ld rutas a pie\n", h.total); return 0;
}
