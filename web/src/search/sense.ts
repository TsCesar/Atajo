/**
 * Lo que se quiere decir cuando no se dice con el nombre de un tipo de sitio: «chinos», «una caña», «me duele una muela»,
 * «shushi», «gasolinera en la A-66». Reglas y vocabulario general; ningún sitio concreto. Sin red: se prueba aparte.
 *
 * Una palabra puede querer decir varias cosas: entonces se dan todas, y las pantallas las enseñan separadas para elegir.
 */
import { CATEGORIES } from './catalog.ts';
import { edits, fold, sound } from './text.ts';
import { CUISINES, phrases, plainN, type Entry, type Found, wordsVersion } from './words.ts';

export interface Sense { category: string; cuisine?: string }

/** Palabras con más de un sentido, del más pedido al que menos. «Un chino» es un restaurante o un bazar. */
const SENSES: [string, string[]][] = [
  ['chino|chinos|el chino|los chinos|un chino', ['food:chinese', 'bazaar']],
  ['estacion|estaciones', ['train', 'bus', 'metro']],
  ['parada|paradas', ['busstop', 'taxi', 'metro']],
  ['puerto|puertos', ['ferry', 'marina']],
  ['mercado|mercados', ['marketplace', 'market']],
  ['pista|pistas|cancha|canchas', ['racket', 'football']],
  ['campo de deportes|campos de deportes', ['football', 'sport']],
  ['copas|unas copas|ir de copas|tomar unas copas|tomar copas|tomar una copa|salir de copas', ['bar', 'nightclub']],
  ['fiesta|salir de fiesta|ir de fiesta|de fiesta|salir de noche|marcha|ir de marcha|vida nocturna|nightlife', ['nightclub', 'bar']],
  ['banarse|donde banarse|banarme|donde banarme|nadar|donde nadar|un bano|darse un bano|darme un bano', ['pool', 'river-beach', 'beach']],
  ['mecanica', ['repair', 'carparts']],
  ['averia|coche averiado|se me ha averiado el coche|se me ha roto el coche|coche roto|el coche no arranca|no me arranca el coche|no arranca|sin bateria|me he quedado sin bateria|me he quedado tirado|tirado en la carretera', ['tow', 'repair']],
  ['urgencia|una urgencia|emergencia|emergencias|una emergencia', ['er', 'hospital']],
  ['medico|medicos|doctor|doctora|doctores|un medico|ir al medico', ['clinic', 'er']],
  ['paquete|paquetes|enviar un paquete|enviar paquete|enviar paquetes|mandar un paquete|recoger un paquete|recoger paquete|devolver un paquete', ['courier', 'post', 'locker']],
  ['gas', ['fuel', 'hardware']],
  ['naturaleza|aire libre|ir al campo|salir al campo|excursion|excursiones|hacer una excursion', ['nature', 'trail', 'picnic']],
  ['con ninos|planes con ninos|para ninos|sitios para ninos|donde llevar a los ninos', ['playground', 'themepark', 'zoo']],
  ['misa|ir a misa|rezar|donde rezar', ['church', 'mosque', 'synagogue']],
  ['deporte|deportes|hacer deporte|entrenar|donde entrenar', ['gym', 'sport', 'pool']],
  ['barco|barcos|coger un barco', ['ferry', 'marina']],
  ['autobus|autobuses|bus|buses|coger el autobus|guagua|guaguas|colectivo|colectivos|camiones de pasajeros', ['bus', 'busstop']],
  ['ropa', ['clothes', 'secondhand']],
  ['comprar|ir de compras|de compras|donde comprar|shopping', ['mall', 'shops', 'marketplace']],
];

/**
 * Cómo se pide de verdad: con verbos, con necesidades, con palabras de casa y de América. Se añaden a las del catálogo.
 * Lo que se dice igual en el catálogo no hace falta repetirlo.
 */
