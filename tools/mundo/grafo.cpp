// Grafo de calles e índice de búsqueda sin conexión de una zona, a partir de un extracto de OpenStreetMap.
//
//   grafo <zona.osm.pbf> <carpeta> [--contraer] [--solo-red]
//   grafo <país.osm.pbf> <carpeta> --densidad      cuántos cruces hay en cada cuadro de 0,05° (para repartir en zonas)
//
// Escribe <carpeta>/routing.bin, search.json y cuentas.json. Es la versión rápida de build_region.py (mismo
// formato y mismas reglas; tools/mundo/comparar.py comprueba que dan lo mismo) y añade las restricciones de los
// vehículos pesados (sección «truck»): gálibo, anchura, longitud, masa, eje, mercancías peligrosas y túneles.
// `--contraer` une los tramos seguidos sin cruces de la red principal, para que ocupe menos.
#include <osmium/handler.hpp>
#include <osmium/handler/node_locations_for_ways.hpp>
#include <osmium/index/map/flex_mem.hpp>
#include <osmium/io/any_input.hpp>
#include <osmium/visitor.hpp>

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <map>
#include <set>
#include <string>
#include <unordered_map>
#include <unordered_set>
#include <vector>

using std::string; using std::vector;
using Index = osmium::index::map::FlexMem<osmium::unsigned_object_id_type, osmium::Location>;
using Locations = osmium::handler::NodeLocationsForWays<Index>;
enum { CAR = 1, MOTO = 2, BIKE = 4, FOOT = 8, ALL = 15 };
const vector<string> CLASSES = {"motorway", "trunk", "primary", "secondary", "tertiary", "unclassified", "residential", "living_street", "service", "motorway_link", "trunk_link", "primary_link", "secondary_link", "tertiary_link", "track", "pedestrian", "footway", "path", "cycleway", "steps", "bridleway", "road", "ferry"};
std::unordered_map<string, int> CLS;
enum { F_TOLL = 1, F_TUNNEL = 2, F_BRIDGE = 4, F_ROUNDABOUT = 8, F_LINK = 16, F_FERRY = 32, F_UNPAVED = 64, F_MOTORROAD = 128, F_DESTINATION = 256 };
enum { N_SIGNALS = 1, N_BLOCK_MOTOR = 2, N_BLOCK_BIKE = 4, N_JUNCTION = 8, N_STOP = 16 };
const uint32_t NONE = 0xFFFFFFFFu;
typedef std::pair<double, double> P;

using Set = std::unordered_set<string>;
const Set NO_ACCESS = {"no", "private", "agricultural", "forestry", "delivery", "emergency", "military", "use_sidepath", "discouraged_no"};
const Set YES_ACCESS = {"yes", "designated", "permissive", "official", "public", "destination", "customers"};
const Set UNPAVED = {"unpaved", "gravel", "dirt", "earth", "ground", "grass", "sand", "mud", "fine_gravel", "compacted", "pebblestone", "woodchips"};
const std::map<string, int> ZONES = {{"es:urban", 50}, {"es:rural", 90}, {"es:motorway", 120}, {"es:trunk", 100}, {"es:living_street", 20}, {"es:zone30", 30}, {"es:zone20", 20}, {"ad:urban", 50}, {"ad:rural", 90},
  {"de:urban", 50}, {"de:rural", 100}, {"de:living_street", 7}, {"fr:urban", 50}, {"fr:rural", 80}, {"fr:motorway", 130}, {"fr:zone30", 30}, {"it:urban", 50}, {"it:rural", 90}, {"it:motorway", 130}, {"it:trunk", 110}, {"pt:urban", 50}, {"pt:rural", 90}, {"pt:motorway", 120}, {"pt:trunk", 100},
  {"gb:nsl_single", 97}, {"gb:nsl_dual", 113}, {"gb:motorway", 113}, {"gb:nsl_restricted", 48}, {"at:urban", 50}, {"at:rural", 100}, {"at:motorway", 130}, {"ch:urban", 50}, {"ch:rural", 80}, {"ch:motorway", 120}, {"be:urban", 50}, {"be:motorway", 120}, {"nl:urban", 50}, {"nl:rural", 80}, {"nl:motorway", 100},
  {"pl:urban", 50}, {"pl:rural", 90}, {"cz:urban", 50}, {"cz:rural", 90}, {"cz:motorway", 130}, {"ro:urban", 50}, {"ro:rural", 90}, {"ro:trunk", 100}, {"ro:motorway", 130}, {"hu:urban", 50}, {"hu:rural", 90}, {"dk:urban", 50}, {"dk:rural", 80}, {"dk:motorway", 130}, {"it:zone30", 30}, {"de:zone30", 30}, {"de:zone:30", 30}, {"it:residential", 50}};

const char* T(const osmium::TagList& t, const char* k) { return t.get_value_by_key(k); }
string S(const char* s) { return s ? string(s) : string(); }
bool is(const char* v, const char* w) { return v && !strcmp(v, w); }
string lower(string s) { for (auto& c : s) c = tolower(c); return s; }
string trim(const string& s) { size_t a = s.find_first_not_of(" \t"), b = s.find_last_not_of(" \t"); return a == string::npos ? "" : s.substr(a, b - a + 1); }
double hav(P a, P b) {
  const double R = 6371008.8, D = M_PI / 180; double la1 = a.second * D, la2 = b.second * D, dla = la2 - la1, dlo = (b.first - a.first) * D;
  double h = sin(dla / 2) * sin(dla / 2) + cos(la1) * cos(la2) * sin(dlo / 2) * sin(dlo / 2); return 2 * R * asin(std::min(1.0, sqrt(h)));
}
int32_t r6(double x) { return (int32_t)std::nearbyint(x * 1e6); }
long r5(double x) { return (long)std::nearbyint(x * 1e5); }

// -1 no consta, 0 prohibido, 1 permitido
int val(const osmium::TagList& t, std::initializer_list<const char*> keys) {
  for (auto k : keys) if (const char* v = T(t, k)) { string s = trim(S(v).substr(0, S(v).find(';'))); if (NO_ACCESS.count(s)) return 0; if (YES_ACCESS.count(s)) return 1; }
  return -1;
}
int access_for(const osmium::TagList& t, const string& hw) {
  static const std::map<string, int> D = {{"motorway", CAR | MOTO}, {"motorway_link", CAR | MOTO}, {"trunk", ALL}, {"trunk_link", ALL}, {"pedestrian", FOOT}, {"footway", FOOT}, {"steps", FOOT}, {"path", FOOT | BIKE}, {"cycleway", BIKE | FOOT}, {"bridleway", FOOT}, {"track", BIKE | FOOT}, {"ferry", FOOT | BIKE}};
  auto it = D.find(hw); int def = it == D.end() ? ALL : it->second, out = 0;
  if (is(T(t, "motorroad"), "yes")) def &= CAR | MOTO;
  struct M { int bit; int v; const char* own; };
  M ms[] = {{CAR, val(t, {"motorcar", "motor_vehicle", "vehicle", "access"}), "motorcar"}, {MOTO, val(t, {"motorcycle", "motor_vehicle", "vehicle", "access"}), "motorcycle"}, {BIKE, val(t, {"bicycle", "vehicle", "access"}), nullptr}, {FOOT, val(t, {"foot", "access"}), nullptr}};
  for (auto& m : ms) {
    // Las pistas y los ferris solo admiten coches si se dice expresamente
    if (m.own && (hw == "track" || hw == "ferry") && val(t, {m.own, "motor_vehicle"}) != 1) continue;
    if (m.v == 1 || (m.v == -1 && def & m.bit)) out |= m.bit;
  }
  return out;
}
int oneway_of(const osmium::TagList& t, const string& hw) {
  string o = S(T(t, "oneway"));
  if (o == "yes" || o == "true" || o == "1") return 1;
  if (o == "-1" || o == "reverse") return -1;
  if (o == "no" || o == "false" || o == "0") return 0;
  if (o == "reversible" || o == "alternating") return 2;
  if (is(T(t, "junction"), "roundabout") || is(T(t, "junction"), "circular") || hw == "motorway" || hw == "motorway_link") return 1;
  return 0;
}
int maxspeed(const char* c) {
  if (!c) return 0;
  string v = lower(trim(c));
  if (v == "none" || v == "signals" || v == "variable") return 0;
  auto z = ZONES.find(v); if (z != ZONES.end()) return z->second;
  char* e; long n = strtol(v.c_str(), &e, 10); if (e == v.c_str() || n <= 0) return 0;
  string u = trim(e); if (u == "mph") return std::min(250L, (long)std::nearbyint(n * 1.609344)); return u.empty() ? std::min(250L, n) : 0;
}

