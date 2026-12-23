/**
 * Categorías del índice abierto (taxonomía de Overture, en inglés y con guiones bajos) → qué es en
 * español, icono y categoría de la app. Se reconoce por patrones porque la taxonomía crece con cada
 * versión; lo que no se reconoce se muestra como «Lugar» y nunca se inventa una categoría.
 */

type Rule = [RegExp, string, string, string?];
/** [patrón, en español, icono, categoría de la app] — gana la primera que encaje */
const RULES: Rule[] = [
  [/(^|_)(gas_station|fuel_station|petrol)/, 'Gasolinera', 'fuel', 'fuel'],
  [/ev_charging|charging_station|electric_vehicle_charg/, 'Cargador eléctrico', 'charging-station', 'charge'],
  [/(^|_)parking|car_park|garage_parking/, 'Aparcamiento', 'parking', 'parking'],
  [/kart/, 'Karting', 'flag-checkered', 'karting'],
  [/race_?track|racing|motor_?sport|speedway/, 'Circuito', 'flag-checkered', 'karting'],
  [/fast_food|burger|hamburger|pizza_delivery|kebab/, 'Comida rápida', 'fast-food', 'fastfood'],
  [/restaurant|steakhouse|bistro|diner|eatery|grill|tavern|sushi|asador/, 'Restaurante', 'restaurant', 'food'],
  [/coffee|(^|_)cafe|cafeteria|tea_room|bubble_tea/, 'Cafetería', 'cafe', 'cafe'],
  [/(^|_)(bar|pub|beer_bar|wine_bar|cocktail_bar|sports_bar|brewery|gastropub|lounge)($|_)/, 'Bar', 'bar', 'bar'],
  [/bakery|bakeries|patisserie|pastry/, 'Panadería', 'bakery', 'bakery'],
  [/supermarket|grocery|hypermarket|food_store|convenience/, 'Supermercado', 'grocery', 'market'],
  [/shopping_(center|centre|mall)|(^|_)mall($|_)|outlet_mall/, 'Centro comercial', 'shop', 'mall'],
  [/pharmacy|drugstore|chemist/, 'Farmacia', 'pharmacy', 'pharmacy'],
  [/emergency_room|urgent_care/, 'Urgencias', 'hospital', 'er'],
  [/hospital/, 'Hospital', 'hospital', 'hospital'],
  [/dentist|dental/, 'Dentista', 'dentist'],
  [/medical_center|health_center|clinic|doctor|general_practi|family_practice|physician|outpatient_care/, 'Centro médico', 'doctor', 'clinic'],
  [/(^|_)atm($|_)/, 'Cajero', 'bank', 'atm'],
  [/(^|_)bank|credit_union|savings/, 'Banco', 'bank', 'bank'],
  [/hotel|hostel|motel|guest_house|bed_and_breakfast|inn($|_)|resort|lodging|holiday_rental|vacation_rental|apartment_hotel|rural_house|casa_rural|cottage/, 'Alojamiento', 'lodging', 'hotel'],
  [/campground|camping|caravan|rv_park/, 'Camping', 'campsite', 'camping'],
  [/auto_?repair|car_repair|automotive_repair|mechanic|tire|tyre|auto_service|oil_change|body_shop|automotive_service/, 'Taller', 'car-repair', 'repair'],
  [/car_wash/, 'Lavado de coches', 'car', 'carwash'],
  [/car_rental|vehicle_rental/, 'Alquiler de coches', 'car-rental', 'rental'],
  [/car_dealer|automotive_dealer|auto_dealer|used_car/, 'Concesionario', 'car'],
  [/public_toilet|restroom/, 'Aseos', 'toilet', 'wc'],
  [/museum/, 'Museo', 'museum', 'museum'],
  [/art_gallery|gallery/, 'Galería', 'art-gallery'],
  [/monument|memorial|landmark|historic|castle|palace|ruins|archaeolog/, 'Lugar histórico', 'monument', 'sights'],
  [/church|cathedral|chapel|basilica|monastery|mosque|synagogue|temple|place_of_worship/, 'Lugar de culto', 'place-of-worship'],
  [/(^|_)park($|_)|garden|nature_reserve|national_park/, 'Parque', 'park', 'park'],
  [/beach/, 'Playa', 'beach', 'beach'],
  [/viewpoint|scenic|lookout/, 'Mirador', 'viewpoint', 'viewpoint'],
  [/zoo|aquarium|theme_park|amusement|water_park/, 'Ocio', 'amusement-park', 'sights'],
  [/gym|fitness|sports?_(club|center|centre|and_recreation|or_fitness|complex)|swimming|stadium|arena|tennis|paddle|padel|golf|soccer|football_field|climbing|sport_league/, 'Deporte', 'pitch', 'sport'],
  [/hiking|trail/, 'Ruta a pie', 'person-simple-walk'],
  [/mountain|peak/, 'Montaña', 'mountain'],
  [/winery|wine_cellar|bodega/, 'Bodega', 'alcohol-shop'],
  [/driving_school/, 'Autoescuela', 'car'],
  [/school|college|university|academy|kindergarten|preschool|education/, 'Centro educativo', 'school', 'school'],
  [/city_hall|town_hall|government_office/, 'Ayuntamiento', 'town-hall', 'townhall'],
  [/police/, 'Policía', 'police', 'police'],
  [/fire_station|fire_department/, 'Bomberos', 'fire-station', 'fire'],
  [/post_office|postal/, 'Correos', 'post', 'post'],
  [/train_station|railway_station/, 'Estación de tren', 'rail', 'train'],
  [/bus_station/, 'Estación de autobuses', 'bus', 'bus'],
  [/airport/, 'Aeropuerto', 'airport', 'airport'],
  [/laundr|dry_clean/, 'Lavandería', 'laundry', 'laundry'],
  [/hair|barber|beauty|nail_salon|spa($|_)/, 'Peluquería y estética', 'hairdresser'],
  [/veterinar/, 'Veterinario', 'veterinary'],
  [/hardware|diy|home_improvement/, 'Ferretería', 'hardware'],
  [/clothing|fashion|shoe/, 'Ropa y calzado', 'clothing-store'],
  [/furniture/, 'Muebles', 'furniture'],
  [/(^|_)shop|store|retail|boutique/, 'Tienda', 'shop'],
  [/lawyer|attorney|notary|accountant|insurance|real_estate|consult|agency|office/, 'Oficina', 'commercial'],
  [/_service$|_company$|contractor|manufacturer|designer|b2b|plumb|electrician|carpenter|painting|cleaning/, 'Empresa y servicios', 'commercial'],
];