const SPOKEN: Record<string, string> = {
  fuel: 'gasofa|bencina|bencinera|bencineras|nafta|naftera|estacion de nafta|grifo de gasolina|bomba de gasolina|bombas de gasolina|bomba bencinera|gasolineria|gasolinerias|servicentro|servicentros|repostaje|llenar el deposito|llenar el tanque|sin gasolina|me he quedado sin gasolina|me quedo sin gasolina|me estoy quedando sin gasolina|echar gasoil|poner gasoil|echar diesel|gas station|gas stations|petrol|petrol station|petrol stations|gasoline',
  parking: 'dejar el coche|donde dejar el coche|donde dejo el coche|donde aparco|sitio para el coche|sitio para dejar el coche|aparcar el coche|estacionar el coche|parqueo|parqueos|parquear|parqueadero|parqueaderos|playa de estacionamiento|playas de estacionamiento|cochera|cocheras|aparcadero|parquin|parquins|car park|parking lot',
  food: 'comer algo|algo de comer|algo para comer|donde comemos|donde como|sitios donde comer|sitio donde comer|sitios de comer|sitio de comer|casa de comidas|casas de comidas|comida casera|menu diario|menus diarios|menu de mediodia|tengo hambre|hambre|jamar|papear|zampar|ir a comer|ir a cenar|salir a comer|salir a cenar|comer fuera|cenar fuera|cena|cenas|almuerzo|almuerzos|comida|comedor|comedores|fonda|fondas|restoran|restoranes|resto|restos bar|restaurant|restaurants|restaurante para cenar|restaurante para comer|restaurantes para cenar|restaurantes para comer|gastrobar|gastrobares|dinner|lunch|where to eat|places to eat|somewhere to eat|food',
  cafe: 'cafelito|un cafelito|cafetito|un cafetito|tomar cafe|tomarme un cafe|tomarse un cafe|merienda|meriendas|brunch|cafe de especialidad|cafeteria de especialidad|cafeterias de especialidad|coffee|coffee shop|coffee shops|breakfast',
  bar: 'caña|cañas|tomar algo|tomarme algo|tomarnos algo|beber algo|una cana|unas canas|tomar una cana|tomar unas canas|ir de canas|una cerveza|unas cervezas|cerveza|tomar una cerveza|tomar unas cervezas|birra|birras|una birra|unas birras|cana y tapa|vinos|unos vinos|ir de vinos|tomar un vino|tomar unos vinos|vermut|vermu|tomar el vermut|tomar un vermut|bareto|baretos|garito|garitos|bar de pueblo|bar de barrio|baruco|cantina|cantinas|chigre|chigres|bodeguita|bodeguitas|gastropub|a drink|drinks',
  market: 'compra|la compra|hacer compra|tienda de barrio|abarrotes|tienda de abarrotes|tiendas de abarrotes|tiendita|tienditas|colmado|colmados|autoservicio|autoservicios|badulaque|badulaques|comprar leche|comprar agua|comprar bebida|comprar comida|tienda de comestibles|tiendas de comestibles|comestibles|minimarket|minimarkets|minimercado|minimercados|supermercado grande|groceries|grocery store',
  charge: 'electrolinera|electrolineras|cargar el coche|cargar coche electrico|cargar el coche electrico|recargar el coche|recargar el coche electrico|enchufar el coche|enchufe para el coche|recarga electrica|recarga de coches electricos|carga electrica|carga rapida|recarga rapida|supercargador|supercargadores|ev charger|ev chargers|ev charging|charging station|charging stations',
  pharmacy: 'medicamentos|comprar medicamentos|comprar una medicina|pastillas|comprar pastillas|ibuprofeno|paracetamol|comprar ibuprofeno|comprar paracetamol|comprar tiritas|pharmacy|pharmacies|drugstore',
  atm: 'sacar pasta|sacar pelas|sacar efectivo|sacar plata|sacar guita|retirar dinero|retirar efectivo|efectivo|dinero en efectivo|necesito efectivo|necesito dinero|cash|atm|atms',
  bank: 'oficina bancaria|oficinas bancarias|sucursal bancaria|sucursales bancarias|ir al banco|ingresar dinero|caja de ahorros|cajas de ahorros',
  hotel: 'pasar la noche|donde pasar la noche|sitio para pasar la noche|sitios para pasar la noche|donde alojarme|donde alojarse|donde quedarme|donde quedarse a dormir|habitacion|habitaciones|una habitacion|una cama|hospedaje|hospedajes|hosteria|hosterias|posada|posadas|hospedarse|hospedarme|alojarse|a place to stay|where to sleep|where to stay|accommodation',
  wc: 'mear|donde mear|hacer pis|donde hacer pis|ir al bano|ir al wc|cuarto de bano|cuartos de bano|necesito un bano|un bano publico|un wc|toilet|toilets|restroom|restrooms|public toilet|public toilets|bathroom|bathrooms',
  er: 'urgencias medicas|urgencias hospitalarias|servicio de urgencias|puesto de socorro|casa de socorro|punto de atencion continuada|emergency room',
  hospital: 'ospital|clinica privada|clinicas privadas|maternidad|maternidades',
  police: 'poner una denuncia|denunciar|donde denunciar|me han robado|me han robado el coche|guardias civiles|picoletos|la pasma|maderos',
  repair: 'arreglar el coche|arreglar coche|reparar el coche|cambiar el aceite|cambio de aceite|cambiar aceite|revision del coche|pasar la revision|coche en el taller|mecanico de coches|mecanico de confianza|taller mecanico rapido|frenos|cambiar los frenos|garage mecanico|car repair|mechanic|mechanics|auto repair',
  tyres: 'cambiar las ruedas|cambiar una rueda|cambiar ruedas|cambiar neumaticos|pinchazo|un pinchazo|he pinchado|hemos pinchado|rueda pinchada|arreglar un pinchazo|reventon|ruedas|gomeria|gomerias|llantera|llanteras|vulcanizadora|vulcanizadoras|montallantas|hinchar las ruedas|inflar las ruedas|presion de las ruedas|tire shop|flat tire|flat tyre',
  tow: 'remolcar el coche|remolque de coches|llamar a la grua|auxilio en carretera|auxilio mecanico|coche atascado',
  itv: 'pasar la itv|pasar la inspeccion|inspeccion tecnica|estacion itv|estaciones itv|verificacion vehicular|revision tecnica|vtv|mot test',
  carwash: 'lavar coche|lavar mi coche|limpiar el coche|lavado a mano|lavado a presion|boxes de lavado|aspirar el coche',
  hair: 'cortarme el pelo|cortarse el pelo|cortar el pelo|corte de pelo|cortes de pelo|pelarme|raparme|arreglarme la barba|cortar la barba|tenirme el pelo|tenirme|mechas|barber|barbers|haircut|estetica y peluqueria',
  beauty: 'hacerme las unas|unas de gel|manicura|pedicura|depilarme|depilacion|depilacion laser|cejas|pestanas|limpieza de cara|limpieza facial|nail salon|nails',
  vet: 'mi perro esta malo|mi perro esta enfermo|mi gato esta malo|mi gato esta enfermo|perro enfermo|gato enfermo|vacunar al perro|vacunar al gato|vacunar perro|llevar al perro al veterinario|medico de animales|medico de perros|medico para perros|clinica de animales|veterinary|animal hospital',
  pets: 'pienso|pienso para perros|comida para perros|comida para gatos|comprar pienso|peluqueria canina|peluquerias caninas|peluqueria de perros|banar al perro|cortar el pelo al perro',
  dogpark: 'pasear al perro|pasear el perro|sacar al perro|donde soltar al perro|soltar al perro|zona para perros|zonas para perros',
  dentist: 'me duele una muela|me duele la muela|me duelen las muelas|dolor de muelas|me duele un diente|se me ha roto un diente|muelas|sacar una muela|empaste|empastes|limpieza dental|limpieza de boca|sacamuelas|brackets|aparato dental|aparato de los dientes',
  physio: 'me duele la espalda|dolor de espalda|me duele el cuello|contractura|contracturas|lumbago|esguince|un masajista',
  spa: 'masaje|masajes|un masaje|darme un masaje|darse un masaje|circuito de aguas|aguas termales|bano turco|sauna|saunas|relajarse|relajarme',
  optician: 'gafas|comprar gafas|gafas de sol|graduarme la vista|graduar la vista|revisar la vista|lentillas|se me han roto las gafas|lentes|lentes de contacto|glasses',
  clinic: 'consultorio|consultorios|medico de cabecera|medico de familia|pedir cita medica|ponerme una inyeccion|poner una inyeccion|vacunarme|vacunarse|doctor de cabecera|dispensario|dispensarios',
  psych: 'terapia psicologica|hablar con un psicologo|ansiedad|depresion',
  lab: 'hacerme un analisis|hacerme unos analisis|analisis de sangre|sacarme sangre|extraccion de sangre',
  laundry: 'lavar la ropa|lavar ropa|lavar una manta|lavar un edredon|secar la ropa|limpiar un traje|limpiar un abrigo|laundromat|laundry',
  locksmith: 'he perdido las llaves|me he dejado las llaves|me he quedado fuera de casa|abrir una puerta|cambiar la cerradura|cambiar el bombin|copia de llaves|copias de llaves|hacer una copia de llaves|duplicado de llaves|duplicar llaves|sacar una llave',
  plumber: 'atasco|desatascar|desatascos|se ha roto una tuberia|tuberia rota|fuga de agua|escape de agua|goteras|gotera',
  electrician: 'se ha ido la luz|no tengo luz|arreglar la luz|saltan los plomos',
  shoerepair: 'arreglar zapatos|arreglar los zapatos|reparar zapatos|poner tapas a los zapatos|zapatero remendon',
  sewing: 'arreglar ropa|arreglar un pantalon|arreglos de ropa|coger el bajo|meter el bajo|coser un boton|modista|modistas|costurera|costureras|sastre|sastres',
  phone: 'arreglar el movil|reparar el movil|reparar movil|reparacion de moviles|pantalla rota|cambiar la pantalla del movil|cargador de movil|cargador del movil|comprar un movil|funda de movil|fundas de movil|tarjeta sim|comprar una sim|sim de datos|celulares|tienda de celulares',
  computer: 'arreglar el ordenador|reparar el ordenador|reparar ordenador|reparacion de ordenadores|comprar un ordenador|computadoras|reparacion de computadoras',
  electronics: 'comprar una tele|comprar una television|comprar pilas|cascos|auriculares|comprar auriculares',
  stationery: 'fotocopias|hacer fotocopias|una fotocopia|imprimir|imprimir un documento|donde imprimir|imprimir documentos|encuadernar|material escolar|copias|copy shop',
  photographer: 'foto de carnet|fotos de carnet|foto carnet|fotos carnet|foto para el dni|fotos para el dni|fotomaton|fotomatones|revelar fotos|revelar un carrete|passport photo',
  tobacco: 'tabaco|comprar tabaco|cigarrillos|cigarros|un paquete de tabaco|pitillos|cajetilla|vapeadores|vapear|sellos|cigarettes',
  bakery: 'pan|comprar pan|una barra de pan|barra de pan|pan recien hecho|pan artesano|empanada|empanadas gallegas|bread',
  pastry: 'pasteles|tarta|tartas|comprar una tarta|tarta de cumpleanos|una tarta|bollos|bollo|croissants|croissant|dulces|cakes|cake',
  icecream: 'helado|helados|un helado|tomar un helado|comprar helado|comprar hielo|nieves|paleteria|paleterias|ice cream',
  butcher: 'comprar carne|carne|embutidos|filetes|chuletas|cochinillo',
  fishmonger: 'comprar pescado|comprar marisco|pescado fresco|marisco fresco',
  greengrocer: 'comprar fruta|fruta|frutas|verduras|comprar verdura|hortalizas|verduleria|verdulerias',
  liquor: 'comprar vino|comprar alcohol|comprar una botella de vino|hielo|alcohol|licoreria|licorerias|botilleria|botillerias|vinateria|vinaterias',
  florist: 'flores|comprar flores|un ramo|ramo de flores|un ramo de flores|flowers',
  hardware: 'tornillos|bombillas|comprar bombillas|herramientas|comprar pintura|clavos|bricolaje|tlapaleria|tlapalerias',
  bazaar: 'tienda de chinos|tiendas de chinos|tienda china|tiendas chinas|bazar chino|bazares chinos|bazar oriental|bazar|todo a cien|todo a un euro|todo a 100|todo a 1 euro|cosas baratas|tienda de todo a 100|tienda de todo a un euro',
  gifts: 'regalo|regalos|comprar un regalo|recuerdos|souvenirs|comprar recuerdos|un detalle|iman de nevera',
  clothes: 'comprar ropa|ropa de mujer|ropa de hombre|ropa barata|pantalones|camisas|camisetas|un vestido|vestidos|abrigos|trajes|vaqueros',
  shoes: 'zapatos|zapatillas|comprar zapatos|comprar zapatillas|botas|deportivas|playeras|tenis para correr',
  toys: 'juguetes|comprar juguetes|un juguete',
  books: 'libros|comprar libros|un libro|comics|libros de texto|libros usados',
  pool: 'piscina|una piscina|piscina cubierta|piscina municipal|piscina publica|alberca|albercas|pileta|piletas|hacer largos',
  gym: 'hacer pesas|pesas|musculacion|spinning|crossfit|zumba|hacer ejercicio|gym|gyms',
  racket: 'padel|jugar al padel|jugar al tenis|pista de padel|pistas de padel|pista de tenis|pistas de tenis|cancha de tenis|canchas de tenis',
  football: 'jugar al futbol|campo de futbol|campos de futbol|campo de futbol 7|cancha de futbol|canchas de futbol|futbol sala|pista de futbol sala',
  cinema: 'pelicula|peliculas|ver una pelicula|ver una peli|una peli|ir al cine|cartelera|movies|movie theater',
  theatre: 'obra de teatro|obras de teatro|ver una obra|ir al teatro|concierto|conciertos|musica en directo',
  museum: 'ir a un museo',
  library: 'estudiar|donde estudiar|sala de estudio|salas de estudio|sitio para estudiar|sitios para estudiar',
  karting: 'karts|correr en kart|coches de karts|circuito de karts|circuitos de karts|go karts|go kart|kart indoor|karting indoor|indoor karting|indoor kart|karting electrico',
  playground: 'columpios|toboganes|parque infantil|parques infantiles|parque para ninos|parques para ninos|parque de columpios|zona infantil',
  picnic: 'mesas para comer al aire libre|barbacoas publicas|hacer una barbacoa|donde hacer una barbacoa|comer en el campo',
  water: 'agua|agua potable|llenar la botella|rellenar la botella|beber agua|donde beber agua|fuente de agua|fuentes de agua|bebedero|bebederos',
  luggage: 'dejar las maletas|dejar maletas|guardar las maletas|guardar maletas|dejar el equipaje|guardar el equipaje|left luggage',
  exchange: 'cambiar dinero|cambiar moneda|cambiar divisas|cambiar euros|cambiar dolares|cambio de moneda|money exchange',
  taxi: 'un taxi|coger un taxi|pedir un taxi|necesito un taxi|vtc|remis|remises|cab',
  train: 'coger el tren|coger un tren|el tren|ave|renfe',
  metro: 'boca de metro|bocas de metro|coger el metro|el metro|subte|subway',
  rental: 'alquilar un coche barato|alquilar furgoneta|alquilar una furgoneta|renta de autos|renta de carros|alquiler de carros|alquiler de autos',
  bikerental: 'alquilar una bici|alquilar bici|alquilar bicis|alquilar una bicicleta|alquilar bicicletas|alquilar un patinete|patinetes',
  bikeshop: 'arreglar la bici|arreglar una bici|reparar la bici|taller de bicis|taller de bicicletas|talleres de bicicletas',
  motorbike: 'arreglar la moto|comprar una moto|taller de motos|talleres de motos',
  cardealer: 'comprar un coche|comprar coche|coches de segunda mano|coches usados|vender el coche|vender mi coche|compraventa de coches|coches de ocasion|vehiculos de ocasion',
  secondhand: 'segunda mano|vender cosas|comprar de segunda mano|cosas usadas|empenar|casa de empenos|casas de empenos',
  notary: 'firmar ante notario|hacer un poder|testamento|hacer testamento',
  tax: 'hacer la renta|la declaracion de la renta|declaracion de la renta|hacer la declaracion',
  jobs: 'buscar trabajo|encontrar trabajo|el paro|sellar el paro|apuntarse al paro|cobrar el paro|el inem|inem|sepe',
  office: 'renovar el dni|hacer el dni|sacar el dni|renovar el pasaporte|sacar el pasaporte|renovar el carnet de conducir|renovar el carnet|empadronarse|empadronarme|seguridad social|hacienda|trafico|jefatura de trafico',
  driving: 'sacarme el carnet|sacar el carnet|sacarse el carnet|carnet de conducir|sacar el carnet de conducir|clases de conducir|aprender a conducir',
  cemetery: 'panteon|panteones|camposanto',
  recycling: 'tirar muebles|tirar trastos|tirar un colchon|tirar un sofa|tirar escombros|tirar aceite|reciclar|donde reciclar|contenedor de ropa|contenedores de ropa',
  viewpoint: 'buenas vistas|vistas bonitas|vistas|ver el atardecer|ver la puesta de sol|puesta de sol|atardecer|sitio con vistas|sitios con vistas|sunset',
  nature: 'monte|bosque|bosques|parque natural|parques naturales|reserva natural',
  trail: 'caminar|donde caminar|hacer senderismo|andar por el monte|rutas para andar|rutas para caminar|ruta para andar|dar un paseo|pasear|donde pasear|hiking|hikes|hike',
  beach: 'playa|tomar el sol|ir a la playa|la playa',
  ski: 'esquiar|nieve|ir a la nieve|ir a esquiar|snow|snowboard',
  winery: 'cata de vinos|catas de vino|visitar una bodega|visitar bodegas|cata de vino',
  nightclub: 'bailar|donde bailar|ir a bailar|discoteca|antro|antros|boliche para bailar|clubbing',
  camping: 'acampar|donde acampar|poner la tienda|tienda de campana',
  motorhome: 'pernoctar|pernoctar en autocaravana|dormir en la furgoneta|dormir en furgoneta|dormir en la camper|vaciar el wc quimico|caravana|caravanas',
  cyber: 'internet|wifi gratis|donde hay wifi',
  insurance: 'seguro de coche|seguro del coche|contratar un seguro',
  estate: 'comprar piso|comprar un piso|alquilar piso|alquilar un piso|alquilar una casa|comprar una casa|vender mi casa',
  mover: 'hacer una mudanza|mudarme|mudarse',
  caterer: 'comida para una fiesta|catering para bodas',
  travel: 'comprar un billete de avion|billetes de avion|reservar un viaje|reservar viaje',
};

