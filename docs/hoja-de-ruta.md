# Hoja de ruta tras la RC2

Orden por prioridad. «Bloqueado» = depende de una autorización, un contrato o un tercero.

## 1. Validación física (obligatoria antes de la versión estable)

Protocolo en docs/protocolo-dispositivos.md (casos R.1-R.17 de la RC1 y S.1-S.16 de la RC2). Sin esto la
2.0 no se publica como estable. Prioridad: Karting GP de León y búsquedas por municipio en León,
descarga de Castilla y León en una operación, navegación sin conexión entre provincias (León–Valladolid,
León–Madrid), tablet horizontal (menú y fluidez), voz en ruta.

## 2. Búsqueda

- Repetir el banco de búsquedas desde un móvil en España (desde GitHub, Photon apenas responde) y, con
  esos datos, decidir si se ajusta la ponderación por cercanía de Photon para nombres idénticos.
- «Mezquita de Córdoba» y «Sagrada Famila»: el índice abierto tiene entradas con la posición o el nombre
  mal; estudiar bajar la confianza de lo que contradice a OpenStreetMap o a CartoCiudad.
- Índice de nombres por prefijos en el servidor para ciudades muy densas (hoy el índice abierto se
  consulta por celdas cercanas; en Madrid centro eso son pocos km).
- Mover el índice abierto de GitHub a almacenamiento con CDN antes de tener miles de usuarios.
- Proveedor comercial opcional (TomTom o Google) **solo con autorización**, clave en un servidor propio
  (nunca en el APK), tope diario y coste visible. Revisar antes sus condiciones de uso con mapas que no
  son suyos.
- Búsquedas por categoría en el índice abierto también sin conexión (incluirlo en los paquetes).

## 3. Atajo Hybrid

- Medir en teléfonos reales memoria y tiempo de carga de los grafos de provincia más grandes
  (Barcelona, 59,6 MB comprimidos; protocolo S.15).
- Programar la regeneración periódica de España (hoy, a mano o al cambiar el flujo) y avisar en la app de
  que hay datos nuevos.
- Actualizaciones incrementales de paquetes (hoy se rehace todo).
- Portugal y Francia con el mismo flujo; red principal europea para rutas entre países.
- Mejor enlace con la red principal en rutas entre provincias (varios puntos candidatos).

## 4. Rendimiento y diseño

- Medir los perfiles en tablets reales (Lenovo/Samsung de gama media) con el protocolo.
- Revisión visual completa pantalla a pantalla con la persona usuaria (la RC2 hace ajustes puntuales).
- Alternativa para dispositivos sin WebGL 2 (hoy se avisa en el diagnóstico; MapLibre 6 lo necesita).

## 5. Explore y Trip Planner

- Más fuentes de turismo (Wikidata, portales oficiales de turismo con datos abiertos) y fotos de
  Commons por categoría; Google Places Photos solo con integración autorizada.
- Itinerarios: compartir, guardar varios, cambiar un día entero, presupuesto de comida.

## 6. Inteligencia

- Smart Stops: presupuesto, tiempo disponible y preferencias de comida (hoy: frecuencia, categorías,
  desvío máximo, aprendizaje y voz).
- Tráfico comunitario anónimo con consentimiento explícito (servidor propio `server/`).

## 7. Integraciones (bloqueadas)

- Android Auto: Car App Library (AndroidX/Gradle) y aprobación de Google para navegación.
- Perfiles de eléctrico, autocaravana y camión: no se activan sin datos de restricciones validados.
- iOS y CarPlay: estudio en docs/ios-carplay.md; permiso de navegación de CarPlay de Apple.

## 8. Publicación

- Solo con validación física superada y autorización expresa del propietario: fusionar en `main`,
  versión estable y Release oficial firmada con la clave de la 1.0.
