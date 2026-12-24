import { fold } from './text.ts';

/**
 * Los sitios de cada tipo, con la palabra que se usa allí. Quien está en Berlín escribe lo que ve en el letrero («Apotheke»), y
 * quien está en Barcelona, «farmàcies a prop». Solo cuenta si es lo único escrito, o si detrás va «cerca» o «en tal sitio»: con
 * otra palabra al lado ya es un nombre («Apotheke am Markt», «Restaurant Botín») y se busca como tal. Se pasa a la palabra
 * española y sigue el camino de siempre. Los que se escriben igual en español no hacen falta aquí.
 */
const WORDS: Record<string, string> = {
  farmacias: 'pharmacy|pharmacies|drugstore|drugstores|drug store|chemist|chemists|apotheke|apotheken|pharmacie|farmacie|farmacies|farmazia|farmaziak|apotheek|apotek|apoteket|apteka|apteki|lekarna|lekaren|lekarny|gyogyszertar|eczane|botika',
  gasolineras: 'gas station|gas stations|petrol station|petrol stations|filling station|filling stations|tankstelle|tankstellen|station service|stations service|station essence|benzinaio|benzinai|distributore di benzina|stazione di servizio|posto de gasolina|postos de gasolina|posto de combustivel|bomba de gasolina|bombas de gasolina|gasolineira|gasolineiras|benzinera|benzineres|gasolindegia|gasolindegiak|tankstation|benzinestation|stacja benzynowa|stacja paliw|bensinstation|bensinstasjon|benzinkut|cerpaci stanice|benzin istasyonu|benzinarie',
  cargadores: 'ev charger|ev chargers|ev charging|ev charging station|charging station|charging stations|charging point|charging points|ladestation|ladestationen|ladesaule|ladesaulen|borne de recharge|bornes de recharge|borne electrique|bornes electriques|colonnina di ricarica|colonnine di ricarica|colonnine|punt de recarrega|punts de recarrega|posto de carregamento|postos de carregamento|laadpaal|laadpalen|kargagailua|kargagailuak',
  supermercados: 'supermarket|supermarkets|grocery|groceries|grocery store|grocery stores|supermarkt|supermarkte|supermarkten|supermarche|supermarches|supermercato|supermercati|supermercat|supermercats|supermerkatua|supermerkatuak|supermarked|supermarknad|sklep spozywczy',
  hoteles: 'hotels|hostel|hostels|albergo|alberghi|unterkunft|unterkunfte|hebergement|hotela|hotelak|hoteis|gasthof|gasthaus',
  restaurantes: 'restaurant|restaurants|ristorante|ristoranti|jatetxe|jatetxea|jatetxeak|restaurang|restauranger|restauracja|restauracje|restaurace|etterem|lokanta|places to eat|gaststatte|gaststatten|wirtshaus|ou manger|dove mangiare|on menjar',
  bares: 'bars|pub|pubs|kneipe|kneipen|taverna|taberna|tabernak|botecos',
  cafeterias: 'coffee|coffee shop|coffee shops|coffeeshop|kaffee|kaffeehaus|cafes|caffe|caffetteria|kavarna|kawiarnia|kafetegia|kafetegiak|cafeteries|salon de the',
  aparcamientos: 'car park|car parks|parking lot|parking lots|parking garage|parkplatz|parkplatze|parkhaus|parkhauser|parcheggio|parcheggi|estacionamento|estacionamentos|aparcament|aparcaments|aparcadoiro|aparcadoiros|aparkalekua|aparkalekuak|parkeerplaats|parkeergarage|parkering|parkoviste|otopark',
  cajeros: 'atm|atms|cash machine|cash machines|cashpoint|geldautomat|geldautomaten|bankomat|bancomat|distributeur|distributeur de billets|distributeurs de billets|multibanco|caixa multibanco|caixa eletronico|caixer|caixers|caixer automatic|caixers automatics|kutxazaina|kutxazainak|geldautomaat|pinautomaat',
  bancos: 'bank|banks|banken|banque|banques|banche|bancs|bankua|bankuak',
  hospitales: 'hospitals|krankenhaus|krankenhauser|hopital|hopitaux|ospedale|ospedali|ziekenhuis|ziekenhuizen|ospitale|ospitalea|ospitaleak|hospitais|szpital|nemocnice|korhaz|sykehus|sjukhus|sygehus|hastane',
  urgencias: 'emergency room|accident and emergency|notaufnahme|urgence|urgences|pronto soccorso|urgencies|urxencias|larrialdiak|spoedeisende hulp',
  'centros de salud': 'health centre|health center|clinic|clinics|arztpraxis|arzt|centre de sante|centre medical|medecin|centro de saude|centros de saude|centre d atencio primaria|osasun zentroa|huisarts',
  'estaciones de tren': 'train station|train stations|railway station|railway stations|bahnhof|bahnhofe|gare|gares|gare sncf|stazione|stazioni|stazione ferroviaria|stazione dei treni|stazione treni|estacao de comboios|estacao ferroviaria|estacions de tren|estacio de tren|tren geltokia|treinstation|station de train|dworzec|dworzec kolejowy|nadrazi|vasutallomas|jernbanestation|tagstation|tren istasyonu',
  'estaciones de autobus': 'bus station|bus stations|coach station|busbahnhof|gare routiere|autostazione|stazione degli autobus|rodoviaria|terminal rodoviario|estacio d autobusos|autobus geltokia|busstation|dworzec autobusowy|autobusove nadrazi|otogar',
  aeropuertos: 'airport|airports|flughafen|aeroport|aeroports|aeroporto|aeroporti|aeroportos|aireportua|luchthaven|vliegveld|lotnisko|letiste|repuloter|flyplass|flygplats|lufthavn|havalimani',
  museos: 'museum|museums|museen|musee|musees|musei|museu|museus|museoa|museoak|musea|muzeum|muzea|museer|muzeu',
  panaderias: 'bakery|bakeries|backerei|backereien|boulangerie|boulangeries|panetteria|panificio|panetterie|padaria|padarias|forn|forn de pa|fleca|fleques|okindegia|okindegiak|bakkerij|piekarnia|pekarna|pekseg|bageri',
  aseos: 'toilet|toilets|public toilet|public toilets|restroom|restrooms|bathroom|bathrooms|toilette|toiletten|toilettes|bagno|bagni|bagni pubblici|servizi igienici|casa de banho|casas de banho|banheiro|banheiros|lavabo|lavabos|lavabos publics|komuna|komunak|toaleta|toalety|tuvalet',
  playas: 'beach|beaches|plage|plages|spiaggia|spiagge|praia|praias|platja|platges|hondartza|hondartzak|plaja',
  parques: 'park|parks|parc|parcs|parco|parchi|parkea|parkeak',
  miradores: 'viewpoint|viewpoints|lookout|aussichtspunkt|aussichtspunkte|belvedere|belvederes|point de vue|points de vue|miradouro|miradouros|begiratokia|begiratokiak|punto panoramico|punti panoramici',
  campings: 'campsite|campsites|campground|campgrounds|rv park|campingplatz|campingplatze|campeggio|campeggi|parque de campismo|parques de campismo|kanpina|kanpinak|kemping|kempingy',
  'areas de autocaravanas': 'motorhome parking|motorhome area|wohnmobilstellplatz|wohnmobilstellplatze|stellplatz|stellplatze|aire de camping car|aires de camping car|area camper|aree camper|area de autocaravanas|area d autocaravanes|camperplaats|camperplaatsen',
  talleres: 'car repair|car repairs|auto repair|mechanic|mechanics|autowerkstatt|autowerkstatten|garage automobile|garagiste|autofficina|autofficine|meccanico|oficina mecanica|oficinas mecanicas|taller mecanic|tallers|tailerra|tailerrak|garagebedrijf|autoriparazioni|warsztat samochodowy',
  'centros comerciales': 'mall|malls|shopping mall|shopping malls|shopping centre|shopping centres|shopping center|shopping centers|einkaufszentrum|einkaufszentren|centre commercial|centres commerciaux|centro commerciale|centri commerciali|centres comercials|merkataritza gunea|winkelcentrum|galeria handlowa',
  gimnasios: 'gym|gyms|fitnessstudio|fitnessstudios|salle de sport|salles de sport|palestra|palestre|ginasio|ginasios|academia de ginastica|gimnas|gimnasos|gimnasioa|gimnasioak|sportschool|silownia',
  piscinas: 'swimming pool|swimming pools|schwimmbad|schwimmbader|hallenbad|freibad|piscine|piscines|igerilekua|igerilekuak|zwembad',
  'comida rapida': 'fast food|takeaway|takeout|schnellimbiss|imbiss|restauration rapide|menjar rapid|janari lasterra',
  policia: 'police|police station|polizei|polizeirevier|polizia|carabinieri|commissariat|gendarmerie|politie|policja|policie|politi|ertzaintza|mossos|mossos d esquadra',
  correos: 'post office|post offices|postamt|bureau de poste|la poste|ufficio postale|uffici postali|poste italiane|correus|oficina de correus|estacao de correios|posta bulegoa|postkantoor|poczta',
  ayuntamientos: 'town hall|city hall|rathaus|mairie|hotel de ville|camara municipal|ajuntament|ajuntaments|concello|udaletxe|udaletxea|stadhuis|gemeentehuis|radnice|ratusz',
  colegios: 'school|schools|schule|schulen|ecole|ecoles|scuola|scuole|escola|escolas|escoles|ikastetxea|ikastetxeak|ikastola|ikastolak|szkola|skola',
};