// --- vehículos pesados -------------------------------------------------------------------------------------
/** Metros o toneladas de un valor de OpenStreetMap; 0 si no es un número («none», «default»). */
double measure(const string& raw, bool weight) {
  string v = lower(trim(raw)); std::replace(v.begin(), v.end(), ',', '.');
  char* e; double a = strtod(v.c_str(), &e); if (e == v.c_str() || a <= 0) return 0;
  string u = trim(e);
  if (weight) return u.empty() || u == "t" || u == "tonnes" ? a : u == "kg" ? a / 1000 : u.rfind("lb", 0) == 0 ? a * 0.00045359237 : u == "st" || u == "tons" || u == "ton" ? a * 0.90718474 : 0;
  if (u.empty() || u == "m" || u == "metres" || u == "meters") return a;
  if (u == "cm") return a / 100;
  if (u == "ft") return a * 0.3048;
  if (u[0] == '\'') { double in = strtod(u.c_str() + 1, nullptr); return a * 0.3048 + in * 0.0254; }
  return 0;
}
string num(double x) { char b[32]; snprintf(b, sizeof b, "%.2f", x); string s = b; while (s.back() == '0') s.pop_back(); if (s.back() == '.') s.pop_back(); return s; }
string js(const string& s) {
  string o = "\"";
  for (unsigned char c : s) { if (c == '"' || c == '\\') { o += '\\'; o += c; } else if (c < 0x20) { char b[8]; snprintf(b, sizeof b, "\\u%04x", c); o += b; } else o += c; }
  return o + "\"";
}
/** Restricciones de camión de una vía o un nodo, como JSON corto. Vacío si no tiene ninguna. */
string truck_row(const osmium::TagList& t) {
  static const struct { const char* key; const char* id; bool weight; } DIM[] = {{"maxheight", "h", false}, {"maxheight:physical", "h", false}, {"maxheight:hgv", "h", false}, {"maxwidth", "w", false}, {"maxwidth:physical", "w", false}, {"maxlength", "l", false}, {"maxlength:hgv", "l", false}, {"maxweight", "t", true}, {"maxweight:hgv", "t", true}, {"maxaxleload", "a", true}, {"maxweightrating", "r", true}, {"maxweightrating:hgv", "r", true}, {"maxbogieweight", "b", true}};
  std::map<string, double> m[3]; // 0 los dos sentidos, 1 el del dibujo, 2 el contrario
  std::map<string, string> s[3];
  const char* suf[] = {"", ":forward", ":backward"};
  for (int d = 0; d < 3; d++) {
    for (auto& x : DIM) if (const char* v = T(t, (string(x.key) + suf[d]).c_str())) { double n = measure(v, x.weight); if (n > 0) { auto& q = m[d][x.id]; q = q ? std::min(q, n) : n; } }
    string h = S(T(t, (string("hgv") + suf[d]).c_str()));
    if (h.empty() && d == 0) { const char* g = T(t, "goods"); if (is(g, "no")) h = "no"; }
    if (h == "no" || h == "private" || h == "unsuitable") s[d]["g"] = h == "unsuitable" ? "mal" : "no";
    else if (h == "destination" || h == "delivery" || h == "local" || h == "permit" || h == "customers") s[d]["g"] = h == "permit" ? "permiso" : "destino";
    else if (h == "discouraged") s[d]["g"] = "mal";
    else if (h == "designated" || h == "yes" || h == "official") s[d]["g"] = h == "yes" ? "si" : "ruta";
  }
  if (is(T(t, "hgv_articulated"), "no")) s[0]["ga"] = "no";
  if (is(T(t, "trailer"), "no")) s[0]["re"] = "no";
  for (const char* k : {"hazmat", "hazmat:water"}) if (const char* v = T(t, k)) { string x = v; if (x == "no" || x == "destination" || x == "designated") s[0][!strcmp(k, "hazmat") ? "z" : "za"] = x == "no" ? "no" : x == "destination" ? "destino" : "ruta"; }
  // Categoría ADR del túnel (B a E): letra suelta u «hazmat:C=no»
  for (const char* k : {"tunnel:category", "hazmat:tunnel_category", "adr:tunnel_category"}) if (const char* v = T(t, k)) { char c = toupper(v[0]); if (c >= 'A' && c <= 'E' && strlen(v) <= 2) s[0]["tc"] = string(1, c); }
  if (!s[0].count("tc")) for (char c : {'B', 'C', 'D', 'E'}) if (is(T(t, (string("hazmat:") + c).c_str()), "no")) { s[0]["tc"] = string(1, c); break; }
  if (int v = maxspeed(T(t, "maxspeed:hgv"))) m[0]["v"] = v;
  vector<string> cond;
  for (const auto& tag : t) {
    string k = tag.key(); size_t c = k.find(":conditional");
    if (c == string::npos) continue;
    string b = k.substr(0, c);
    if (b.rfind("hgv", 0) == 0 || b.rfind("maxweight", 0) == 0 || b.rfind("maxheight", 0) == 0 || b.rfind("maxlength", 0) == 0 || b.rfind("maxaxleload", 0) == 0 || b.rfind("hazmat", 0) == 0 || b.rfind("goods", 0) == 0) cond.push_back(b + "=" + string(tag.value()).substr(0, 200));
  }
  if (is(T(t, "hgv:minaxles"), "")) {}
  std::sort(cond.begin(), cond.end());
  string o;
  auto part = [&](int d) { string p; for (auto& x : m[d]) p += (p.empty() ? "" : ",") + js(x.first) + ":" + num(x.second); for (auto& x : s[d]) p += (p.empty() ? "" : ",") + js(x.first) + ":" + js(x.second); return p; };
  o = part(0);
  for (int d = 1; d < 3; d++) { string p = part(d); if (!p.empty()) o += (o.empty() ? "" : ",") + string(d == 1 ? "\"f\":{" : "\"k\":{") + p + "}"; }
  if (!cond.empty()) { o += (o.empty() ? "" : ",") + string("\"c\":["); for (size_t i = 0; i < cond.size(); i++) o += (i ? "," : "") + js(cond[i]); o += "]"; }
  return o.empty() ? "" : "{" + o + "}";
}

