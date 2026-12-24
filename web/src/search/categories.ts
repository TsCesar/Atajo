/**
 * Categorías del índice abierto (taxonomía de Overture, en inglés y con guiones bajos) → qué es en
 * español, icono y categoría de la app. Se reconoce por patrones porque la taxonomía crece con cada
 * versión; lo que no se reconoce se muestra como «Lugar» y nunca se inventa una categoría.
 */

import { AIRPORT, BUS, FIRE, HOSPITAL, POLICE, POST, TRAIN } from './critical.ts';

/**
 * Versión de estas reglas. Se sube al cambiar qué cuenta como hospital, taller, estación…: al comparar dos generaciones de un
 * país hechas con reglas distintas, una caída en esas categorías es lo que se busca y no un fallo de los datos.
 */
export const RULES_V = 4;

type Rule = [RegExp, string, string, string?];

/** Tiendas («…_store»): lo que venden, no el sitio al que recuerda su nombre («nursery_and_gardening_store» no es un parque). */
const STORES: Rule[] = [
  [/grocery|convenience|supermarket|hypermarket|imported_food/, 'Supermercado', 'grocery', 'market'],
  [/health_food|organic|vitamin|supplement/, 'Herbolario y dietética', 'shop'],
  [/drug|pharmac/, 'Farmacia', 'pharmacy', 'pharmacy'],
  [/department_store|outlet/, 'Grandes almacenes', 'shop'],
  [/clothing|fashion|shoe|lingerie|bridal|uniform/, 'Ropa y calzado', 'clothing-store'],
  [/furniture|mattress|home_goods|lighting/, 'Muebles', 'furniture'],
  [/hardware|home_improvement|building_supply|paint_store|tool/, 'Ferretería', 'hardware'],
  [/nursery|garden/, 'Vivero y jardinería', 'garden'],
  [/flower|florist/, 'Floristería', 'florist'],
  [/eyewear|optic/, 'Óptica', 'optician'],
  [/./, 'Tienda', 'shop'],
];