/** Cuáles hay de verdad en el catálogo. */
const known = new Set(CATEGORIES.map((c) => c.id));

let senses: Map<string, Sense[]> | null = null;
/** Todos los sentidos de una palabra que tiene varios, o null. */
export function sensesOf(s: string): Sense[] | null {
  if (!senses) {
    senses = new Map();
    for (const [w, l] of SENSES) {
      const v = l.map((x) => { const [category, cuisine] = x.split(':'); return { category, ...(cuisine ? { cuisine } : {}) }; }).filter((x) => known.has(x.category));
      for (const x of w.split('|')) senses.set(x, v);
    }
  }
  return senses.get(plainN(fold(s))) ?? null;
}

let street: Map<string, Entry> | null = null, most = 1;
/** Las palabras de la calle, aparte de las del catálogo: «flores» pide floristerías, pero en «Casa Flores» es un nombre. */
let seen = -1;
/** Con palabras nuevas, las tablas que salían de las de antes no valen. */
const fresh = () => { if (seen !== wordsVersion) { seen = wordsVersion; street = both = bySound = null; } };
function spoken(): Map<string, Entry> {
  fresh();
  if (street) return street;
  street = new Map();
  const sure = phrases();
  for (const [id, l] of Object.entries(SPOKEN)) {
    const cat = CATEGORIES.find((c) => c.id === id);
    if (cat) for (const x of l.split('|')) { const w = plainN(x); if (w && !sure.has(w) && !street.has(w)) { street.set(w, { cat }); most = Math.max(most, w.split(' ').length); } }
  }
  return street;
}
/**
 * Lo pedido con palabras de la calle: «una caña», «cortarme el pelo en Astorga», «chinos». Tiene que ser todo lo escrito, o ir
 * seguido de «en» y un sitio: «Pan de Azúcar» o «Flores Rosa» son nombres.
 */