// --- lectura -------------------------------------------------------------------------------------------------
struct Attr { int cls, flags, acc, one; bool bike; int maxf, maxb; string name, ref, dest, destb, lf, lb; int ferry; uint32_t truck; };
struct Way { osmium::object_id_type id; vector<osmium::object_id_type> ids; vector<P> pts; Attr a; };
struct Restr { bool only; int modes; osmium::object_id_type from; char vk; osmium::object_id_type via, to; bool skip; };
struct PlaceR { string name; int k; P p; long pop; };
struct Addr { string street, num; P p; string city; };
struct Poi { string name, cat; P p; string info, id; };
const std::map<string, int> PLACES = {{"city", 0}, {"town", 1}, {"village", 2}, {"suburb", 3}, {"neighbourhood", 4}, {"quarter", 4}, {"hamlet", 5}, {"locality", 6}};
struct Cat { const char* k; Set v; const char* c; };
const vector<Cat> CATS = {{"amenity", {"fuel"}, "fuel"}, {"amenity", {"charging_station"}, "charge"}, {"amenity", {"parking"}, "parking"}, {"amenity", {"restaurant"}, "restaurant"}, {"amenity", {"fast_food"}, "fastfood"}, {"amenity", {"cafe"}, "cafe"}, {"amenity", {"bar", "pub"}, "bar"}, {"amenity", {"pharmacy"}, "pharmacy"}, {"amenity", {"hospital"}, "er"}, {"amenity", {"clinic", "doctors"}, "clinic"}, {"amenity", {"police"}, "police"}, {"amenity", {"fire_station"}, "fire"}, {"amenity", {"post_office"}, "post"}, {"amenity", {"atm", "bank"}, "atm"}, {"amenity", {"toilets"}, "wc"}, {"shop", {"supermarket"}, "supermarket"}, {"shop", {"convenience"}, "supermarket"}, {"shop", {"bakery"}, "bakery"}, {"shop", {"mall"}, "mall"}, {"shop", {"car_repair", "tyres"}, "repair"}, {"amenity", {"car_wash"}, "carwash"}, {"tourism", {"hotel", "motel", "hostel", "guest_house", "apartment"}, "hotel"}, {"tourism", {"camp_site"}, "camping"}, {"tourism", {"museum"}, "museum"}, {"tourism", {"viewpoint"}, "viewpoint"}, {"tourism", {"attraction"}, "sight"}, {"historic", {"monument", "castle", "memorial", "ruins", "archaeological_site"}, "sight"}, {"leisure", {"park"}, "park"}, {"railway", {"station"}, "train"}, {"amenity", {"bus_station"}, "bus"}, {"aeroway", {"aerodrome"}, "airport"}, {"highway", {"services", "rest_area"}, "services"}};
const char* cat_of(const osmium::TagList& t) { for (auto& c : CATS) if (const char* v = T(t, c.k)) if (c.v.count(v)) return c.c; return nullptr; }

struct Reader : osmium::handler::Handler {
  vector<Way> ways; vector<Restr> restr; std::unordered_map<osmium::object_id_type, int> nflags; std::map<osmium::object_id_type, string> junction; std::map<osmium::object_id_type, uint32_t> ntruck;
  vector<PlaceR> places; vector<Addr> addrs; vector<Poi> pois; vector<string> trucks{"{}"}; std::unordered_map<string, uint32_t> tix;
  time_t newest = 0; double box[4] = {180, 90, -180, -90}; bool net = false;
  uint32_t truck(const osmium::TagList& t) { string r = truck_row(t); if (r.empty()) return 0; auto i = tix.find(r); if (i != tix.end()) return i->second; trucks.push_back(r); return tix[r] = trucks.size() - 1; }
  void seen(const osmium::OSMObject& o) { time_t t = o.timestamp().seconds_since_epoch(); if (t > 63072000 && t > newest) newest = t; }
  void extra(const osmium::TagList& t, P p, osmium::object_id_type id, char kind) {
    if (net) return;
    const char* name = T(t, "name");
    if (kind == 'n' && name) if (const char* pl = T(t, "place")) { auto i = PLACES.find(pl); if (i != PLACES.end()) { string q = S(T(t, "population")); bool d = !q.empty() && q.size() < 10 && std::all_of(q.begin(), q.end(), ::isdigit); places.push_back({name, i->second, p, d ? atol(q.c_str()) : 0}); } }
    const char *hn = T(t, "addr:housenumber"), *st = T(t, "addr:street"); if (!st) st = T(t, "addr:place");
    if (hn && st) { const char* c = T(t, "addr:city"); if (!c) c = T(t, "addr:postcode"); addrs.push_back({st, hn, p, S(c)}); }
    const char* c = cat_of(t); if (!c) return;
    string n = name ? name : S(T(t, "brand"));
    if (n.empty() && strcmp(c, "fuel") && strcmp(c, "charge") && strcmp(c, "parking") && strcmp(c, "wc")) return;
    string info; for (const char* k : {"opening_hours", "phone", "contact:phone", "website", "contact:website", "brand", "wheelchair", "addr:street", "addr:housenumber", "fee", "cuisine", "operator", "socket:type2", "socket:ccs", "socket:chademo", "capacity", "check_date", "hgv", "fuel:adblue", "fuel:HGV_diesel", "maxstay"}) if (const char* v = T(t, k)) info += (info.empty() ? "" : ",") + js(k) + ":" + js(v);
    pois.push_back({n, c, p, "{" + info + "}", string(1, kind) + std::to_string(id)});
  }
  void node(const osmium::Node& n) {
    seen(n); const auto& t = n.tags(); if (t.empty() || !n.location().valid()) return;
    int f = 0; const char* hw = T(t, "highway");
    if (is(hw, "traffic_signals") || is(T(t, "crossing"), "traffic_signals")) f |= N_SIGNALS;
    if (is(hw, "stop")) f |= N_STOP;
    if (is(hw, "motorway_junction")) { f |= N_JUNCTION; if (const char* r = T(t, "ref")) junction[n.id()] = r; }
    if (const char* bc = T(t, "barrier")) {
      string b = bc; bool ok = b == "cattle_grid" || b == "toll_booth" || b == "border_control" || b == "entrance" || b == "height_restrictor";
      if (b == "gate" || b == "lift_gate" || b == "swing_gate" || b == "sliding_gate") ok = !NO_ACCESS.count(S(T(t, "access"))) && !NO_ACCESS.count(S(T(t, "motor_vehicle")));
      if (YES_ACCESS.count(S(T(t, "motor_vehicle"))) || YES_ACCESS.count(S(T(t, "motorcar")))) ok = true;
      if (!ok) f |= N_BLOCK_MOTOR;
      static const Set WALK = {"stile", "turnstile", "full-height_turnstile", "kissing_gate", "wall", "fence"};
      if (WALK.count(b) && !YES_ACCESS.count(S(T(t, "bicycle")))) f |= N_BLOCK_BIKE;
      if (uint32_t k = truck(t)) ntruck[n.id()] = k;
    }
    if (f) nflags[n.id()] = f;
    extra(t, {n.location().lon(), n.location().lat()}, n.id(), 'n');
  }
  void way(const osmium::Way& w) {
    seen(w); const auto& t = w.tags(); string hw = S(T(t, "highway"));
    if (is(T(t, "route"), "ferry")) hw = "ferry";
    if (hw == "construction" || (is(T(t, "area"), "yes") && (hw == "pedestrian" || hw == "footway" || hw == "service"))) hw.clear();
    auto ci = CLS.find(hw); bool valid = true;
    vector<P> pts; vector<osmium::object_id_type> ids;
    bool isway = ci != CLS.end(), poly = !net && w.nodes().size() > 2 && (T(t, "addr:housenumber") || cat_of(t));
    if (!isway && !poly) return;
    for (const auto& n : w.nodes()) { if (!n.location().valid()) { valid = false; break; } pts.push_back({n.lon(), n.lat()}); ids.push_back(n.ref()); }
    if (!valid) return;
    if (isway && pts.size() > 1) if (int acc = access_for(t, hw)) {
      for (auto& p : pts) { box[0] = std::min(box[0], p.first); box[1] = std::min(box[1], p.second); box[2] = std::max(box[2], p.first); box[3] = std::max(box[3], p.second); }
      int f = 0; string tun = S(T(t, "tunnel"));
      if (is(T(t, "toll"), "yes") || is(T(t, "toll:motorcar"), "yes")) f |= F_TOLL;
      if (tun == "yes" || tun == "building_passage" || tun == "avalanche_protector" || tun == "culvert") f |= F_TUNNEL;
      if (T(t, "bridge") && !is(T(t, "bridge"), "no")) f |= F_BRIDGE;
      if (is(T(t, "junction"), "roundabout") || is(T(t, "junction"), "circular")) f |= F_ROUNDABOUT;
      if (hw.size() > 5 && hw.compare(hw.size() - 5, 5, "_link") == 0) f |= F_LINK;
      if (hw == "ferry") f |= F_FERRY;
      if (UNPAVED.count(S(T(t, "surface"))) || hw == "track") f |= F_UNPAVED;
      if (is(T(t, "motorroad"), "yes")) f |= F_MOTORROAD;
      for (const char* k : {"access", "motor_vehicle", "motorcar", "vehicle"}) { const char* v = T(t, k); if (is(v, "destination") || is(v, "customers")) f |= F_DESTINATION; }
      int one = oneway_of(t, hw); string cyc = S(T(t, "cycleway"));
      bool bb = is(T(t, "oneway:bicycle"), "no") || cyc.rfind("opposite", 0) == 0 || ((hw == "cycleway" || hw == "path") && one == 0);
      auto any = [&](const char* a, const char* b) { const char* v = T(t, a); return S(v ? v : (b ? T(t, b) : nullptr)); };
      string dest = any("destination", "destination:forward"), dref = any("destination:ref", "destination:ref:forward");
      string db = S(T(t, "destination:backward")), rb = S(T(t, "destination:ref:backward")); if (one == -1) { if (db.empty()) db = S(T(t, "destination")); if (rb.empty()) rb = S(T(t, "destination:ref")); }
      auto joinr = [](const string& r, const string& d) { return (r.empty() ? "" : r + ": ") + d; };
      string lf = S(T(t, "turn:lanes:forward")), lb = S(T(t, "turn:lanes:backward")); if (lf.empty() && one == 1) lf = S(T(t, "turn:lanes")); if (lb.empty() && one == -1) lb = S(T(t, "turn:lanes"));
      int mx = maxspeed(T(t, "maxspeed")), mf = maxspeed(T(t, "maxspeed:forward")), mb = maxspeed(T(t, "maxspeed:backward")), ferry = 0;
      if (hw == "ferry") if (const char* d = T(t, "duration")) { int h, m; if (sscanf(d, "%d:%d", &h, &m) == 2) ferry = std::min(65535, h * 60 + m); }
      ways.push_back({w.id(), ids, pts, {ci->second, f, acc, one, bb, mf ? mf : mx, mb ? mb : mx, S(T(t, "name")), S(T(t, "ref")), one != -1 ? joinr(dref, dest) : "", joinr(rb, db), lf, lb, ferry, truck(t)}});
    }
    if (poly) { double x = 0, y = 0; for (auto& p : pts) { x += p.first; y += p.second; } extra(t, {x / pts.size(), y / pts.size()}, w.id(), 'w'); }
  }
  void relation(const osmium::Relation& r) {
    const auto& t = r.tags(); if (!is(T(t, "type"), "restriction")) return;
    string kind; int modes = CAR | MOTO | BIKE;
    for (const char* k : {"restriction", "restriction:motorcar", "restriction:motor_vehicle", "restriction:vehicle", "restriction:bicycle"}) if (const char* v = T(t, k)) { if (!*v) continue; kind = v; if (!strcmp(k, "restriction:motorcar")) modes = CAR; else if (!strcmp(k, "restriction:motor_vehicle")) modes = CAR | MOTO; else if (!strcmp(k, "restriction:bicycle")) modes = BIKE; break; }
    if (kind.rfind("no_", 0) && kind.rfind("only_", 0)) return;
    string ex = S(T(t, "except")); auto has = [&](const char* x) { return ex.find(x) != string::npos; };
    if (has("bicycle")) modes &= ~BIKE; if (has("motorcar") || has("motor_vehicle")) modes &= ~CAR; if (has("motorcycle") || has("motor_vehicle")) modes &= ~MOTO;
    if (!modes) return;
    vector<osmium::object_id_type> from, to; vector<std::pair<char, osmium::object_id_type>> via;
    for (const auto& m : r.members()) { char k = m.type() == osmium::item_type::way ? 'w' : m.type() == osmium::item_type::node ? 'n' : 'r'; if (!strcmp(m.role(), "from") && k == 'w') from.push_back(m.ref()); if (!strcmp(m.role(), "to") && k == 'w') to.push_back(m.ref()); if (!strcmp(m.role(), "via")) via.push_back({k, m.ref()}); }
    if (from.size() != 1 || to.size() != 1 || via.empty()) return;
    bool only = kind[0] == 'o';
    if (via.size() == 1 && via[0].first != 'r') restr.push_back({only, modes, from[0], via[0].first, via[0].second, to[0], false}); else restr.push_back({false, 0, 0, ' ', 0, 0, true});
  }
};