/** [patrón, en español, icono, categoría de la app] — gana la primera que encaje */
const RULES: Rule[] = [
  // Nombres que se parecen a otra cosa: sin esto, una residencia («re-tire-ment») salía entre los talleres y un
  // veterinario («animal_hospital»), entre los hospitales
  [/retirement|nursing_home|assisted_living|senior_(living|citizen|care)/, 'Residencia de mayores', 'residential-community'],
  [/animal_|(^|_)pet_|veterinary_(clinic|hospital)|veterinarian/, 'Veterinario y mascotas', 'veterinary'],
  [/food_bank|blood_bank|blood_and_plasma|sperm|(^|_)bankruptcy/, 'Servicios', 'commercial'],
  [/internet_cafe/, 'Cibercafé', 'commercial'],
  [/cannabis|marijuana|vape|tobacco/, 'Tienda', 'shop'],
  [/(bike|bicycle)_parking/, 'Aparcamiento de bicicletas', 'bicycle'],
  [/motorcycle_parking/, 'Aparcamiento de motos', 'parking'],
  [/park_and_ride/, 'Aparcamiento disuasorio', 'parking', 'parking'],
  [/ski_(resort|area)/, 'Estación de esquí', 'skiing', 'sport'],
  [/beer_garden/, 'Bar', 'beer', 'bar'],
  [/juice|smoothie/, 'Zumos y batidos', 'cafe', 'cafe'],
  [/salad_bar/, 'Restaurante', 'restaurant', 'food'],
  [/ice_cream|frozen_yogurt|gelato/, 'Heladería', 'ice-cream'],
  [/oxygen_bar|eyebrow|airport_lounge/, 'Servicios', 'commercial'],
  [/skate_park/, 'Pista de patinaje', 'pitch', 'sport'],
  [/mobile_home_park/, 'Zona residencial', 'residential-community'],
  [/water_park|theme_park/, 'Parque de ocio', 'amusement-park', 'sights'],
  [/amusement|play_?center|playground|atv_recreation/, 'Ocio', 'amusement-park'],
  [/horse|equestrian/, 'Hípica', 'pitch', 'sport'],
  [/beach_volleyball/, 'Deporte', 'pitch', 'sport'],
  [/race_?track|motorsport|speedway|auto_racing/, 'Circuito', 'racetrack', 'sport'],
  [/kart/, 'Karting', 'flag-checkered', 'karting'],
  [/(^|_)(gas_station|fuel_station|petrol_station)/, 'Gasolinera', 'fuel', 'fuel'],
  [/ev_charging|charging_station|electric_vehicle_charg/, 'Cargador eléctrico', 'charging-station', 'charge'],
  [/(^|_)parking|car_park|garage_parking/, 'Aparcamiento', 'parking', 'parking'],
  [/fast_food|burger|hamburger|pizza_delivery|kebab|food_truck|food_stand/, 'Comida rápida', 'fast-food', 'fastfood'],
  [/restaurant|steakhouse|bistro|diner|eatery|(^|_)grill($|_)|tavern|sushi|asador/, 'Restaurante', 'restaurant', 'food'],
  [/coffee|(^|_)cafe|cafeteria|tea_room|bubble_tea/, 'Cafetería', 'cafe', 'cafe'],
  [/(^|_)(bar|pub|beer_bar|wine_bar|cocktail_bar|sports_bar|brewery|gastropub|lounge)($|_)/, 'Bar', 'bar', 'bar'],
  [/bakery|bakeries|patisserie|pastry/, 'Panadería', 'bakery', 'bakery'],
  [/supermarket|grocery|hypermarket|convenience/, 'Supermercado', 'grocery', 'market'],
  [/butcher|fishmonger|seafood_market|deli(catessen)?($|_)|cheese_shop|farmers_market/, 'Alimentación', 'shop'],
  [/shopping_(center|centre|mall)|(^|_)mall($|_)|outlet_mall/, 'Centro comercial', 'shop', 'mall'],
  [/pharmacy|drugstore|chemist/, 'Farmacia', 'pharmacy', 'pharmacy'],
  [/emergency_room|urgent_care/, 'Urgencias', 'hospital', 'er'],
  [/hospital/, 'Hospital', 'hospital', 'hospital'],
  [/dentist|dental|orthodont/, 'Dentista', 'dentist'],
  [/medical_center|health_center|clinic|doctor|general_practi|family_practice|physician|outpatient_care/, 'Centro médico', 'doctor', 'clinic'],
  [/(^|_)atm($|_)/, 'Cajero', 'bank', 'atm'],
  [/(^|_)bank($|_)|credit_union|savings_bank/, 'Banco', 'bank', 'bank'],
  [/hotel|hostel|motel|guest_house|bed_and_breakfast|(^|_)inn($|_)|resort|lodging|holiday_rental|vacation_rental|apartment_hotel|rural_house|casa_rural|cottage/, 'Alojamiento', 'lodging', 'hotel'],
  [/campground|camping|caravan|rv_park/, 'Camping', 'campsite', 'camping'],
  [/auto_?repair|car_repair|automotive_repair|(^|_)mechanic($|_)|(^|_)tires?($|_)|tyre|auto_service|oil_change|body_shop|automotive_service|motorcycle_repair|truck_repair/, 'Taller', 'car-repair', 'repair'],
  [/car_wash/, 'Lavado de coches', 'car', 'carwash'],
  [/car_rental|vehicle_rental/, 'Alquiler de coches', 'car-rental', 'rental'],
  [/car_dealer|automotive_dealer|auto_dealer|used_car|vehicle_dealer|motorcycle_dealer|truck_dealer|rv_dealer/, 'Concesionario', 'car'],
  [/public_toilet|restroom/, 'Aseos', 'toilet', 'wc'],
  [/museum/, 'Museo', 'museum', 'museum'],
  [/art_gallery|gallery/, 'Galería', 'art-gallery'],
  [/monument|memorial|landmark|historic|castle|palace|ruins|archaeolog/, 'Lugar histórico', 'monument', 'sights'],
  [/church|cathedral|chapel|basilica|monastery|mosque|synagogue|temple|place_of_worship/, 'Lugar de culto', 'place-of-worship'],
  [/(^|_)(industrial|business|office|technology|science|research|corporate|commerce)_(park|estate)($|_)/, 'Parque empresarial', 'industry', 'industrial'],
  [/(^|_)park($|_)|botanical_garden|public_garden|community_garden|(^|_)garden$|nature_reserve/, 'Parque', 'park', 'park'],
  [/(^|_)beach$/, 'Playa', 'beach', 'beach'],
  [/viewpoint|scenic|lookout/, 'Mirador', 'viewpoint', 'viewpoint'],
  [/(^|_)zoo($|_)|aquarium/, 'Ocio', 'zoo', 'sights'],
  [/gym|fitness|sports?_(club|center|centre|and_recreation|or_fitness|complex|league|team)|swimming|stadium|arena|tennis|paddle|padel|golf|soccer|football_field|climbing/, 'Deporte', 'pitch', 'sport'],
  [/hiking|trail/, 'Ruta a pie', 'person-simple-walk'],
  [/mountain|peak/, 'Montaña', 'mountain'],
  [/winery|wine_cellar|bodega/, 'Bodega', 'alcohol-shop'],
  [/driving_school|traffic_school/, 'Autoescuela', 'car'],
  [/school|college|university|academy|kindergarten|preschool|education/, 'Centro educativo', 'school', 'school'],
  [/city_hall|town_hall/, 'Ayuntamiento', 'town-hall', 'townhall'],
  [/government_office/, 'Oficina pública', 'town-hall'],
  [/police/, 'Policía', 'police', 'police'],
  [/fire_station|fire_department/, 'Bomberos', 'fire-station', 'fire'],
  [/post_office|postal/, 'Correos', 'post', 'post'],
  [/train_station|railway_station/, 'Estación de tren', 'rail', 'train'],
  [/bus_station/, 'Estación de autobuses', 'bus', 'bus'],
  [/airport/, 'Aeropuerto', 'airport', 'airport'],
  [/laundr|dry_clean/, 'Lavandería', 'laundry', 'laundry'],
  [/hair|barber|beauty|nail_salon|(^|_)spa($|_)/, 'Peluquería y estética', 'hairdresser'],
  [/veterinar/, 'Veterinario', 'veterinary'],
  [/hardware|diy|home_improvement/, 'Ferretería', 'hardware'],
  [/clothing|fashion|shoe/, 'Ropa y calzado', 'clothing-store'],
  [/furniture/, 'Muebles', 'furniture'],
  [/gardener|landscap/, 'Jardinería', 'garden'],
  [/(^|_)shop|store|retail|boutique/, 'Tienda', 'shop'],
  [/lawyer|attorney|notary|accountant|insurance|real_estate|consult|agency|office/, 'Oficina', 'commercial'],
  [/_service$|_company$|contractor|manufacturer|designer|b2b|plumb|electrician|carpenter|painting|cleaning/, 'Empresa y servicios', 'commercial'],
];