/** Lo que dice el nombre cuando la categoría es genérica («Indoor Kart León» en «deporte y ocio»). */
const BY_NAME: [RegExp, string][] = [
  [/\b(go-?)?karts?\b|\bkarting/i, 'karting'],
  [/\bgasolinera\b|\bestaci[oó]n de servicio\b/i, 'fuel'],
  [/\bparking\b|\baparcamiento\b/i, 'parking'],
  [/\bfarmacia\b/i, 'pharmacy'],
];
export const appCategoryOfPlace = (cat: string, name: string) => find(cat)?.[3] ?? BY_NAME.find(([re]) => re.test(name))?.[1];
const NAME_KIND: Record<string, string> = { karting: 'Karting', fuel: 'Gasolinera', parking: 'Aparcamiento', pharmacy: 'Farmacia' };
/** Qué es, mirando también el nombre cuando la categoría es genérica. */
export function kindForPlace(cat: string, name: string): string {
  const r = find(cat);
  const byName = BY_NAME.find(([re]) => re.test(name))?.[1];
  // Una categoría concreta manda; una genérica («deporte», «tienda»…) cede ante lo que dice el nombre
  if (r?.[3] && r[3] !== 'sport') return r[1];
  return (byName && NAME_KIND[byName]) || r?.[1] || 'Lugar';
}

const find = (cat: string) => (cat ? RULES.find(([re]) => re.test(cat)) : undefined);

export const kindForOverture = (cat: string) => find(cat)?.[1] ?? 'Lugar';
export const iconForOverture = (cat: string) => find(cat)?.[2] ?? 'marker';
export const appCategoryOf = (cat: string) => find(cat)?.[3];