/** Densidad de la red: nodos que comparten dos vías o son su final, por cuadros de 0,05°. */
struct Density : osmium::handler::Handler {
  std::vector<uint64_t> one, two; std::map<std::pair<int, int>, long> cells; int pass = 0;
  static void mark(std::vector<uint64_t>& v, uint64_t id) { if (id / 64 >= v.size()) v.resize(id / 64 + (1 << 20)); v[id / 64] |= 1ull << (id % 64); }
  static bool has(const std::vector<uint64_t>& v, uint64_t id) { return id / 64 < v.size() && v[id / 64] >> (id % 64) & 1; }
  void way(const osmium::Way& w) { if (pass || !T(w.tags(), "highway") || !CLS.count(T(w.tags(), "highway"))) return; size_t i = 0, n = w.nodes().size(); for (const auto& x : w.nodes()) { uint64_t id = x.ref(); if (i == 0 || i + 1 == n || has(one, id)) mark(two, id); mark(one, id); i++; } }
  void node(const osmium::Node& n) { if (pass == 1 && n.location().valid() && has(two, n.id())) cells[{(int)floor(n.location().lon() * 20), (int)floor(n.location().lat() * 20)}]++; }
};

struct Strings { std::unordered_map<string, uint32_t> ix{{"", 0}}; vector<const string*> items; Strings() { items.push_back(&ix.begin()->first); } uint32_t operator()(const string& s) { auto r = ix.emplace(s, items.size()); if (r.second) items.push_back(&r.first->first); return r.first->second; } };
struct Edge { uint32_t u, v; float len; uint32_t way; int acc; vector<P> mid; bool fwd; };
struct Seg { osmium::object_id_type a, b; long f, g; };

struct Out { string body; vector<std::pair<uint32_t, uint32_t>> toc; string names;
  void raw(const string& n, const void* d, size_t len) { while (body.size() % 8) body.push_back(0); toc.push_back({(uint32_t)body.size(), (uint32_t)len}); body.append((const char*)d, len); names += (names.empty() ? "" : ", ") + js(n); }
  template <class V> void put(const string& n, const vector<V>& v) { raw(n, v.data(), v.size() * sizeof(V)); } };