/** Otros alfabetos: `fold` se queda solo con letras latinas, así que se comparan tal cual. */
const SCRIPTS: Record<string, string> = {
  farmacias: 'аптека|аптеки|аптеката|φαρμακείο|φαρμακεία|薬局|ドラッグストア|药店|藥局|药房|약국|صيدلية|בית מרקחת|ร้านขายยา',
  gasolineras: 'азс|заправка|автозаправка|бензиностанция|πρατήριο καυσίμων|βενζινάδικο|ガソリンスタンド|加油站|주유소|محطة وقود|محطة بنزين|תחנת דלק|ปั๊มน้ำมัน',
  supermercados: 'супермаркет|σούπερ μάρκετ|スーパー|スーパーマーケット|超市|슈퍼마켓|سوبرماركت|סופרמרקט|ซูเปอร์มาร์เก็ต',
  hoteles: 'отель|отели|гостиница|хотел|ξενοδοχείο|ξενοδοχεία|ホテル|酒店|宾馆|호텔|فندق|فنادق|מלון|โรงแรม',
  restaurantes: 'ресторан|рестораны|ресторант|εστιατόριο|εστιατόρια|ταβέρνα|レストラン|餐厅|餐廳|식당|레스토랑|مطعم|مطاعم|מסעדה|מסעדות|ร้านอาหาร',
  cafeterias: 'кафе|кофейня|καφετέρια|καφέ|カフェ|喫茶店|咖啡厅|咖啡店|카페|مقهى|בית קפה|ร้านกาแฟ',
  aparcamientos: 'парковка|паркинг|πάρκινγκ|駐車場|停车场|停車場|주차장|موقف سيارات|חניון|חניה|ที่จอดรถ',
  cajeros: 'банкомат|банкоматы|ατμ|自动取款机|현금인출기|صراف آلي|כספומט|ตู้เอทีเอ็ม',
  hospitales: 'больница|болница|лікарня|νοσοκομείο|病院|医院|醫院|병원|مستشفى|בית חולים|โรงพยาบาล',
  'estaciones de tren': 'вокзал|жд вокзал|гара|σιδηροδρομικός σταθμός|駅|火车站|火車站|기차역|محطة القطار|תחנת רכבת|สถานีรถไฟ',
  aeropuertos: 'аэропорт|летище|аеропорт|αεροδρόμιο|空港|机场|機場|공항|مطار|שדה תעופה|สนามบิน',
  museos: 'музей|музеи|μουσείο|μουσεία|美術館|博物館|博物馆|박물관|미술관|متحف|מוזיאון|พิพิธภัณฑ์',
  aseos: 'туалет|тоалетна|τουαλέτα|トイレ|厕所|洗手间|화장실|حمام|שירותים|ห้องน้ำ',
  playas: 'пляж|плаж|παραλία|παραλίες|ビーチ|海滩|해변|شاطئ|חוף|ชายหาด',
  policia: 'полиция|αστυνομία|警察|交番|警察局|경찰서|الشرطة|משטרה|สถานีตำรวจ',
};

