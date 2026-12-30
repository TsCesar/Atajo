# RC3, RC4 y RC5

Las tres versiones, medidas con las mismas pruebas, los mismos datos y por turnos en la misma máquina. Las cifras de un apartado sirven para comparar entre columnas; no dicen cómo irá en un
teléfono. Cómo se ha medido, y por qué ha cambiado cada cosa, en el [informe de optimización](optimizacion-rc5.md) y en [el del buscador](busqueda.md). La comparación anterior está en
[`historico/comparativa-rc3-rc4.md`](historico/comparativa-rc3-rc4.md).

En **negrita**, lo mejor de cada fila cuando la diferencia es mayor que lo que varía una misma versión de una vuelta a otra.

## 1. En una página

{{RESUMEN}}

## 2. El mapa bajo los dedos

{{DEDO}}

{{COMPARA}}

## 3. Tiempos

{{TIEMPOS}}

## 4. Buscador

{{BUSCADOR}}

## 5. Sin conexión

| | RC3 | RC4 | RC5 |
| --- | --- | --- | --- |
| Países y territorios con mapa | 87 | 235 | **239** |
| Encontrar un territorio por su nombre en otro idioma | No | No | **En 50 idiomas** |
| Dónde se gestiona | Un sitio | Un sitio | **Los dos menús y Ajustes** |
| Mapa descargado en un Android de verdad | En blanco | En blanco | **Se ve** |
| Aviso de GPS perdido | — | A los 2,2 s | **A los 6 s, y con la causa** |
| Una hora sin internet en un emulador | — | 0 avisos en 703 comprobaciones | 0 avisos en 696 |

En la RC3 y en la RC4 el mapa descargado solo se veía bien en el navegador y en el Android simulado. Se descubrió en esta fase.

## 6. Android de verdad, en emuladores

{{EMULADORES}}

## 7. Lo que hace cada una

| | RC3 | RC4 | RC5 |
| --- | --- | --- | --- |
| Idiomas de la aplicación | 1 | 1 | **9 y una variante** |
| Pedir un tipo de sitio en otro idioma: palabras que entiende, de 20.008 en 70 listas | 4 % | 12 % | **78 %** |
| Si puede ser dos cosas | Elige una | Elige una | **Enseña las dos** |
| Ajustes | Con tarjetas | En doce categorías | **Las dos cosas**, y al volver sigues donde estabas |
| Itinerarios | Flechas para ordenar | Flechas para ordenar | **Se arrastra, se borra y se deshace** |
| Al llegar a una visita | «Has llegado» | «Has llegado» | **Enseña el sitio y espera** |
| Turismo buscado por su nombre o su ciudad | Alrededor de donde estás | Ciudades de tu país | **Monumentos, ciudades, regiones y tipos de cualquier país** |
| Mapas publicados que se rehacen solos | No | No | **Sí** |
| Lugares que se actualizan solos | No | Sí | Sí |
| Animaciones | Pocas | Pocas | De entrada, entre pantallas, al empezar a navegar y al preparar un viaje; se pueden quitar |

## 8. Lo que ha empeorado

- La RC5 ocupa {{PESO}} MB; la RC4, 3,8, y la RC3, 3,1.
- En el navegador tarda {{MAS}} ms más en estar lista, con el procesador frenado seis veces.
- La guía turística tarda {{GUIAMAS}} s más en estar entera la primera vez: trae el doble de fotos.
- Cada búsqueda hace unas ocho lecturas más.
{{PEOR}}
