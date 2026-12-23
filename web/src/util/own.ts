/**
 * Busca una clave en un diccionario de objeto literal solo entre sus propias claves. Con textos que
 * vienen de fuera (lo que escribe el usuario, datos de servicios, enlaces), `DICC[w]` devolvería una
 * función para «constructor», «toString»… y rompería lo que venga después (un lugar de Barcelona con
 * «constructor» en el nombre dejaba sin resultados una celda entera del índice abierto).
 */
export function own<T>(o: Record<string, T>, k: string): T | undefined {
  return Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined;
}
