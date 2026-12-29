/**
 * Donde equivocarse se paga caro (una urgencia, un tren), la clase no basta: los datos abiertos llaman «hospital» a consultas de
 * fisioterapia, «fire_station» a tiendas de extintores y «bus_station» a empresas de autocares. Lo que no lleva en el nombre la
 * palabra que toca pierde la categoría y queda con una más prudente. OpenStreetMap no pasa por aquí.
 *
 * Las palabras salen de mirar, país por país, qué nombres se quedaban fuera: sin ellas, en Polonia no había oficinas de correos ni
 * en Tailandia comisarías. Van por lenguas para poder ampliarlas; `web/test/unit/critical.test.ts` tiene nombres reales de cada una.
 */
/** Palabras enteras: `\b` no sabe dónde acaba una palabra griega, cirílica o turca. */
const w = (s: string) => `(?<![\\p{L}\\p{N}])(?:${s})(?![\\p{L}\\p{N}])`;
/** Se prepara la primera vez que hace falta: son listas largas, y al abrir la aplicación todavía no hay nada que clasificar. */
const any = (...l: string[]) => { let re: RegExp | null = null; return { test: (s: string) => (re ??= new RegExp(l.join('|'), 'iu')).test(s) }; };

/** Animales: «동물병원» y «โรงพยาบาลสัตว์» son hospitales veterinarios. */
const PETS = 'veterin|veterinær|animal|mascota|tier(?:klinik|spital|krankenhaus)|hayvan|állat|zvěř|zwierz|dieren|djursjuk|dyrehos|eläin|κτηνιατρ|ветерин|вет(?:клин|леч)|동물|動物|どうぶつ|สัตว์|בעלי חיים|بيطر';

export const HOSPITAL = {
  yes: any(
    // Latinas e inglés
    '(?<!\\p{L})hospi(?!ce|talet|tality)', 'h[oô]pital', 'ospedale', 'policlinico universitario', 'policl[ií]nico san', w('medical cent(?:er|re)'), 'infirmary', '(?<!\\p{L})spital(?!er)', 'bolnișnic', w('eph|ehs'), "(?<!\\p{L})chu (?:de|du|d['’])",
    // Alemán, neerlandés y nórdicas
    'krankenhaus', 'klinikum', 'uniklinik', 'ziekenhuis', 'medisch centrum', 'privathospi', 'sygehus', 'sjukhus', 'sykehus', 'sj[uú]krah[uú]s', 'heilbrig[ðd]isstofnun', 'landsp[ií]tal', 'sairaala',
    // Bálticas, eslavas y húngaro
    'haigla', 'slimn[iī]c', 'ligonin', 'szpital', 'nemocni[cč]', 'bolni[cč]', w('kbc|ukc'), 'klini[cč]ki centar', 'klini[cč]ni center', 'больниц', 'болниц', 'госпитал', 'лікарн', w('у?мбал|сбал|u?mbal'), 'k[oó]rh[aá]z',
    // Griego, turco, albanés, maltés y georgiano
    'νοσοκομε', 'hasta(?:ha)?ne', 'sp[ií]tali(?!\\p{L})', w('sptar'), 'საავადმყოფო', 'ჰოსპიტალ',
    // Asia, árabe y hebreo
    'rumah sakit', w('rsu[dp]?|rsia'), 'b[eệ]nh vi[eệ]n', '医院|醫院|病院|병원|โรงพยาบาล|अस्पताल', 'مستشف|مشفى|[إا]ستشفائي', 'מרכז ה?רפואי|בית.{0,2}ה?חולים',
  ),
  no: any(PETS, 'hospital de d[ií]a(?!\\p{L})', 'hospitales? (?:s\\.?l|s\\.?a)', 'peluche', 'm[oó]vil', 'calzado', w('bar|ugt|ccoo|tram|metro|ciber'), 'tanatorio', 'sindica', 'farmacia', 'pharmac', 'laborator', 'parada', 'parking', 'aparcam', 'equin', 'hermanas', 'germanes', 'fundaci', 'peregrin', 'residencia', 'capilla', 'cafeter', 'asociaci', 'associaci', 'helip'),
};

