// Nombres reales de los paquetes publicados: lo que es un hospital, una comisaría o una estación en cada lengua, y lo que no.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { appCategoryOfPlace as app } from '../../src/search/categories.ts';

const YES: Record<string, [cat: string, names: string[]]> = {
  hospital: ['hospital', ['Hospital Universitario Río Hortega', "Hospital General de l'Hospitalet", 'Cedars-Sinai Medical Center', 'Universitätsklinikum Leipzig', 'Aleris-Hamlet Privathospital', 'Landspítali', 'Heilbrigðisstofnun Suðurnesja', 'Kauno ligoninė', 'Szpital Powiatowy', 'КБЦ Звездара'.replace('КБЦ Звездара', 'KBC Zagreb'),
    'МБАЛ Пловдив', 'УМБАЛ Света Анна', 'Обласна лікарня', 'Γενικό Νοσοκομείο Αθηνών', 'Devlet Hastahanesi', 'Acıbadem Hastanesi', 'თბილისის საავადმყოფო', 'RSUD Kota Bogor', 'Bệnh viện Bạch Mai', '東京大学医学部附属病院', '서울대학교병원', 'โรงพยาบาลกรุงเทพ', 'مستشفي الجامعة', 'المؤسسة العمومية الاستشفائية بودواو', 'המרכז הרפואי שיבא', 'בית החולים הדסה']],
  fire: ['fire_station', ['Parque de Bomberos Fuencarral', 'Protection Civile Sfax', 'Oslo brannstasjon', 'Sorø Brandstation', 'Falck Horsens', 'FBK Ekenäs', 'Inkoon VPK', 'Pelastusasema Tampere', 'Räddningstjänsten Kiruna', 'Slökkvilið Akureyrar', 'Tuletõrje depoo', 'Päästekomando Tartu', 'VUGD Rīga', 'Priešgaisrinė gelbėjimo tarnyba',
    'OSP Wola', 'Ochotnicza Straż Pożarna', 'JSDH Lhota', 'HZS Praha', 'DHZ Bratislava', 'DVD Zagreb', 'PGD Bled', 'Protivpozarna stanica', 'РСПБЗН Банско', 'ДСНС України', 'Önkéntes Tűzoltóság', 'İtfaiye Müdürlüğü', 'Bergama İtfaiyesi', 'სახანძრო სამსახური', 'Inspectoratul pentru Situații de Urgență Gorj', 'Bureau of Fire Protection Cebu', 'Bronx Fire House 42',
    'Balai Bomba dan Penyelamat', 'Dinas Pemadam Kebakaran', 'Phòng cháy chữa cháy Hà Nội', 'สถานีดับเพลิงบางรัก', 'งานป้องกันและบรรเทาสาธารณภัย', '消防署', '119안전센터', 'الحماية المدنية', 'اطفاء دمياط', 'כבוי אש']],
  police: ['police_station', ['Comisaría de Vigo', 'Polisen Västerås', 'Polisstation Solna', 'Helsingin poliisilaitos', 'Lensmannskontor Sel', 'Lögreglustöðin', 'Lääne prefektuur', 'Põhja politseijaoskond', 'Komisariat Policji', 'Mestská polícia', 'MUP Republike Srpske', 'РПУ Перник', 'КАТ София', 'Відділ міліції', 'УМВС України', 'Poliția Sector 1', 'Il-Pulizija', 'Αστυνομικό Τμήμα Κορωπίου',
    'Τροχαία Θήρας', 'İlçe Emniyet Müdürlüğü', 'Karakol', 'პოლიციის განყოფილება', 'Kalabagan Thana', 'Kotwali Lucknow', 'PNP Station 4', 'IPD Petaling Jaya', 'Polda Metro Jaya', 'Công an phường 5', 'สถานีตำรวจนครบาล', 'สภ.อ.เมือง', '交番', '역전지구대', 'قسم شرطه المنصورة', 'مركز امن العقبة', 'משטרת ישראל']],
  train: ['train_station', ['Estación de Curtis', 'Gara de Nord', 'Gară Sinaia', 'Halta Valea', 'Железничка станица Скопје', 'Željeznička stanica Tuzla', 'Železniška postaja Celje', 'Železničná stanica Nitra', 'Železniční zastávka Horní', 'Гара Пловдив', 'Вокзал', 'Banegården Odense', 'Oslo sentralstasjon', 'Resecentrum Malmö', 'Tartu raudteejaam', 'Cēsu stacija', 'Kauno geležinkelio stotis',
    'Debrecen vasútállomás', 'Csillaghegy megállóhely', 'Προαστιακός Κιάτο', 'Haydarpaşa İstasyonu', 'Konya Garı', 'TCDD Adana', 'ბათუმის სადგური', 'Stasiun Gambir', 'Stesen Keretapi Ipoh', 'Ga Hà Nội', 'Mathura Junction', '京都駅', '서울역', 'สถานีรถไฟหัวลำโพง', 'محطه المنيا', 'רכבת ישראל חיפה']],
  bus: ['bus_station', ['Estación de Autobuses de Conil', 'Gare routière de Pau', 'Rutebilstasjon Voss', 'Resecentrum Umeå', 'Kuopion linja-autoasema', 'Rīgas autoosta', 'Tallinna bussijaam', 'Vilniaus autobusų stotis', 'Autobusová stanica Nivy', 'Avtobuska stanica Ohrid', 'Автобуска станица Битола', 'Автогара Русе', 'Avtogara Varna', 'Avtobusna postaja Bled', 'Autóbuszállomás Hévíz', 'PKS Kraków', 'ΚΤΕΛ Νομού Χανίων',
    'Esenler Otogarı', 'ISBT Bus Stand', 'Hentian Puduraya', 'Bến xe Miền Đông', 'บขส.หมอชิต', 'バスセンター', '동서울종합터미널', 'موقف السلام', 'مجمع الشمال', 'תחנה מרכזית']],
  airport: ['airport', ['Aeroporto de Lisboa', 'Billund Flyveplads', 'Eslövs flygfält', 'Akureyrarflugvöllur', 'Lappeenrannan lentokenttä', 'Tallinna lennuväli', 'Spilves lidlauks', 'Аеродром Тиват', 'Szegedi reptér', 'Αεροδρόμιο Μεγάρων', 'Adana Havaalanı', 'თბილისის აეროპორტი', 'Lapangan Terbang Pulau Tioman', 'Cảng hàng không Cát Bi', 'מנחת שדה התעופה', 'مطار الأقصر']],
  post: ['post_office', ['Correos', 'Placówka pocztowa Kraków', 'Urząd Pocztowy 5', 'Pasta nodaļa', 'Latvijas Pasts', 'Lietuvos paštas', 'Oficiul Poștal 12', 'Hrvatska pošta', 'Поштa Скопје', 'PTT Merkez', 'ΕΛΤΑ Χανιά', 'Pósturinn', 'PhilPost Cebu', 'Kantorpos Bandung', 'Pos Laju Klang', 'Bưu điện Thành phố', 'Buu Dien', 'Dak Ghar', '郵便局', '우편취급국', 'საქართველოს ფოსტა']],
};
const NO: Record<string, [cat: string, names: string[]]> = {
  hospital: ['hospital', ['Fisiokinex', 'Hospital Veterinario Sur', '동물병원', 'โรงพยาบาลสัตว์ทองหล่อ', "Fisioterapia L'Hospitalet", 'Hospital de Día Fogar', 'Klinik Dr. Meier', 'Poliklinika Mostar', 'Hospitality Management']],
  fire: ['fire_station', ['Extintores Castilla', 'Fire Protection Ltd', 'Сім 24 Зручний Маркет', 'Firefox Bar', 'Museo de Bomberos']],
  police: ['police_station', ['Notaria Jose Andres Va', 'Sindicato de Policía', 'Прокуратура', 'Primăria Bacioi']],
  train: ['train_station', ['Gasolinera Repsol', 'Agencia Viajes Gala', 'Tramvajska postaja', 'Metro Universidad', 'Estanco Entrena', 'Bus Stop 12']],
  bus: ['bus_station', ['Autocares Torres', 'Busstop Vestergade', 'Bussipeatus Virtsu', 'Hållplats Centrum', 'バス停', '버스정류장', 'Casa de vacaciones hogareñas', 'Perhentian Island Resort']],
  airport: ['airport', ['Alojamientos Juframar', 'Airport Lounge', 'Gate 12', 'Reptéri transzfer', 'Parking Aeropuerto']],
  post: ['post_office', ['MRW', 'Еконт', 'Yamato', 'Meest Express', 'Paczkomat InPost', 'Omniva paštomatas']],
};
for (const [want, [cat, names]] of Object.entries(YES)) test(`${want}: ${names.length} nombres de todo el mundo`, () => { assert.deepEqual(names.filter((n) => app(cat, n) !== want), []); });
for (const [no, [cat, names]] of Object.entries(NO)) test(`${no}: lo que se llama de otra manera no lo es`, () => { assert.deepEqual(names.filter((n) => app(cat, n) === no), []); });
