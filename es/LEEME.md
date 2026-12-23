# Índice abierto de lugares (España)

Datos que usa la búsqueda de Atajo para encontrar comercios y negocios que no están en OpenStreetMap.

- **Fuente:** tema *places* de [Overture Maps Foundation](https://overturemaps.org), que reúne datos de
  Meta, Microsoft, Foursquare, AllThePlaces y otras fuentes. No contiene datos de OpenStreetMap.
- **Licencias:** CDLA-Permissive-2.0 (`LICENCIA-CDLA-Permissive-2.0.txt`) y, para los lugares que vienen de
  Foursquare (campo *fuente* = `foursquare`), Apache-2.0 (`LICENCIA-Apache-2.0.txt`).
- **Cambios respecto al original:** se han seleccionado los lugares de España con confianza ≥ 0,3, se han
  descartado los marcados como cerrados, se han reducido los campos a los de la lista de abajo y se han
  repartido en celdas. La fecha de generación está en `index.json` (`built`) junto a la versión de Overture
  (`release`).
- **Atribución en la app:** «Lugares: Overture Maps Foundation (Meta, Microsoft, Foursquare y otras fuentes)».

## Formato

`index.json`: `cells` = `[celda, oeste, sur, este, norte, número de lugares]`.

`c/<celda>.json`: `cats` (categorías de la celda) y `p`, una fila por lugar:
`[nombre, lon, lat, índice de categoría, confianza, dirección, localidad, código postal, teléfono, web,
marca, fuente, estado]` (los campos finales vacíos se omiten).

La confianza (0-1) es la que da Overture sobre si el lugar existe; la app la muestra y la usa al ordenar,
y nunca presenta un lugar de este índice como verificado.