export const FIRE = {
  yes: any(
    'bomb(?:er|eir)', 'pompier', 'vigili del fuoco', 'protection civile', w('isu|svsu'), 'situa[tțţ]\\S* de urgen',
    '(?<!\\p{L})fire(?!\\p{L}).{0,40}(?<!\\p{L})(?:station|substation|dept|department|rescue|brigade|house|hall|district|service|volunteer)', 'bureau of fire protection', w('bfp|cfa|rfs|bomba|jbpm'),
    'feuerwehr', 'brandweer', 'brand(?:v[aæ]|stat|k[aå]r|v[aä]rn|udryk)', w('brand|falck|vpk|fbk|tpk'), 'redning', 'r[aä]ddning', 'deltidsk[aå]r', 'brann', 'beredskab', 'palo(?:asema|laitos|kunta)', 'pelastus', 'sl[oö]kkvi',
    'tulet[oõ]rje', 'p[aä][aä]ste', 'ugunsdz', w('vugd'), 'gaisrin', 'stra[zżž]', w('osp|psp|ksrg|j?sdh|hzs|dhzo?|dvd|jvp|pvj|vzo|pgd'), 'po[zżž][aá]rn', 'po[zž]iarn', 'pozharn', 'hasi[cč]', 'vatrogas', 'gasil', 'пожар|пожеж|пбзн', w('дснс|гсчс|мнс|мчс'), 't[űuü]zolt', 'katasztr[oó]fav[eé]delm',
    'πυροσβ|εμακ', 'itfa?iye', 'yang[ıi]n', 'zjarrfik', 'სახანძრო', 'pumpur',
    'pemadam', 'kebakaran', 'damkar', w('bpk|pmk'), 'c[uứ]u h[oỏ]a', 'pccc', 'ch[uữ]a ch[aá]y', 'ph[oò]ng ch[aá]y', 'ดับเพลิง|บรรเทาสาธารณภัย|消防|소방|안전센터|दमकल|अग्निशमन', '[إا]طفاء|دفاع (?:ال)?مدني|حماية المدنية', 'כי?בוי|כבאות',
  ),
  no: any('extint', 'extinct', 'extincteur', 'estintor', '(?<!bureau of )fire ?(?:fox|protection|safety)', 'academia', 'oposi', 'asociaci', 'bicentenario', 'museo', w('ltd|pvt|gmbh|s\\.?l|s\\.?a|kft|doo|ooo')),
};

export const POLICE = {
  yes: any(
    'pol[ií][czt]', 'polis', 'poliisi', 'poli[țţ]i', 'pulizija', 'guardia (?:civil|urbana|di finanza)', 'guarda (?:nacional|municipal)', w('gnr|psp|mossos'), 'ertzain', 'comis+ar', 'commissariat', 'komisariat', 'carabinier', 'questura', 'gendarm', '[jzž]andarm', 'garde nationale', 's[uû]ret[eé]', w('ipj'),
    'sheriff', w('garda|pnp|thana|kotwali'), 'constabul', 'lensmann', 'l[oö]gregl', 'prefektuur', w('vpk|ppa|mup|mvr|svr|rpu|p[cč]r|kpp|kmb|[bo]rfk'), 'полиц|поліц|м[иі]л[иі]ц|мвс|мвд|мвр|ровд|рпу', w('кат'), 'rend[őo]r',
    'αστυνομ|τροχαία|τμ[ηή]μα|λιμεναρχ', 'karakol', 'emniyet', 'asayi[sş]', 'პოლიცი', '警察|交番|駐在所|派出所|경찰|파출소|지구대|치안센터|ตำรวจ|โรงพัก|ตชด|(?<!\\p{L})สภ|पुलिस|पोलिस', 'c[oô]ng an', 'c[aả]nh s[aá]t', 'polse[ck]', 'polres', w('polda|polri|brimob|samsat|ip[dk]|pdrm'),
    'شرط[ةه]|shurta|[أا]من(?!\\p{L})|الدرك|مرور|قسم', 'משטר[הת]',
  ),
  no: any('sindicat', 'asociaci', 'juzgado', 'academia', 'oposi', 'liceo', 'hermandad', 'uniform', 'prokurat|прокурат', 'gimn[aá]zi', 'bibliote'),
};

/** Paradas: ni la del autobús es una estación de autobuses ni la del tranvía, una de tren. */
const STOP = '(?:bus|tram|autobus) ?stop|(?<!\\p{L})parada(?!\\p{L})|stoppested|peatus|pys[aä]kki|h[aå]llplats|holdeplass|przystanek autobus|autobusov[aá] zast|buszmeg|(?<!\\p{L})halte(?!\\p{L})|остановка|зупинка|postaj?ali[sšš]|stajali|στ[αά]ση|pietura|stotel|dura[gğ]|(?<!\\p{L})durak|バス停|정류|ป้ายรถ|תחנת אוטובוס|trạm xe';

export const TRAIN = {
  yes: any(
    'estaci', 'estaç', 'station', w('gare|gar[ăıi]?|gara|gării'), 'geltoki', 'bahnhof', 'stazione', 'apeader', w('renfe|adif|feve|fgc|cfr|pkp|tcdd|yht|ktmb?|ets|sgr|οσε|halt|halta|junction|terminus'), 'cercan[ií]as', 'rodalies', 'euskotren', 'tren(?!\\p{L})', 'train', 'rail',
    'dworzec', 'stacja', 'kolejow', 'n[aá]dra[zž]', '[zž]el(?:j|i)?ezn', 'stanica', 'postaja', 'kolodv', 'p[aá]lyaudvar', 'vas[uú]t', 'meg[aá]ll[oó]', 'jernban', 'stasjon', 'baneg[aå]rd', 'j[aä]rnv[aä]g', 'resecentrum', 'asema', 'seisake', 'rautatie', 'raudtee', 'jaam(?!\\p{L})', 'stacij', 'dzelzce', 'stotis', 'gele[zž]inkel', 'stacion', 'hekurudh',
    'istasyon', 'stasiun', 'stes[ey]', 'keretapi', 'kereta api', 'sentral', '(?:^|\\s)ga\\s', 'đ[uư][oờ]ng s[aắ]t', 'σταθμ|προαστιακ', 'вокзал|станц|станиц|желе[зс]н|залізн|зупинн', w('гара|спирка'), '駅|站|역|สถานี|รถไฟ|स्टेशन', 'محط[ةه]|قطار', 'תחנת|רכבת', 'სადგურ',
  ),
  no: any('servicio', 'gasolin', 'taxi', 'estanco', w('bar'), 'hotel', 'caf[eé]', 'restaur', 'metro(?!\\p{L})', 'tranv', 'tramvaj|tramwaj|tramvay|trammi|трамва', 'modelismo', 'juguet', STOP),
};

