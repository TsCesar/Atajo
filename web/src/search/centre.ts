import { fold } from './text.ts';

/**
 * «El centro» de una población, dicho en las lenguas más corrientes: «en el centro de Burgos», «por el casco antiguo», «city centre», «in der Innenstadt».
 * No es un sitio que se llame así (el Centro que consta es un distrito de Madrid): es el de la población que se dice, o el de la de aquí.
 */
const WORDS = () => [
  'centro(?: (?:ciudad|urbano|historico|antiguo|de la ciudad|del pueblo|de la villa|de la localidad|citta|della citta|storico|da cidade|cidade|da vila))?', 'zona centro', 'casco (?:antiguo|historico|viejo|urbano|vello|antigo)', 'ciudad vieja', 'parte vieja', 'barrio antiguo',
  'downtown', '(?:city|town) ?cent(?:re|er)', 'cent(?:re|er) of town', 'old town', 'centre ville', 'vieille ville', 'centre (?:de la ciutat|de la vila|historic|historique|urba)', 'cent(?:re|er)', 'stadtzentrum', 'zentrum', 'stadtmitte', 'innenstadt', 'altstadt', 'cidade velha', 'citta vecchia',
  'nucli antic', 'barri antic', 'casc antic', 'erdigune(?:a|an)', 'hirigune(?:a|an)', 'alde zahar(?:ra|rean)', 'parte zahar(?:ra|rean)', 'stadscentrum', 'binnenstad', 'centrum(?: miasta| mesta)?', 'stare miasto',
  'belvaros', 'keskusta', 'stadskarnan', 'sentrum', 'centrul?(?: orasului| vechi)?', 'sehir merkezi', 'merkez',
  // Las de otros alfabetos, como las deja `fold`
  ...['центр', 'центре', 'центра', 'центр города', 'центре города', 'центр міста', 'центрі', 'центъра', 'κέντρο', 'κέντρο της πόλης', '市中心', '市中心部', '中心部', '市内', '시내', '도심', 'وسط المدينة', 'מרכז העיר', 'ใจกลางเมือง'].map(fold),
].join('|');
const LINK = '(?:de la|de las|de los|del|de|d|of the|of|von|vom|di|della|do|da|du|des|van|i|w|in|en)';
/** Nortes y sures: en otro país hay una región que se llama así, y nunca es lo que se busca con «Hotel Sur» o «Aldi Süd». */
const SIDE = /^(?:(?:el|la|zona|parte|the) )*(?:norte|sur|este|oeste|centro|central|north|south|east|west|nord|sud|est|ouest|ovest|ost|sul|leste|zentral|real|nacional|occidental|oriental)$/;

/** Se monta la primera vez que se busca, y no al abrir la aplicación. `after`: dicho detrás («León centro», «Berlin Mitte»). */
let made: { core: RegExp; after: RegExp } | null = null;
const PART = /^(?:(?:el|la|zona|parte) )*(?:norte|sur|este|oeste) (?:de la|del|de) (.+)$/;
/** «centro de Burgos», «Burgos centro» o «la zona norte de Burgos» → { of: 'burgos' }; «el centro» → {}; si no va de una parte de ningún sitio, null. */
export function centreOf(s: string): { of?: string } | null {
  if (!made) { const w = WORDS(); made = { core: new RegExp(`^(?:(?:en|por|pleno|el|la|the|der|das|dem|die|le|lo|il|o|a|het|de|lo|l) )*(?:${w})(?: (?:(?:${LINK}) )?(.+))?$`, 'u'), after: new RegExp(`^(.{3,}?) (?:mitte|${w})$`, 'u') }; }
  const f = fold(s), m = made.core.exec(f); if (m) return m[1] ? { of: m[1] } : {};
  const x = PART.exec(f) ?? made.after.exec(f); return x ? { of: x[1] } : null;
}
export const isSide = (s: string) => SIDE.test(fold(s));