int main(int argc, char** argv) {
  if (argc < 3) { fprintf(stderr, "uso: grafo <zona.osm.pbf> <carpeta> [--contraer] [--solo-red]\n"); return 2; }
  string src = argv[1], out = argv[2]; bool contract = false; Reader rd;
  for (int i = 3; i < argc; i++) { if (!strcmp(argv[i], "--contraer")) contract = true; if (!strcmp(argv[i], "--solo-red")) rd.net = true; }
  for (size_t i = 0; i < CLASSES.size(); i++) CLS[CLASSES[i]] = i;
  for (int i = 3; i < argc; i++) if (!strcmp(argv[i], "--densidad")) {
    Density d;
    for (d.pass = 0; d.pass < 2; d.pass++) { osmium::io::Reader r{src, d.pass ? osmium::osm_entity_bits::node : osmium::osm_entity_bits::way}; osmium::apply(r, d); r.close(); }
    FILE* f = fopen((out + "/densidad.json").c_str(), "w"); if (!f) return 1; bool c = false; fputc('[', f); for (auto& x : d.cells) { fprintf(f, "%s[%d,%d,%ld]", c ? "," : "", x.first.first, x.first.second, x.second); c = true; } fputs("]", f); fclose(f); return 0;
  }
  { Index index; Locations loc{index}; loc.ignore_errors(); osmium::io::Reader r{src, osmium::osm_entity_bits::node | osmium::osm_entity_bits::way | osmium::osm_entity_bits::relation}; osmium::apply(r, loc, rd); r.close(); }
  fprintf(stderr, "leído: %zu vías, %zu restricciones, %zu portales, %zu sitios, %zu reglas de camión\n", rd.ways.size(), rd.restr.size(), rd.addrs.size(), rd.pois.size(), rd.trucks.size() - 1);

  // 1. Nodos del grafo: cruces, extremos y nodos con algo que hacer
  std::unordered_map<osmium::object_id_type, uint32_t> use; use.reserve(rd.ways.size() * 6);
  for (auto& w : rd.ways) for (size_t i = 0; i < w.ids.size(); i++) use[w.ids[i]] += i == 0 || i + 1 == w.ids.size() ? 2 : 1;
  std::unordered_set<osmium::object_id_type> special; for (auto& x : rd.nflags) special.insert(x.first); for (auto& x : rd.junction) special.insert(x.first); for (auto& x : rd.ntruck) special.insert(x.first); for (auto& x : rd.restr) if (x.vk == 'n') special.insert(x.via);
  std::unordered_map<osmium::object_id_type, uint32_t> gid; vector<int32_t> lon, lat; vector<uint8_t> nf;
  auto node_of = [&](osmium::object_id_type o, P p) { auto i = gid.find(o); if (i != gid.end()) return i->second; uint32_t g = lon.size(); gid[o] = g; lon.push_back(r6(p.first)); lat.push_back(r6(p.second)); auto f = rd.nflags.find(o); nf.push_back(f == rd.nflags.end() ? 0 : f->second); return g; };

  // 2. Tramos en los sentidos permitidos
  Strings str; vector<uint32_t> w_name, w_ref, w_dest, w_destb, w_lf, w_lb; vector<uint8_t> w_cls, w_mf, w_mb; vector<uint16_t> w_flags, w_fer; vector<uint32_t> w_trk;
  vector<Edge> E; std::unordered_map<osmium::object_id_type, vector<Seg>> by; std::unordered_map<osmium::object_id_type, uint32_t> wix;
  for (auto& w : rd.ways) {
    uint32_t wi = w_name.size(); const Attr& a = w.a; wix[w.id] = wi;
    w_name.push_back(str(a.name)); w_ref.push_back(str(a.ref)); w_dest.push_back(str(a.dest)); w_destb.push_back(str(a.destb)); w_lf.push_back(str(a.lf)); w_lb.push_back(str(a.lb));
    w_cls.push_back(a.cls); w_mf.push_back(std::min(255, a.maxf)); w_mb.push_back(std::min(255, a.maxb)); w_flags.push_back(a.flags); w_fer.push_back(a.ferry); w_trk.push_back(a.truck);
    int fa = a.one == 0 || a.one == 1 ? a.acc : a.acc & FOOT, ba = a.one == 0 || a.one == -1 ? a.acc : a.acc & FOOT;
    if (a.one == 2) fa = ba = a.acc & (FOOT | BIKE);
    if (a.bike && a.acc & BIKE) { fa |= BIKE; ba |= BIKE; }
    auto& segs = by[w.id]; size_t st = 0;
    for (size_t i = 1; i < w.ids.size(); i++) {
      if (i + 1 < w.ids.size() && use[w.ids[i]] < 2 && !special.count(w.ids[i])) continue;
      double len = 0; for (size_t k = st + 1; k <= i; k++) len += hav(w.pts[k - 1], w.pts[k]);
      uint32_t u = node_of(w.ids[st], w.pts[st]), v = node_of(w.ids[i], w.pts[i]); long f = -1, b = -1;
      if (u != v || len > 0) {
        vector<P> mid(w.pts.begin() + st + 1, w.pts.begin() + i);
        if (fa) { f = E.size(); E.push_back({u, v, (float)len, wi, fa, mid, true}); }
        if (ba) { b = E.size(); std::reverse(mid.begin(), mid.end()); E.push_back({v, u, (float)len, wi, ba, mid, false}); }
      }
      segs.push_back({w.ids[st], w.ids[i], f, b}); st = i;
    }
    vector<P>().swap(w.pts); // ya no hace falta la forma
    if (rd.net) vector<osmium::object_id_type>().swap(w.ids);
  }

  vector<std::pair<uint32_t, uint32_t>> glued; // pares de ida y vuelta después de unir
  // 2a. Red principal: tramos seguidos de la misma carretera, sin cruce de por medio, en uno solo
  if (contract) {
    size_t N0 = lon.size(); vector<uint32_t> in(N0), ou(N0); vector<char> keep(N0, 0);
    vector<std::pair<uint32_t, uint32_t>> extra_twins; std::set<osmium::object_id_type> rel; for (auto& r : rd.restr) if (!r.skip) { rel.insert(r.from); rel.insert(r.to); if (r.vk == 'w') rel.insert(r.via); }
    std::unordered_set<uint32_t> relw; for (auto id : rel) { auto i = wix.find(id); if (i != wix.end()) relw.insert(i->second); }
    for (auto& x : special) { auto i = gid.find(x); if (i != gid.end()) keep[i->second] = 1; }
    vector<vector<uint32_t>> inc(N0); for (uint32_t k = 0; k < E.size(); k++) { ou[E[k].u]++; in[E[k].v]++; inc[E[k].u].push_back(k); }
    auto same = [&](uint32_t a, uint32_t b, bool fa, bool fb) { const int I = ~(F_BRIDGE); return w_cls[a] == w_cls[b] && w_name[a] == w_name[b] && w_ref[a] == w_ref[b] && (w_flags[a] & I) == (w_flags[b] & I) && (fa ? w_mf : w_mb)[a] == (fb ? w_mf : w_mb)[b] && (fa ? w_dest : w_destb)[a] == (fb ? w_dest : w_destb)[b] && (fa ? w_lf : w_lb)[a] == (fb ? w_lf : w_lb)[b] && w_trk[a] == w_trk[b] && w_fer[a] == w_fer[b] && !relw.count(a) && !relw.count(b); };
    vector<char> dead(E.size(), 0); size_t gone = 0;
    vector<uint32_t> tw0(E.size(), NONE); for (auto& w : by) for (auto& s : w.second) if (s.f >= 0 && s.g >= 0) { tw0[s.f] = s.g; tw0[s.g] = s.f; }
    vector<vector<uint32_t>> inn(N0); for (uint32_t k = 0; k < E.size(); k++) inn[E[k].v].push_back(k);
    auto fits = [&](uint32_t a, uint32_t b) { return a != b && !dead[a] && !dead[b] && E[a].u != E[b].v && E[a].acc == E[b].acc && same(E[a].way, E[b].way, E[a].fwd, E[b].fwd); };
    // `b` se añade al final de `a` (pasando por el nodo n)
    auto glue = [&](uint32_t a, uint32_t b, uint32_t n) {
      E[a].mid.push_back({lon[n] / 1e6, lat[n] / 1e6}); E[a].mid.insert(E[a].mid.end(), E[b].mid.begin(), E[b].mid.end()); E[a].len += E[b].len;
      for (auto& x : inn[E[b].v]) if (x == b) x = a;
      E[a].v = E[b].v; dead[b] = 1; vector<P>().swap(E[b].mid); gone++;
    };
    // Lo mismo por el otro extremo: `a` se antepone a `b`, que conserva su llegada
    for (uint32_t n = 0; n < N0; n++) {
      if (keep[n]) continue;
      if (in[n] == 1 && ou[n] == 1) { uint32_t a = inn[n][0], b = inc[n][0]; if (tw0[a] == NONE && tw0[b] == NONE && fits(a, b)) glue(a, b, n); continue; }
      if (in[n] != 2 || ou[n] != 2) continue;
      // Doble sentido: u→n→w y su vuelta w→n→u van a la par
      uint32_t a = inn[n][0], a2 = tw0[a]; if (a2 == NONE || E[a2].u != n) continue;
      uint32_t b = inc[n][0] == a2 ? inc[n][1] : inc[n][0], b2 = tw0[b]; if (b2 == NONE || b == a2 || E[b2].v != n || !fits(a, b) || !fits(b2, a2)) continue;
      uint32_t u = E[a].u; glue(a, b, n); glue(b2, a2, n);
      // La vuelta unida toma la vía y el sentido de la ida, para que sigan siendo gemelos
      E[b2].way = E[a].way; E[b2].fwd = !E[a].fwd; tw0[a] = b2; tw0[b2] = a; (void)u;
      extra_twins.push_back({a, b2});
    }
    vector<long> nid(E.size(), -1); vector<Edge> E2; E2.reserve(E.size() - gone); for (size_t k = 0; k < E.size(); k++) if (!dead[k]) { nid[k] = E2.size(); E2.push_back(std::move(E[k])); }
    for (auto& w : by) for (auto& s : w.second) { if (s.f >= 0) s.f = nid[s.f]; if (s.g >= 0) s.g = nid[s.g]; }
    for (auto& x : extra_twins) if (nid[x.first] >= 0 && nid[x.second] >= 0) glued.push_back({(uint32_t)nid[x.first], (uint32_t)nid[x.second]});
    E.swap(E2);
    // Nodos que ya no usa nadie, fuera
    vector<uint32_t> nn(N0, NONE); vector<int32_t> lo2, la2; vector<uint8_t> nf2;
    auto re = [&](uint32_t& x) { if (nn[x] == NONE) { nn[x] = lo2.size(); lo2.push_back(lon[x]); la2.push_back(lat[x]); nf2.push_back(nf[x]); } x = nn[x]; };
    for (auto& e : E) { re(e.u); re(e.v); }
    for (auto i = gid.begin(); i != gid.end();) { if (nn[i->second] == NONE) i = gid.erase(i); else { i->second = nn[i->second]; ++i; } }
    lon.swap(lo2); lat.swap(la2); nf.swap(nf2);
    // Forma con menos puntos (unos 5 m de tolerancia): en la red principal no se nota
    for (auto& e : E) if (e.mid.size() > 2) {
      vector<P> p; p.push_back({lon[e.u] / 1e6, lat[e.u] / 1e6}); p.insert(p.end(), e.mid.begin(), e.mid.end()); p.push_back({lon[e.v] / 1e6, lat[e.v] / 1e6});
      vector<char> k(p.size(), 0); k[0] = k[p.size() - 1] = 1; vector<std::pair<size_t, size_t>> st{{0, p.size() - 1}}; double kx = cos(p[0].second * M_PI / 180) * 111320, ky = 111320;
      while (!st.empty()) { auto [a, b] = st.back(); st.pop_back(); double bx = (p[b].first - p[a].first) * kx, by_ = (p[b].second - p[a].second) * ky, l2 = bx * bx + by_ * by_, best = 0; size_t at = 0; for (size_t i = a + 1; i < b; i++) { double x = (p[i].first - p[a].first) * kx, y = (p[i].second - p[a].second) * ky, u = l2 > 0 ? std::max(0.0, std::min(1.0, (x * bx + y * by_) / l2)) : 0, d = hypot(x - u * bx, y - u * by_); if (d > best) { best = d; at = i; } } if (best > 5) { k[at] = 1; st.push_back({a, at}); st.push_back({at, b}); } }
      vector<P> m; for (size_t i = 1; i + 1 < p.size(); i++) if (k[i]) m.push_back(p[i]); e.mid.swap(m);
    }
    fprintf(stderr, "red principal: %zu tramos unidos, quedan %zu\n", gone, E.size());
  }

  // Orden por nodo de salida: first_out[nodo] es su primer tramo
  size_t N = lon.size(), M = E.size(); vector<uint32_t> order(M), newid(M); for (size_t i = 0; i < M; i++) order[i] = i;
  std::stable_sort(order.begin(), order.end(), [&](uint32_t a, uint32_t b) { return E[a].u != E[b].u ? E[a].u < E[b].u : E[a].v < E[b].v; });
  { vector<Edge> s; s.reserve(M); for (size_t k = 0; k < M; k++) { newid[order[k]] = k; s.push_back(std::move(E[order[k]])); } E.swap(s); }
  for (auto& w : by) for (auto& s : w.second) { if (s.f >= 0) s.f = newid[s.f]; if (s.g >= 0) s.g = newid[s.g]; }
  vector<uint32_t> first(N + 1, 0), twin(M, NONE); for (auto& e : E) first[e.u + 1]++; for (size_t i = 0; i < N; i++) first[i + 1] += first[i];
  for (auto& w : by) for (auto& s : w.second) if (s.f >= 0 && s.g >= 0) { twin[s.f] = s.g; twin[s.g] = s.f; }
  for (auto& x : glued) { uint32_t a = newid[x.first], b = newid[x.second]; if (twin[a] != NONE && twin[twin[a]] == a) twin[twin[a]] = NONE; if (twin[b] != NONE && twin[twin[b]] == b) twin[twin[b]] = NONE; twin[a] = b; twin[b] = a; }

  // 2b. Islas: trozos de red sin salida (o sin entrada) para un modo
  vector<uint8_t> island(M, 0);
  { vector<uint32_t> rs(N + 1, 0), re(M); for (auto& e : E) rs[e.v + 1]++; for (size_t i = 0; i < N; i++) rs[i + 1] += rs[i]; { vector<uint32_t> at(rs.begin(), rs.end() - 1); for (uint32_t k = 0; k < M; k++) re[at[E[k].v]++] = k; }
    const std::pair<int, int> ms[] = {{CAR, 0x10}, {BIKE, 0x20}, {FOOT, 0x40}};
    for (auto [mode, flag] : ms) {
      auto ok = [&, mode = mode](uint32_t k) { return (E[k].acc & mode) && !(mode == CAR && (nf[E[k].u] & N_BLOCK_MOTOR)); };
      vector<uint32_t> ord; ord.reserve(N); vector<char> sn(N, 0); vector<std::pair<uint32_t, uint32_t>> st;
      for (uint32_t r = 0; r < N; r++) { if (sn[r]) continue; sn[r] = 1; st.push_back({r, first[r]}); while (!st.empty()) { auto& [v, i] = st.back(); if (i < first[v + 1]) { uint32_t k = i++; if (ok(k) && !sn[E[k].v]) { sn[E[k].v] = 1; st.push_back({E[k].v, first[E[k].v]}); } } else { ord.push_back(v); st.pop_back(); } } }
      vector<int32_t> comp(N, -1); vector<uint32_t> size, q;
      for (size_t i = ord.size(); i--;) { uint32_t r = ord[i]; if (comp[r] >= 0) continue; int c = size.size(); size.push_back(0); comp[r] = c; q.push_back(r); while (!q.empty()) { uint32_t v = q.back(); q.pop_back(); size[c]++; for (uint32_t j = rs[v]; j < rs[v + 1]; j++) { uint32_t k = re[j]; if (ok(k) && comp[E[k].u] < 0) { comp[E[k].u] = c; q.push_back(E[k].u); } } } }
      uint32_t big = size.empty() ? 0 : *std::max_element(size.begin(), size.end()), lim = std::min(200u, std::max(20u, big / 200));
      for (uint32_t k = 0; k < M; k++) if (E[k].acc & mode && (comp[E[k].u] != comp[E[k].v] || size[comp[E[k].u]] < lim)) island[k] |= flag;
    } }

  // 3. Giros prohibidos
  auto entering = [&](osmium::object_id_type w, osmium::object_id_type n) { vector<uint32_t> o; for (auto& s : by[w]) { if (s.b == n && s.f >= 0) o.push_back(s.f); if (s.a == n && s.g >= 0) o.push_back(s.g); } return o; };
  auto leaving = [&](osmium::object_id_type w, osmium::object_id_type n) { vector<uint32_t> o; for (auto& s : by[w]) { if (s.a == n && s.f >= 0) o.push_back(s.f); if (s.b == n && s.g >= 0) o.push_back(s.g); } return o; };
  std::map<std::pair<uint32_t, uint32_t>, int> bans; vector<uint32_t> cx; size_t nr = 0, nvia = 0, nskip = 0, nnot = 0, nbad = 0;
  auto has = [](const vector<uint32_t>& v, uint32_t x) { return std::find(v.begin(), v.end(), x) != v.end(); };
  for (auto& r : rd.restr) {
    if (r.skip) { nbad++; continue; }
    if (!by.count(r.from) || !by.count(r.to) || (r.vk == 'w' && !by.count(r.via))) { nnot++; continue; }
    if (r.vk == 'n') {
      auto g = gid.find(r.via); if (g == gid.end()) { nskip++; continue; }
      auto fe = entering(r.from, r.via), te = leaving(r.to, r.via); if (fe.empty() || te.empty()) { nskip++; continue; }
      for (auto f : fe) if (!r.only) { for (auto t : te) bans[{f, t}] |= r.modes; } else for (uint32_t t = first[g->second]; t < first[g->second + 1]; t++) if (!has(te, t)) bans[{f, t}] |= r.modes;
      nr++;
    } else {
      auto &vs = by[r.via], &fs = by[r.from], &ts = by[r.to]; std::set<osmium::object_id_type> en{vs.front().a, vs.back().b}, fn{fs.front().a, fs.back().b}, tn{ts.front().a, ts.back().b}, j1, j2;
      for (auto x : en) { if (fn.count(x)) j1.insert(x); if (tn.count(x)) j2.insert(x); }
      if (j1.size() != 1 || j2.size() != 1 || *j1.begin() == *j2.begin()) { nskip++; continue; }
      auto a = *j1.begin(), b = *j2.begin(); auto fe = entering(r.from, a), ve = leaving(r.via, a), te = leaving(r.to, b); auto g2 = gid.find(b), g1 = gid.find(a);
      if (fe.empty() || ve.empty() || te.empty() || g2 == gid.end() || g1 == gid.end()) { nskip++; continue; }
      if (r.only) for (auto f : fe) for (uint32_t t = first[g1->second]; t < first[g1->second + 1]; t++) if (!has(ve, t)) bans[{f, t}] |= r.modes;
      for (uint32_t x : {(uint32_t)r.only, (uint32_t)r.modes, (uint32_t)fe.size(), (uint32_t)te.size(), wix[r.via], g2->second}) cx.push_back(x);
      cx.insert(cx.end(), fe.begin(), fe.end()); cx.insert(cx.end(), te.begin(), te.end()); nr++; nvia++;
    }
  }

  // 4. Rejilla para encontrar la calle más cercana
  // El recuadro cuenta también los puntos de forma: una curva puede salirse del de los cruces
  int32_t gx = INT32_MAX, gy = INT32_MAX, mx = INT32_MIN, my = INT32_MIN;
  auto grow = [&](int32_t x, int32_t y) { gx = std::min(gx, x); gy = std::min(gy, y); mx = std::max(mx, x); my = std::max(my, y); };
  for (size_t i = 0; i < N; i++) grow(lon[i], lat[i]);
  for (auto& e : E) for (auto& q : e.mid) grow(r6(q.first), r6(q.second));
  if (!N) gx = gy = mx = my = 0;
  // En la red principal (zonas muy grandes) la celda crece para que la tabla no se dispare
  long cell = 5000; while (((long)mx - gx) / cell * (((long)my - gy) / cell) > 6000000) cell *= 2;
  long gw = N ? ((long)mx - gx) / cell + 1 : 1, gh = N ? ((long)my - gy) / cell + 1 : 1; vector<std::pair<uint32_t, uint32_t>> ce;
  for (uint32_t k = 0; k < M; k++) {
    if (twin[k] != NONE && twin[k] < k) continue;
    vector<std::pair<double, double>> p{{lon[E[k].u], lat[E[k].u]}}; for (auto& q : E[k].mid) p.push_back({r6(q.first), r6(q.second)}); p.push_back({lon[E[k].v], lat[E[k].v]}); std::set<uint32_t> sn;
    for (size_t i = 0; i < p.size(); i++) { auto a = p[i], b = i + 1 < p.size() ? p[i + 1] : a; int n = std::max(1, (int)(std::max(fabs(b.first - a.first), fabs(b.second - a.second)) / (cell / 2.0))); for (int s = 0; s <= n; s++) { double x = a.first + (b.first - a.first) * s / n, y = a.second + (b.second - a.second) * s / n; uint32_t c = (long)((y - gy) / cell) * gw + (long)((x - gx) / cell); if (sn.insert(c).second) ce.push_back({c, k}); } }
  }
  std::sort(ce.begin(), ce.end()); vector<uint32_t> cs(gw * gh + 1, 0), cedges; cedges.reserve(ce.size()); for (auto& x : ce) { cs[x.first + 1]++; cedges.push_back(x.second); } for (long i = 0; i < gw * gh; i++) cs[i + 1] += cs[i];

  // 5. routing.bin
  vector<uint32_t> ef, et, ew, ss{0}; vector<float> el; vector<uint8_t> ea; vector<int32_t> sx, sy;
  for (size_t k = 0; k < M; k++) { auto& e = E[k]; ef.push_back(e.u); et.push_back(e.v); el.push_back(e.len); ew.push_back(e.way); ea.push_back(e.acc | (e.fwd ? 0x80 : 0) | island[k]); for (auto& p : e.mid) { sx.push_back(r6(p.first)); sy.push_back(r6(p.second)); } ss.push_back(sx.size()); }
  vector<uint32_t> jn, jr; for (auto& j : rd.junction) { auto i = gid.find(j.first); if (i != gid.end()) { jn.push_back(i->second); jr.push_back(str(j.second)); } }
  vector<uint32_t> bf, bt; vector<uint8_t> bm; for (auto& b : bans) { bf.push_back(b.first.first); bt.push_back(b.first.second); bm.push_back(b.second); }
  string blob; for (size_t i = 0; i < str.items.size(); i++) { if (i) blob.push_back(0); blob += *str.items[i]; }
  Out o; o.put("node_lon", lon); o.put("node_lat", lat); o.put("node_flags", nf); o.put("first_out", first); o.put("edge_to", et); o.put("edge_from", ef); o.put("edge_len", el); o.put("edge_way", ew); o.put("edge_acc", ea); o.put("edge_twin", twin); o.put("shape_start", ss); o.put("shape_lon", sx); o.put("shape_lat", sy);
  o.put("way_name", w_name); o.put("way_ref", w_ref); o.put("way_dest", w_dest); o.put("way_dest_b", w_destb); o.put("way_lanes_f", w_lf); o.put("way_lanes_b", w_lb); o.put("way_cls", w_cls); o.put("way_max_f", w_mf); o.put("way_max_b", w_mb); o.put("way_flags", w_flags); o.put("way_ferry_min", w_fer);
  o.put("junction_node", jn); o.put("junction_ref", jr); o.put("ban_from", bf); o.put("ban_to", bt); o.put("ban_modes", bm); o.put("complex", cx); o.put("cell_start", cs); o.put("cell_edges", cedges); o.raw("strings", blob.data(), blob.size());
  // Vehículos pesados: reglas distintas en una tabla; cada vía y cada nodo con barrera dice cuál le toca
  string tab = "["; for (size_t i = 0; i < rd.trucks.size(); i++) tab += (i ? "," : "") + rd.trucks[i]; tab += "]"; vector<uint32_t> tn; for (auto& x : rd.ntruck) { auto i = gid.find(x.first); if (i != gid.end()) { tn.push_back(i->second); tn.push_back(x.second); } }
  size_t nt = 0; for (auto x : w_trk) nt += x != 0; o.put("truck_way", w_trk); o.put("truck_node", tn); o.raw("truck_rules", tab.data(), tab.size());
  string cls; for (auto& c : CLASSES) cls += (cls.empty() ? "" : ", ") + js(c);
  char hb[256]; snprintf(hb, sizeof hb, "{\"format\": 1, \"nodes\": %zu, \"edges\": %zu, \"ways\": %zu, \"grid\": [%d, %d, %ld, %ld, %ld], \"classes\": [", N, M, w_name.size(), gx, gy, cell, gw, gh);
  string head = string(hb) + cls + "], \"sections\": [" + o.names + "]}"; while (head.size() % 8) head.push_back(' ');
  string bin = "ATJR"; auto u32 = [&](uint32_t x) { bin.append((const char*)&x, 4); }; u32(1); u32(head.size()); bin += head; u32(o.toc.size()); for (auto& t : o.toc) { u32(t.first); u32(t.second); } while (bin.size() % 8) bin.push_back(0); bin += o.body;
  auto write = [&](const string& n, const string& d) { FILE* f = fopen((out + "/" + n).c_str(), "wb"); if (!f || fwrite(d.data(), 1, d.size(), f) != d.size()) { fprintf(stderr, "no se puede escribir %s\n", n.c_str()); exit(1); } fclose(f); };
  write("routing.bin", bin);

  // 6. Índice de búsqueda
  size_t nstreets = 0;
  if (!rd.net) {
    Strings nm; string pl, sr, ad, po; char b[128]; auto sep = [](string& s) { if (!s.empty()) s += ","; };
    for (auto& p : rd.places) { sep(pl); snprintf(b, sizeof b, "[%u,%d,%ld,%ld,%ld]", nm(p.name), p.k, r5(p.p.first), r5(p.p.second), p.pop); pl += b; }
    // Población de cada calle: rejilla de 0,1° para no recorrerlas todas
    std::map<std::pair<int, int>, vector<uint32_t>> pg; for (uint32_t i = 0; i < rd.places.size(); i++) if (rd.places[i].k <= 4) pg[{(int)floor(rd.places[i].p.first * 10), (int)floor(rd.places[i].p.second * 10)}].push_back(i);
    auto town = [&](P p) { double bd = 1e18; const string* best = nullptr; int cx0 = floor(p.first * 10), cy0 = floor(p.second * 10); for (int r = 0; r <= 12; r++) { for (int x = cx0 - r; x <= cx0 + r; x++) for (int y = cy0 - r; y <= cy0 + r; y++) { if (std::max(abs(x - cx0), abs(y - cy0)) != r) continue; auto i = pg.find({x, y}); if (i == pg.end()) continue; for (auto k : i->second) { auto& q = rd.places[k].p; double d = (q.first - p.first) * (q.first - p.first) + (q.second - p.second) * (q.second - p.second); if (d < bd) { bd = d; best = &rd.places[k].name; } } } if (best && bd < (r * 0.1) * (r * 0.1)) break; } return best ? *best : string(); };
    struct St { P p; size_t best; }; std::map<string, vector<St>> streets; vector<std::pair<const string*, size_t>> ordn;
    // Las formas ya se soltaron: el punto medio sale de los tramos
    std::unordered_map<uint32_t, P> mid; std::unordered_map<uint32_t, float> ml; for (auto& e : E) if (e.fwd || twin[&e - &E[0]] == NONE) { if (!mid.count(e.way) || e.len > ml[e.way]) { mid[e.way] = e.mid.empty() ? P{(lon[e.u] + lon[e.v]) / 2e6, (lat[e.u] + lat[e.v]) / 2e6} : e.mid[e.mid.size() / 2]; ml[e.way] = e.len; } }
    for (auto& w : rd.ways) { if (w.a.name.empty() || w.a.cls == CLS["ferry"]) continue; auto mi = mid.find(wix[w.id]); if (mi == mid.end()) continue; P m = mi->second; auto& l = streets[w.a.name]; bool hit = false; for (auto& s : l) if (hav(s.p, m) < 1500) { if (w.ids.size() > s.best) { s.p = m; s.best = w.ids.size(); } hit = true; break; } if (!hit) l.push_back({m, w.ids.size()}); }
    for (auto& s : streets) for (auto& x : s.second) { sep(sr); snprintf(b, sizeof b, "[%u,%ld,%ld,", nm(s.first), r5(x.p.first), r5(x.p.second)); sr += b; sr += std::to_string(nm(town(x.p))) + "]"; nstreets++; }
    for (auto& a : rd.addrs) { sep(ad); ad += "[" + std::to_string(nm(a.street)) + "," + js(a.num); snprintf(b, sizeof b, ",%ld,%ld,%u]", r5(a.p.first), r5(a.p.second), nm(a.city)); ad += b; }
    for (auto& p : rd.pois) { sep(po); po += "[" + std::to_string(nm(p.name)) + "," + js(p.cat); snprintf(b, sizeof b, ",%ld,%ld,", r5(p.p.first), r5(p.p.second)); po += b + p.info + "," + js(p.id) + "]"; }
    string names; for (auto* s : nm.items) { sep(names); names += js(*s); }
    write("search.json", "{\"v\":1,\"names\":[" + names + "],\"places\":[" + pl + "],\"streets\":[" + sr + "],\"addresses\":[" + ad + "],\"pois\":[" + po + "]}");
  }
  char d[32] = ""; if (rd.newest) { tm g; gmtime_r(&rd.newest, &g); strftime(d, sizeof d, "%Y-%m-%d", &g); }
  char c[1024]; snprintf(c, sizeof c, "{\"version\": %s, \"bbox\": [%.5f, %.5f, %.5f, %.5f], \"counts\": {\"nodes\": %zu, \"edges\": %zu, \"ways\": %zu, \"bans\": %zu, \"viaWay\": %zu, \"restrictionsNotRoutable\": %zu, \"restrictionsMalformed\": %zu, \"restrictionsUnresolved\": %zu, \"streets\": %zu, \"addresses\": %zu, \"pois\": %zu, \"places\": %zu, \"truckWays\": %zu, \"truckRules\": %zu, \"truckNodes\": %zu}}\n", d[0] ? js(d).c_str() : "null", rd.box[0], rd.box[1], rd.box[2], rd.box[3], N, M, w_name.size(), bans.size(), nvia, nnot, nbad, nskip, nstreets, rd.addrs.size(), rd.pois.size(), rd.places.size(), nt, rd.trucks.size() - 1, tn.size() / 2);
  write("cuentas.json", c); fputs(c, stderr); return 0;
}
