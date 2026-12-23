/**
 * Provincias de España: código INE → identificador del paquete sin conexión y nombre. Lo usan la app
 * (para saber qué paquete cubre un punto) y tools/regiones/espana.mjs (para generarlos).
 */
export const PROVINCIAS: Record<string, [string, string]> = {
  '01': ['alava', 'Álava'], '02': ['albacete', 'Albacete'], '03': ['alicante', 'Alicante'], '04': ['almeria', 'Almería'], '05': ['avila', 'Ávila'],
  '06': ['badajoz', 'Badajoz'], '07': ['baleares', 'Illes Balears'], '08': ['barcelona', 'Barcelona'], '09': ['burgos', 'Burgos'], '10': ['caceres', 'Cáceres'],
  '11': ['cadiz', 'Cádiz'], '12': ['castellon', 'Castellón'], '13': ['ciudad-real', 'Ciudad Real'], '14': ['cordoba', 'Córdoba'], '15': ['a-coruna', 'A Coruña'],
  '16': ['cuenca', 'Cuenca'], '17': ['girona', 'Girona'], '18': ['granada', 'Granada'], '19': ['guadalajara', 'Guadalajara'], '20': ['gipuzkoa', 'Gipuzkoa'],
  '21': ['huelva', 'Huelva'], '22': ['huesca', 'Huesca'], '23': ['jaen', 'Jaén'], '24': ['leon', 'León'], '25': ['lleida', 'Lleida'],
  '26': ['la-rioja', 'La Rioja'], '27': ['lugo', 'Lugo'], '28': ['madrid', 'Madrid'], '29': ['malaga', 'Málaga'], '30': ['murcia', 'Murcia'],
  '31': ['navarra', 'Navarra'], '32': ['ourense', 'Ourense'], '33': ['asturias', 'Asturias'], '34': ['palencia', 'Palencia'], '35': ['las-palmas', 'Las Palmas'],
  '36': ['pontevedra', 'Pontevedra'], '37': ['salamanca', 'Salamanca'], '38': ['santa-cruz-de-tenerife', 'Santa Cruz de Tenerife'], '39': ['cantabria', 'Cantabria'], '40': ['segovia', 'Segovia'],
  '41': ['sevilla', 'Sevilla'], '42': ['soria', 'Soria'], '43': ['tarragona', 'Tarragona'], '44': ['teruel', 'Teruel'], '45': ['toledo', 'Toledo'],
  '46': ['valencia', 'Valencia'], '47': ['valladolid', 'Valladolid'], '48': ['bizkaia', 'Bizkaia'], '49': ['zamora', 'Zamora'], '50': ['zaragoza', 'Zaragoza'],
  '51': ['ceuta', 'Ceuta'], '52': ['melilla', 'Melilla'],
};

/** Identificador del paquete de la provincia con ese código INE. */
export const provinceSlug = (ine: string) => PROVINCIAS[ine]?.[0] ?? null;