/**
 * Empresas que venden a un tipo de sitio, no el sitio: «hospital_equipment», «restaurant_wholesale», «golf_instructor»,
 * «vacation_rental_agent». Se quedan sin categoría de la app: si no, salían al buscar hospitales, restaurantes o deporte.
 */
const TRADE = /^b2b_|(^|_)(equipment|supply|supplies|suppliers?|manufacturers?|wholesalers?|wholesale|distributors?|instructors?|trainers?|engineers?|agents?|agency|law|housing|shuttle|contractors?|consult\w*|tours?|dealers?)($|_)/;
/** «…_service» que sí son el sitio que se busca. */
const SERVICE_OK = /^(car_rental|vehicle_rental|automotive|auto|laundry|pizza_delivery|food_delivery|oil_change|truck_repair)_service$/;

/** Lo que dice el nombre cuando la categoría es genérica («Indoor Kart León» en «deporte y ocio»). */
const BY_NAME: [RegExp, string][] = [
  [/\b(go-?)?karts?\b|\bkarting/i, 'karting'],
  [/\bgasolinera\b|\bestaci[oó]n de servicio\b/i, 'fuel'],
  [/\bparking\b|\baparcamiento\b/i, 'parking'],
  [/\bfarmacia\b/i, 'pharmacy'],
];
/** Las clases en las que hace falta que lo diga también el nombre (critical.ts). */
const MUST: Record<string, { yes: RegExp; no?: RegExp; else: Rule }> = {
  hospital: { ...HOSPITAL, else: [/./, 'Centro médico', 'doctor', 'clinic'] },
  // «Pharmacy» y «drugstore» son también las droguerías alemanas y las tiendas de cosmética: allí no venden medicinas
  pharmacy: { yes: /./, no: /^(?!.*(farm[aàáâ]|pharm|apothe|apoth[eé]|apte[kc]|aptiek|apoteek|apotek|apteek|ljekarn|lekar|l[eé]k[aá]r|botika|eczane|vaistin|gy[oó]gyszer|patika|parafarm|chemist)).*(body shop|l.?occitane|\bdm\b|dm.drogerie|rossmann|\bm[uü]ller( deutschland| drogerie.*| ltd.*)?$|\bdouglas$|sephora|rituals|\bkiko\b|yves rocher|\blush\b|\bsally\b|drogeri|droguer|drogheri|drogaria e perf|perfum|parf[uü]m|cosm[eéè]ti|kosmeti|est[eé]tic|\bbeauty|belleza|\bnails?\b|nagelst|tattoo|herbolari|erboristeria|reformhaus|veterinari|tierarzt|dent(al|ist)|zahnarzt|peluquer|friseur|coiffeur|salon)/i, else: [/./, 'Salud y belleza', 'shop'] },
  fire: { ...FIRE, else: FIRM_RULE() },
  police: { ...POLICE, else: FIRM_RULE() },
  train: { ...TRAIN, else: [/./, 'Transporte', 'rail'] },
  bus: { ...BUS, else: [/./, 'Transporte', 'bus'] },
  airport: { ...AIRPORT, else: [/./, 'Lugar', 'marker'] },
  post: { ...POST, else: [/./, 'Paquetería', 'post'] },
  atm: { yes: /./, no: /bitcoin|cripto|crypto|\bbtc\b/i, else: FIRM_RULE() },
};
function FIRM_RULE(): Rule { return [/./, 'Empresa y servicios', 'commercial']; }
/** Clase que le toca de verdad a un lugar por su categoría de origen y su nombre. */
const placed = (cat: string, name: string): Rule | undefined => {
  // La «İ» turca no es la «i» para las expresiones regulares: «İtfaiye» se quedaba sin ser un parque de bomberos
  const r = find(cat), m = r?.[3] ? MUST[r[3]] : undefined, n = m && name.replace(/İ/g, 'I');
  return m && n && (!m.yes.test(n) || m.no?.test(n)) ? m.else : r;
};

