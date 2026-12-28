/**
 * Qué es cada lugar del paquete: tipo en español, icono, capa y a qué categorías de la app pertenece. Las
 * categorías siguen siendo las de la app (api/overpass.ts): sus filtros de OpenStreetMap se evalúan aquí
 * sobre las etiquetas guardadas, así que una búsqueda da lo mismo con el paquete que con OpenStreetMap en vivo.
 */
import { kindOf } from '../api/kinds.ts';
import { appCategoryOfPlace, iconForOverture, isGuild, kindForPlace } from '../search/categories.ts';
import { CATEGORIES, type Category } from '../search/catalog.ts';
import type { AtlasPlace, Layer } from './format.ts';

type Tags = Record<string, string>;
export type Test = (t: Tags) => boolean;

/** Un filtro de Overpass («[amenity=parking][access!~"private|no"]») como función sobre las etiquetas. */
export function compileFilter(f: string): Test {
  const tests: Test[] = [];
  const re = /\[\s*"?([\w:.-]+)"?\s*(?:(!=|!~|=|~)\s*(?:"([^"]*)"|([^\],]+))\s*(?:,\s*(i))?)?\s*\]/g;
  for (let m; (m = re.exec(f)); ) {
    const [, k, op, qv, v, i] = m, val = qv ?? v;
    if (!op) tests.push((t) => t[k] !== undefined);
    else if (op === '=') tests.push((t) => t[k] === val);
    else if (op === '!=') tests.push((t) => t[k] !== val);
    else {
      const r = new RegExp(val, i ? 'i' : '');
      tests.push(op === '~' ? (t) => t[k] !== undefined && r.test(t[k]) : (t) => t[k] === undefined || !r.test(t[k]));
    }
  }
  return (t) => tests.every((x) => x(t));
}

/** Etiquetas como las de OpenStreetMap: lo principal va en `cat` («amenity:pharmacy») y el resto, aparte. */
export function tagsOf(p: AtlasPlace): Tags {
  const t: Tags = { ...(p.tags ?? {}) };
  const i = p.cat.indexOf(':');
  if (i > 0 && t[p.cat.slice(0, i)] === undefined) t[p.cat.slice(0, i)] = p.cat.slice(i + 1);
  if (p.name) t.name = p.name;
  if (p.phone) t.phone = p.phone;
  if (p.web) t.website = /^https?:/i.test(p.web) ? p.web : `https://${p.web}`;
  if (p.hours) t.opening_hours = p.hours;
  if (p.brand) t.brand = p.brand;
  if (p.pc) t['addr:postcode'] = p.pc;
  if (p.wd) t.wikidata = p.wd;
  if (p.alt) t.alt_name = p.alt;
  return t;
}
export const isOsmCat = (cat: string) => cat.includes(':');

/** Capa de cada categoría de la app (donde están sus lugares). */
const LAYER_OF_APP: Record<string, Layer> = {
  fuel: 'servicios', charge: 'servicios', parking: 'servicios', pharmacy: 'servicios', hospital: 'servicios', er: 'servicios', clinic: 'servicios', atm: 'servicios', bank: 'servicios', wc: 'servicios', services: 'servicios',
  'parking-free': 'servicios', 'parking-private': 'servicios', repair: 'servicios', carwash: 'servicios', rental: 'servicios', airport: 'servicios', train: 'servicios', bus: 'servicios', police: 'servicios', fire: 'servicios', post: 'servicios', school: 'servicios', townhall: 'servicios',
  food: 'comida', fastfood: 'comida', cafe: 'comida', bar: 'comida',
  hotel: 'alojamiento', camping: 'alojamiento', motorhome: 'alojamiento',
  market: 'tiendas', bakery: 'tiendas', mall: 'tiendas', laundry: 'tiendas',
  sights: 'turismo', museum: 'turismo', viewpoint: 'turismo', park: 'turismo', beach: 'turismo', sport: 'turismo', karting: 'turismo', industrial: 'camion',
};
export const layersOfApp = (id: string): Layer[] => (id.startsWith('truck') ? ['camion'] : id === 'motorhome' ? ['alojamiento', 'servicios'] : [LAYER_OF_APP[id] ?? 'empresas']);

const SERVICE = /^(amenity:(fuel|charging_station|parking|pharmacy|hospital|clinic|doctors|dentist|veterinary|police|fire_station|atm|bank|bureau_de_change|toilets|post_office|post_depot|bus_station|ferry_terminal|townhall|courthouse|library|school|kindergarten|university|college|language_school|driving_school|music_school|car_rental|car_sharing|taxi|car_wash|vehicle_inspection|drinking_water|shower|embassy|community_centre|social_facility|nursing_home|prison|ranger_station|weighbridge|sanitary_dump_station|crematorium|funeral_hall|childcare|research_institute|training)|healthcare:.*|railway:.*|public_transport:.*|aeroway:.*|highway:(services|rest_area)|shop:(car_repair|tyres|truck_repair|motorcycle_repair)|emergency:.*)$/;
const FOOD = /^amenity:(restaurant|fast_food|cafe|bar|pub|ice_cream|food_court|biergarten|nightclub|hookah_lounge|casino)$/;
const STAY = /^tourism:(hotel|hostel|guest_house|motel|apartment|chalet|camp_site|caravan_site|alpine_hut|wilderness_hut|camp_pitch)$/;
const SHOP = /^(shop:.*|amenity:marketplace)$/;
const TOUR = /^(tourism:.*|historic:.*|natural:.*|waterway:waterfall|leisure:.*|sport:.*|amenity:(place_of_worship|theatre|cinema|arts_centre|fountain|monastery|exhibition_centre|events_venue|planetarium|public_bath|clock)|man_made:(lighthouse|tower|windmill|watermill|bridge|obelisk|observatory|adit)|building:.*|bridge:.*|heritage:.*|geological:.*|wikidata:.*)$/;

/** Capas de un lugar: casi siempre una; un hotel con restaurante está en las dos. */
export function layersOf(cat: string, name: string, tags: Tags = {}): Layer[] {
  const out = new Set<Layer>();
  if (isOsmCat(cat)) {
    const all = [cat];
    for (const k of ['amenity', 'shop', 'tourism', 'leisure', 'historic', 'healthcare', 'craft', 'office']) if (tags[k] && `${k}:${tags[k]}` !== cat) all.push(`${k}:${tags[k]}`);
    for (const c of all) {
      if (c === 'route:hiking') { out.add('turismo'); out.add('senderos'); }
      else if (c.startsWith('place:')) out.add('poblaciones');
      else if (SERVICE.test(c)) out.add('servicios');
      else if (FOOD.test(c)) out.add('comida');
      else if (STAY.test(c)) out.add('alojamiento');
      else if (SHOP.test(c)) out.add('tiendas');
      else if (TOUR.test(c)) out.add('turismo');
      else if (c === cat) out.add('empresas');
    }
    if (isTruck(cat, tags)) out.add('camion');
  } else {
    const app = appCategoryOfPlace(cat, name);
    const kind = kindForPlace(cat, name);
    if (app) out.add(LAYER_OF_APP[app] ?? 'empresas');
    else if (/^(Dentista|Veterinario|Veterinario y mascotas|Autoescuela|Oficina pública|Paquetería|Transporte|Aparcamiento de)/.test(kind)) out.add('servicios');
    else if (kind === 'Heladería') out.add('comida');
    else if (/^(Lugar de culto|Galería|Ruta a pie|Montaña|Bodega|Lugar histórico|Ocio)$/.test(kind)) out.add('turismo');
    else if (/_store$/.test(cat) || /^(Tienda|Alimentación|Ferretería|Ropa y calzado|Muebles|Peluquería y estética|Concesionario)$/.test(kind)) out.add('tiendas');
    else out.add('empresas');
    if (/truck_(stop|repair|dealer|wash|rental|parking)|freight|logistic|trucking|weigh_station|industrial_(park|estate)|distribution_(center|service)|warehous/.test(cat)) out.add('camion');
  }
  return [...out];
}

/** Lo que le sirve a un camión: aparcar, repostar con AdBlue, talleres, básculas, naves y polígonos. */
export function isTruck(cat: string, t: Tags): boolean {
  if (/^(highway:(services|rest_area)|amenity:(weighbridge|truck_stop|vehicle_inspection)|shop:(truck_repair|truck|truck_parts)|landuse:industrial|industrial:.*|office:logistics|amenity:shower)$/.test(cat)) return true;
  if (cat === 'amenity:parking') return /^(yes|designated|only|official)$/.test(t.hgv ?? '') || t.parking === 'truck' || /camion|truck|pesados/i.test(t.name ?? '');
  if (cat === 'amenity:fuel') return /^(yes|designated|only)$/.test(t.hgv ?? '') || t['fuel:adblue'] === 'yes' || t['fuel:HGV_diesel'] === 'yes';
  if (cat === 'amenity:car_wash' || cat === 'shop:car_repair' || cat === 'shop:tyres') return /^(yes|designated|only)$/.test(t.hgv ?? '') || t['service:vehicle:truck_repair'] === 'yes' || /camion|veh[ií]culo industrial|truck/i.test(t.name ?? '');
  if (/^amenity:(restaurant|fast_food)$/.test(cat)) return /^(yes|designated)$/.test(t.hgv ?? '');
  return false;
}

/** Categorías de Overture que corresponden a las de camión y a los polígonos. */
const TRUCK_OVERTURE: Record<string, RegExp> = { industrial: /(industrial|business|office|technology|science|research|corporate|commerce)_(park|estate)/, 'truck-parking': /truck_(stop|parking)/, 'truck-fuel': /truck_(stop|gas_station)/, 'truck-repair': /truck_repair|truck_tire|commercial_vehicle_repair/, 'truck-wash': /truck_wash/, 'truck-scale': /weigh_station/, 'truck-logistics': /freight|logistic|distribution_(center|service)|warehouse($|_)|trucking/, 'truck-secure': /(?!)/, 'truck-adblue': /(?!)/, 'truck-shower': /(?!)/, 'truck-food': /(?!)/ };
/** Fichas que no dicen qué son, o casi: ahí manda lo que pone en el propio nombre («Clínica Veterinaria Sur», en «tiendas»). */
const VAGUE = /^(|shopping|retail|professional_service|health_care|medical_service_organization|specialized_medical_facility|complementary_and_alternative_medicine|personal_or_beauty_service|wellness_service|corporate_or_business_office|commercial_industrial|business|services_and_business|b2b_service|home_service|housing_or_property_service|rental_service|food_and_drink|food_and_beverage_store|specialty_foods_store|arts_and_entertainment|sports_and_recreation|sport_or_recreation_club|automotive_service|travel_and_transportation|education|educational_service|community_and_government|social_or_community_service|public_health_clinic|historic_site|lodging|religious_organization|animal_or_pet_service|shop:yes|office:(yes|company)|amenity:(yes|clinic|doctors)|healthcare:(yes|clinic|doctor|alternative)|craft:yes|leisure:(yes|sports_centre)|building:yes|tourism:yes)$/;
/** Quien vende a esos sitios o los fabrica, y las escuelas del oficio: no son el sitio. */
const NOT_IT = /(^|_)(wholesalers?|manufacturers?|manufacturing|suppliers?|school|class|instructor)$/;
const SCHOOLS = new Set(['academy', 'driving', 'nursery', 'company', 'martial', 'courier']);
/** ¿El lugar es de esa categoría de la app? Con las mismas reglas que la consulta a OpenStreetMap. */
export function categoryTest(c: Pick<Category, 'id' | 'filter' | 'over' | 'say' | 'group'>): (p: AtlasPlace) => boolean {
  const tests = c.filter.map(compileFilter), { over: kind, say } = c;
  // Los tipos del catálogo: por la etiqueta, por la clase de los datos abiertos o, si la ficha no la trae, por el nombre
  // Una farmacia registrada como «dietética» sigue siendo una farmacia; un «Pabellón de Deportes» no es una tienda
  const shop = c.group === 'Compras', other = (p: AtlasPlace) => isGuild(p.name) || (c.id !== 'company' && /\bfarmacia\b/i.test(p.name));
  if (kind || say) return (p) => (isOsmCat(p.cat) ? tests.some((f) => f(tagsOf(p))) : !!kind?.test(p.cat) && (SCHOOLS.has(c.id) || !NOT_IT.test(p.cat)) && !other(p)) || (!!say && VAGUE.test(p.cat) && !(shop && p.cat.startsWith('leisure:')) && say.test(p.name) && !other(p));
  const over = TRUCK_OVERTURE[c.id];
  if (over) return (p) => (isOsmCat(p.cat) ? tests.some((f) => f(tagsOf(p))) : over.test(p.cat));
  const ids = c.id === 'food' ? ['food', 'fastfood'] : c.id === 'er' ? ['er'] : [c.id];
  return (p) => (isOsmCat(p.cat) ? tests.some((f) => f(tagsOf(p))) : ids.includes(appCategoryOfPlace(p.cat, p.name) ?? ''));
}

/** Tipo en español e icono. */
export function kindOfCat(cat: string, name: string): { kind: string; icon: string } {
  const i = cat.indexOf(':');
  if (i > 0) return kindOf(cat.slice(0, i), cat.slice(i + 1));
  const kind = kindForPlace(cat, name);
  // «Lugar» o «Empresa y servicios» no dicen nada: si el catálogo sabe qué es, se dice («Fontanero», «Psicólogo»)
  const c = BLAND.test(kind) ? finer(cat, name) : null;
  return c ? { kind: c.one ?? c.label, icon: c.icon } : { kind, icon: iconForOverture(cat, name) };
}
const BLAND = /^(Lugar|Empresa y servicios|Tienda|Oficina|Servicios|Alimentación|Ocio|Deporte|Lugar de culto|Peluquería y estética|Veterinario y mascotas|Centro educativo|Alojamiento)$/;
const fine = new Map<string, Category | null>();
function finer(cat: string, name: string): Category | null {
  if (!cat || isGuild(name)) return null;
  let c = fine.get(cat);
  if (c === undefined) fine.set(cat, (c = CATEGORIES.find((x) => x.over?.test(cat) && x.id !== 'shops' && x.id !== 'company' && (SCHOOLS.has(x.id) || !NOT_IT.test(cat))) ?? null));
  return c;
}
