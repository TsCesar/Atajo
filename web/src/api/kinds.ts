import type { Place } from '../types.ts';

/** Etiquetas de OpenStreetMap -> qué es en español, icono (Maki) y grupo de color. */
const K: Record<string, [string, string]> = {
  'amenity:restaurant': ['Restaurante', 'restaurant'], 'amenity:fast_food': ['Comida rápida', 'fast-food'], 'amenity:cafe': ['Cafetería', 'cafe'], 'amenity:bar': ['Bar', 'bar'], 'amenity:pub': ['Bar', 'beer'],
  'amenity:ice_cream': ['Heladería', 'ice-cream'], 'amenity:fuel': ['Gasolinera', 'fuel'], 'amenity:charging_station': ['Cargador eléctrico', 'charging-station'], 'amenity:parking': ['Aparcamiento', 'parking'],
  'amenity:pharmacy': ['Farmacia', 'pharmacy'], 'amenity:hospital': ['Hospital', 'hospital'], 'amenity:clinic': ['Clínica', 'hospital'], 'amenity:doctors': ['Centro médico', 'doctor'], 'amenity:dentist': ['Dentista', 'dentist'], 'amenity:veterinary': ['Veterinario', 'veterinary'],
  'amenity:bank': ['Banco', 'bank'], 'amenity:atm': ['Cajero', 'bank'], 'amenity:school': ['Colegio', 'school'], 'amenity:kindergarten': ['Escuela infantil', 'school'], 'amenity:university': ['Universidad', 'college'], 'amenity:college': ['Instituto', 'college'],
  'amenity:library': ['Biblioteca', 'library'], 'amenity:police': ['Policía', 'police'], 'amenity:fire_station': ['Bomberos', 'fire-station'], 'amenity:post_office': ['Correos', 'post'], 'amenity:townhall': ['Ayuntamiento', 'town-hall'],
  'amenity:place_of_worship': ['Lugar de culto', 'place-of-worship'], 'amenity:theatre': ['Teatro', 'theatre'], 'amenity:cinema': ['Cine', 'cinema'], 'amenity:toilets': ['Aseos', 'toilet'], 'amenity:marketplace': ['Mercado', 'grocery'],
  'amenity:nightclub': ['Discoteca', 'nightclub'], 'amenity:taxi': ['Parada de taxi', 'taxi'], 'amenity:bus_station': ['Estación de autobuses', 'bus'], 'amenity:car_rental': ['Alquiler de coches', 'car-rental'], 'amenity:car_wash': ['Lavado de coches', 'car'], 'amenity:drinking_water': ['Fuente', 'drinking-water'],
  'shop:supermarket': ['Supermercado', 'grocery'], 'shop:convenience': ['Alimentación', 'convenience'], 'shop:bakery': ['Panadería', 'bakery'], 'shop:butcher': ['Carnicería', 'slaughterhouse'], 'shop:clothes': ['Ropa', 'clothing-store'], 'shop:shoes': ['Zapatería', 'shoe'], 'shop:mall': ['Centro comercial', 'shop'], 'shop:hairdresser': ['Peluquería', 'hairdresser'], 'shop:car_repair': ['Taller', 'car-repair'], 'shop:car': ['Concesionario', 'car'], 'shop:furniture': ['Muebles', 'furniture'], 'shop:hardware': ['Ferretería', 'hardware'], 'shop:doityourself': ['Bricolaje', 'hardware'], 'shop:books': ['Librería', 'library'], 'shop:florist': ['Floristería', 'florist'], 'shop:optician': ['Óptica', 'optician'], 'shop:tyres': ['Neumáticos', 'car-repair'], 'shop:department_store': ['Grandes almacenes', 'shop'],
  'tourism:hotel': ['Hotel', 'lodging'], 'tourism:hostel': ['Albergue', 'lodging'], 'tourism:guest_house': ['Casa de huéspedes', 'lodging'], 'tourism:motel': ['Motel', 'lodging'], 'tourism:apartment': ['Apartamentos', 'lodging'], 'tourism:museum': ['Museo', 'museum'], 'tourism:attraction': ['Atracción', 'attraction'], 'tourism:viewpoint': ['Mirador', 'viewpoint'], 'tourism:gallery': ['Galería de arte', 'art-gallery'], 'tourism:zoo': ['Zoo', 'zoo'], 'tourism:theme_park': ['Parque de atracciones', 'amusement-park'], 'tourism:camp_site': ['Camping', 'campsite'], 'tourism:information': ['Información', 'information'], 'tourism:artwork': ['Obra de arte', 'art-gallery'],
  'leisure:park': ['Parque', 'park'], 'leisure:garden': ['Jardín', 'garden'], 'leisure:playground': ['Parque infantil', 'playground'], 'leisure:stadium': ['Estadio', 'stadium'], 'leisure:sports_centre': ['Polideportivo', 'pitch'], 'leisure:fitness_centre': ['Gimnasio', 'fitness-centre'], 'leisure:swimming_pool': ['Piscina', 'swimming'], 'leisure:marina': ['Puerto deportivo', 'harbor'], 'leisure:golf_course': ['Campo de golf', 'golf'], 'leisure:nature_reserve': ['Espacio natural', 'park'],
  'railway:station': ['Estación de tren', 'rail'], 'railway:halt': ['Apeadero', 'rail'], 'railway:tram_stop': ['Parada de tranvía', 'rail-light'], 'railway:subway_entrance': ['Boca de metro', 'rail-metro'], 'public_transport:station': ['Estación', 'rail'], 'highway:bus_stop': ['Parada de autobús', 'bus'], 'aeroway:aerodrome': ['Aeropuerto', 'airport'], 'aeroway:terminal': ['Terminal', 'airport'], 'highway:services': ['Área de servicio', 'highway-rest-area'], 'highway:rest_area': ['Área de descanso', 'highway-rest-area'],
  'historic:castle': ['Castillo', 'castle'], 'historic:monument': ['Monumento', 'monument'], 'historic:memorial': ['Monumento', 'monument'], 'historic:archaeological_site': ['Yacimiento', 'historic'], 'natural:beach': ['Playa', 'beach'], 'natural:peak': ['Cumbre', 'mountain'], 'natural:water': ['Lago', 'water'],
  'place:city': ['Ciudad', 'city'], 'place:town': ['Municipio', 'town'], 'place:village': ['Pueblo', 'village'], 'place:hamlet': ['Aldea', 'village'], 'place:suburb': ['Distrito', 'residential-community'], 'place:neighbourhood': ['Barrio', 'residential-community'], 'place:quarter': ['Barrio', 'residential-community'], 'place:locality': ['Paraje', 'marker'], 'place:square': ['Plaza', 'square'], 'place:island': ['Isla', 'marker'],
};
const GENERIC: Record<string, [string, string]> = {
  shop: ['Tienda', 'shop'], office: ['Oficina', 'commercial'], highway: ['Calle', 'road'], building: ['Edificio', 'building'], tourism: ['Turismo', 'attraction'], leisure: ['Ocio', 'park'],
  historic: ['Lugar histórico', 'historic'], amenity: ['Servicio', 'marker'], boundary: ['Zona', 'marker'], landuse: ['Zona', 'marker'], natural: ['Naturaleza', 'natural'], waterway: ['Río', 'water'], craft: ['Taller', 'shop'], place: ['Lugar', 'marker'],
};
const ORDER = ['amenity', 'shop', 'tourism', 'leisure', 'historic', 'railway', 'public_transport', 'aeroway', 'natural', 'place', 'highway', 'office', 'craft', 'building', 'boundary', 'landuse', 'waterway'];