export function saidAt(s: string): (Found & { others?: Sense[] }) | null {
  const t = spoken(), sure = phrases(), w = s.split(' ').filter(Boolean);
  for (let n = Math.min(Math.max(most, 6), w.length); n >= 1; n--) {
    const words = w.slice(0, n).join(' '), tail = w.slice(n).join(' '), en = /^(?:en|in|a|at|por) (?=\S)/.exec(tail);
    if (tail && !en) continue;
    const l = sensesOf(words), e = l ? { cat: CATEGORIES.find((c) => c.id === l[0].category)!, cuisine: l[0].cuisine } : t.get(plainN(words)) ?? null, c = e ? null : cuisineAlone(words);
    if (!e && !c) continue;
    const cat = e?.cat ?? CATEGORIES.find((x) => x.id === (CUISINES.find((x) => x.id === c)!.cat ?? 'food'))!, cuisine = (e as Entry | null)?.cuisine ?? c ?? undefined;
    if (sure.has(plainN(words)) && !l) return null;
    return { cat, ...(cuisine ? { cuisine } : {}), plural: true, words, rest: en ? tail.slice(en[0].length) : '', prep: en ? 'en' : '', ...(l && l.length > 1 ? { others: l.slice(1) } : {}) };
  }
  return null;
}

/**
 * «Italianos», «un peruano», «algo mexicano»: la cocina sola. En masculino o en plural, que es como se dice de un restaurante:
 * «Argentina» es un país y «La Francesa», un nombre.
 */