const table = (r: Record<string, string>, norm: (s: string) => string) => {
  const m = new Map<string, string>();
  for (const es in r) for (const w of r[es].split('|')) if (w) m.set(norm(w), es);
  return m;
};
const low = (s: string) => s.normalize('NFC').toLowerCase().trim();
let latin: Map<string, string>, other: Map<string, string>;

const NEAR = /^(.+?)\s+(?:near me|nearby|near here|close to me|close by|around me|around here|open now|in der nahe|in meiner nahe|hier in der nahe|pres de moi|pres d ici|pres dici|a proximite|autour de moi|vicino a me|qui vicino|nelle vicinanze|perto de mim|perto daqui|aqui perto|perto|a prop|a prop meu|prop de mi|aprop|preto de min|preto|hemendik gertu|gertu|in de buurt|w poblizu|blizko)$/;
const IN = /^(.+?)\s+(?:in|at|near|near to|a|au|aux|em|na|no|en|nel|nella|bei|im|w|we|pres de)\s+(\S.*)$/;

/** «Apotheke» → «farmacias»; «pharmacies near me» → «farmacias cerca de mí»; «Tankstelle in Köln» → «gasolineras en Köln». El resto, igual. */
export function abroad(q: string): string {
  latin ??= table(WORDS, fold); other ??= table(SCRIPTS, low);
  const f = fold(q), whole = latin.get(f) ?? (f ? undefined : other.get(low(q)));
  if (whole) return whole;
  if (!f) return q;
  const n = NEAR.exec(f), a = n && (latin.get(n[1]) ?? (/^(?:farmacia|restaurante|hotel|bar|hospital|parking|cafe|camping|museo|banco)s?$/.test(n[1]) ? n[1] : undefined));
  if (a) return `${a} ${/ open now$/.test(f) ? 'abiertos ahora' : 'cerca de mí'}`;
  const m = IN.exec(f), b = m && latin.get(m[1]);
  // La coletilla se deja como la escribieron, con sus tildes: es un nombre propio
  if (m && b) { const k = m[2].split(' ').length, w = q.trim().split(/\s+/); return `${b} en ${w.length > k ? w.slice(-k).join(' ') : m[2]}`; }
  return q;
}