export function kindOf(key: string, value: string): { kind: string; icon: string } {
  const k = K[`${key}:${value}`] ?? GENERIC[key] ?? ['Lugar', 'marker'];
  return { kind: k[0], icon: k[1] };
}

export function describe(tags: Record<string, string>): Pick<Place, 'name' | 'kind' | 'icon' | 'address' | 'tags'> {
  const key = ORDER.find((k) => tags[k] && K[`${k}:${tags[k]}`]) ?? ORDER.find((k) => tags[k]);
  const { kind, icon } = key ? kindOf(key, tags[key]) : { kind: 'Lugar', icon: 'marker' };
  const street = tags['addr:street'], num = tags['addr:housenumber'], town = tags['addr:city'];
  return {
    name: tags['name:es'] ?? tags.name ?? tags.brand ?? tags.operator ?? kind,
    kind,
    icon,
    address: street ? [num ? `${street}, ${num}` : street, town].filter(Boolean).join(', ') : undefined,
    tags,
  };
}

/** Clases de las teselas OpenMapTiles -> icono. */
export const TILE_ICON: Record<string, string> = {
  restaurant: 'restaurant', fast_food: 'fast-food', cafe: 'cafe', bar: 'bar', beer: 'beer', ice_cream: 'ice-cream', fuel: 'fuel', parking: 'parking', pharmacy: 'pharmacy', hospital: 'hospital', dentist: 'dentist', doctors: 'doctor', veterinary: 'veterinary',
  bank: 'bank', atm: 'bank', school: 'school', college: 'college', library: 'library', police: 'police', fire_station: 'fire-station', post: 'post', town_hall: 'town-hall', place_of_worship: 'place-of-worship', theatre: 'theatre', cinema: 'cinema', toilets: 'toilet',
  grocery: 'grocery', bakery: 'bakery', butcher: 'slaughterhouse', clothing_store: 'clothing-store', shop: 'shop', alcohol_shop: 'alcohol-shop', car: 'car', lodging: 'lodging', museum: 'museum', attraction: 'attraction', art_gallery: 'art-gallery', zoo: 'zoo', campsite: 'campsite', information: 'information',
  park: 'park', garden: 'garden', playground: 'playground', stadium: 'stadium', sports_centre: 'pitch', pitch: 'pitch', swimming: 'swimming', swimming_pool: 'swimming', golf: 'golf', harbor: 'harbor', railway: 'rail', bus: 'bus', airport: 'airport', castle: 'castle', monument: 'monument', cemetery: 'cemetery',
  bicycle_rental: 'bicycle-share', bicycle: 'bicycle', drinking_water: 'drinking-water', office: 'commercial', laundry: 'laundry', music: 'music', courthouse: 'town-hall', prison: 'prison', hairdresser: 'hairdresser', charging_station: 'charging-station', aerialway: 'aerialway', ferry_terminal: 'ferry', picnic_site: 'picnic-site', shelter: 'shelter',
};
export const TILE_KIND: Record<string, string> = {
  restaurant: 'Restaurante', fast_food: 'Comida rápida', cafe: 'Cafetería', bar: 'Bar', beer: 'Bar', fuel: 'Gasolinera', parking: 'Aparcamiento', pharmacy: 'Farmacia', hospital: 'Hospital', bank: 'Banco', school: 'Colegio', college: 'Universidad', library: 'Biblioteca', police: 'Policía', post: 'Correos', town_hall: 'Ayuntamiento', place_of_worship: 'Lugar de culto', theatre: 'Teatro', cinema: 'Cine', grocery: 'Supermercado', bakery: 'Panadería', clothing_store: 'Ropa', shop: 'Tienda', car: 'Automóvil', lodging: 'Alojamiento', museum: 'Museo', attraction: 'Atracción', art_gallery: 'Arte', park: 'Parque', playground: 'Parque infantil', stadium: 'Estadio', railway: 'Estación', bus: 'Parada de autobús', castle: 'Castillo', office: 'Oficina', dentist: 'Dentista', doctors: 'Centro médico',
};