export function cuisineAlone(s: string): string | null {
  const m = /^(?:(?:un|el|los|unos|algun|resto|algo|rollo|tipo) )?(\S+(?: \S+)?)$/.exec(s);
  if (!m) return null;
  const c = CUISINES.find((x) => x.adj && new RegExp(`^(?:${x.adj.source})$`).test(m[1]));
  if (!c || c.id === 'spanish' || c.id === 'glutenfree' || c.id === 'latin') return null;
  // En femenino singular casi siempre es otra cosa, salvo con un «comida» delante, que ya se entiende
  return /[^s]a$/.test(m[1]) && !/^(?:thai|vietnamita)$/.test(m[1]) ? null : c.id;
}

export interface Near { phrase: string; entry: Entry; words: number; cost: number }
let bySound: Map<string, string> | null = null, long: string[] = [];
/**
 * El tipo de sitio que se ha querido escribir: «shushi», «farmcia», «gasolnera», «peluqeria canina». Primero lo que suena igual;
 * luego, lo que está a una letra (dos en palabras largas). Nunca con palabras cortas, que se parecen a todo.
 */
export function typeLike(s: string): Near | null {
  const all = every(), w = s.split(' ').filter(Boolean);
  if (!bySound) {
    bySound = new Map(); long = [];
    for (const p of all.keys()) { if (p.length < 4 || /\d/.test(p)) continue; const k = heard(p); if (!bySound.has(k)) bySound.set(k, p); if (p.length >= 5) long.push(p); }
  }
  let best: Near | null = null;
  for (let n = Math.min(4, w.length); n >= 1; n--) {
    const x = w.slice(0, n).join(' ');
    if (x.replace(/ /g, '').length < 5 || all.has(plainN(x))) continue;
    const same = bySound.get(heard(x));
    if (same && (!best || best.cost > 0)) best = { phrase: same, entry: all.get(same)!, words: n, cost: 0.4 };
    // Lo escrito tiene que ser largo para perdonarle dos letras, y en una frase cada palabra responde por la suya
    const max = x.length >= 9 ? 2 : 1, kx = heard(x);
    for (const p of long) {
      if (Math.abs(p.length - x.length) > max || p.split(' ').length !== n || heard(p)[0] !== kx[0]) continue;
      const e = Math.min(edits(x, p, max), edits(kx, heard(p), max) + 0.2);
      if (e > max || e === 0) continue;
      // En una palabra de cinco letras, otra consonante es otra palabra: «cañas» no son «calas»
      if (x.length === 5 && p.length === 5 && !mild(x, p)) continue;
      if (n > 1 && !x.split(' ').every((a, i) => { const b = p.split(' ')[i]; return a === b || (a.length >= 4 && edits(a, b, 2) <= (a.length >= 8 ? 2 : 1)); })) continue;
      if (!best || e / n < best.cost) best = { phrase: p, entry: all.get(p)!, words: n, cost: e / n };
    }
    if (best && best.words === n) break;
  }
  return best;
}
/** Solo cambia una vocal, o dos letras de sitio. */
function mild(a: string, b: string): boolean {
  const d = [...a].flatMap((c, i) => (c === b[i] ? [] : [i]));
  return d.length === 1 ? /[aeiou]/.test(a[d[0]]) && /[aeiou]/.test(b[d[0]]) : d.length === 2 && a[d[0]] === b[d[1]] && a[d[1]] === b[d[0]];
}
let both: Map<string, Entry> | null = null;
/** Las del catálogo y las de la calle, juntas. */
const every = (): Map<string, Entry> => { fresh(); return (both ??= new Map([...spoken(), ...phrases()])); };
const heard = (p: string) => p.split(' ').map(sound).join(' ');