export const BUS = {
  yes: any(
    'estaci', 'estaç', 'station', 'terminal', 'terminus', w('gare|gara'), 'geltoki', 'bahnhof', 'stazione', 'dworzec', w('pks|ktel|ctm'), 'n[aá]dra[zž]', 'intercambiador', 'interchange', 'p[aá]lyaudvar', 'busz[aá]llom', 'kolodv', '[aа][uvв]to?g[aа]r', 'otogar', 'garaj', 'stasjon', 'resecentrum', 'autoasema', 'matkakeskus', 'matkahuolto', 'autoosta', 'stotis', 'jaam(?!\\p{L})', 'stanic', 'stacion', 'avtobusna postaja',
    'bus ?(?:stand|park|stage)', '(?<!per)hentian', 'stes[ey]n', 'b[eế]n xe', 'автовокзал|автостанц|автобусн\\S* станц|станиц|автогара', 'κτελ', 'バスターミナル|バスセンター|客运|客運|터미널|ขนส่ง|บขส|ท่ารถ', 'სადგურ', 'محط[ةه]|موقف|مجمع|سوبر.?جيت', 'תחנה מרכזית|מסוף',
  ),
  no: any('servicio', 'gasolin', 'taxi', 'metro', 'ferry', 'villa', 'vacacion', 'hotel', 'apartament', w('bar'), 'caf[eé]', 'restaur', 'carga', 'mercanc', 'transportes? de', STOP),
};

export const AIRPORT = {
  yes: any(
    'aer[oò]p[uo]', 'aeroport', 'a[eé]r[oô]port', 'airport', 'airfield', 'aerodrom', 'a[eé]r[oó]drom', 'air ?strip', 'air ?base', 'base a[eé]rea', 'helip', 'h[eé]liport', 'flughafen', 'flugplatz', 'fliegerhorst', 'luchthaven', 'vliegveld', 'lufthavn', 'flygplats', 'flygf[aä]lt', 'flyplass', 'flyveplads', 'flyvestation', 'flugv[oö]ll', 'lento(?:as|k|paik)',
    'lotnisko', 'l[aą]dowisk', 'port lotnicz', 'leti[sš]', 'letali', 'zra[cč]n', 'rep[uü]l[oő]t', 'rept[eé]r', 'lennu[jv]', 'lidosta', 'lidlauks', 'oro uostas', 'hava ?liman', 'hava ?alan', 'αερολιμ|αεροδρ', 'аэропорт|аеропорт|летищ|летовищ|а[еэ]родром', 'აეროპორტ',
    '空港|机场|機場|공항|สนามบิน|ท่าอากาศ|แอร์พอร์ต|हवाई अड्ड', 'sân bay', 'c[aả]ng h[aà]ng kh[oô]ng', 'bandar(?:a| udara)', 'lapangan terbang', 'مطار', 'תעופה|נתב',
  ),
  no: any('parking', 'parkol[oó]', 'trans(?:f|zf)er', 'taxi', 'shuttle', 'hotel', 'traslad', 'alquiler', 'rent a car', 'aparca', 'lounge', w('gate|vip|cargo'), 'duty.?free', 'check.?in'),
};

export const POST = {
  yes: any(
    'corre[uo]s', 'correios', '(?<!\\p{L})p[oó]st', 'usps', 'royal mail', 'poczt', 'po[sšșş]t[aăn]', 'csekk', w('ctt|ptt|sda|gpo|elta'), 'bpost', 'kargo', 'phi?lpost', 'poshta', 'pos ?laju', 'kantor ?pos', 'pejabat pos', 'pos (?:indonesia|malaysia|mini)', w('pasts'), 'pasta nod', 'pa[sš]t(?:as|o)(?!mat)', 'd[aā]k ?g?har', 'b[uư]u (?:[đd]i[eệ]n|c[uụ]c)',
    'почт|пошт|пощ', 'ταχυδρ|ελτα', '邮|郵|우체국|우편|ไปรษณีย์|डाकघर', 'بريد', 'דואר', 'ფოსტა',
  ),
  no: any(w('seur|mrw|ups|dhl|gls|dpd'), 'nacex', 'tipsa', 'envial', 'fedex', 'mailbox', 'mail boxes', 'postal(?:es)?(?!\\p{L}).*(?:tarjet|recuerd)', 'paczkomat', 'postomat', 'automat'),
};