export const appCategoryOfPlace = (cat: string, name: string) => {
  const own = placed(cat, name)?.[3];
  // Una clase concreta manda; en una genérica («deporte») o sin clase, lo que dice el nombre
  return own && own !== 'sport' ? own : BY_NAME.find(([re]) => re.test(name))?.[1] ?? own;
};
const NAME_KIND: Record<string, string> = { karting: 'Karting', fuel: 'Gasolinera', parking: 'Aparcamiento', pharmacy: 'Farmacia' };
/** Qué es, mirando también el nombre cuando la categoría es genérica. */
export function kindForPlace(cat: string, name: string): string {
  const r = placed(cat, name);
  const byName = BY_NAME.find(([re]) => re.test(name))?.[1];
  // Una categoría concreta manda; una genérica («deporte», «tienda»…) cede ante lo que dice el nombre
  if (r?.[3] && r[3] !== 'sport') return r[1];
  return (byName && NAME_KIND[byName]) || r?.[1] || 'Lugar';
}

const FIRM: Rule = [/./, 'Empresa y servicios', 'commercial'];
const known = new Map<string, Rule | undefined>();
const find = (cat: string): Rule | undefined => {
  if (!cat) return undefined;
  if (known.has(cat)) return known.get(cat);
  let r = /_store$/.test(cat) ? STORES.find(([re]) => re.test(cat)) : RULES.find(([re]) => re.test(cat));
  // «tire_dealer_and_repair» es un taller; un concesionario conserva su nombre, que no lleva categoría de la app
  if (r?.[3] && !/_repair$/.test(cat) && (TRADE.test(cat) || (/_service$/.test(cat) && !SERVICE_OK.test(cat)))) r = FIRM;
  known.set(cat, r);
  return r;
};

export const kindForOverture = (cat: string) => find(cat)?.[1] ?? 'Lugar';
export const iconForOverture = (cat: string, name = '') => placed(cat, name)?.[2] ?? 'marker';
export const appCategoryOf = (cat: string) => find(cat)?.[3];