/** Palabras que ya son otra cosa y no una errata: nombres de persona, de sitio o de uso corriente a una letra de un tipo de sitio. */
export const NOT_A_SLIP = new Set('plata playo casar cesar parra barra banca banda manco blanco rosal rosario carmen marina marino pinar molino puebla pueblo villar torres tores santa santo casita casona campo campos campa baros barco barcos cines cisne museo parla parque pablo'.split(' '));

/**
 * Una carretera por su nombre: «A-66», «N 630», «AP-7», «LE-331», «E70», «M25», «Autopista del Sol» no. Devuelve su nombre con guion,
 * como en los mapas, y también sin él.
 */
export function roadIn(s: string): { ref: string; before: string } | null {
  const m = /^(.*?)\s*\b(?:(?:en|de|por|a|junto a|cerca de|desde) )?(?:(?:la|el|los|las) )?(?:(?:autovia|autopista|carretera|nacional|comarcal|autobahn|autoroute|motorway|highway|autostrada|route|road|strada statale|interstate) )?(ap|[a-z]{1,3})[ -]?(\d{1,4})(?:[ ]?km.*)?$/.exec(s);
  if (!m || !m[1].trim()) return null;
  // «Zona 3», «Bar 7», «local 24» no son carreteras
  if (!ROADS.test(m[2]) || (m[3].length === 1 && !/^(a|ap|n|m|e|i|s|d|ag|cv)$/.test(m[2]))) return null;
  return { ref: `${m[2].toUpperCase()}-${m[3]}`, before: m[1].trim() };
}
/** Letras con las que empiezan las carreteras: las de la red del Estado, las autonómicas y provinciales, y las de otros países. */
const ROADS = /^(a|ap|n|nacional|e|r|m|d|b|l|k|s|t|ss|sp|sr|i|us|rn|rd|ip|ic|en|nh|ag|ac|vg|cp|dp|po|ou|lu|as|gi|ca|cv|cm|co|cu|cc|ba|bu|le|p|pa|pp|sa|sg|so|te|to|tf|gc|lp|lz|fv|gm|eh|v|va|vp|za|zp|z|hu|h|hv|ho|al|ab|av|avp|cl|cr|gr|gu|j|ja|jv|lr|ma|me|mu|na|ne|bi|gb|bv|c|gv|tv|lv|tp|ex|rm|mp|or|ei)$/;
