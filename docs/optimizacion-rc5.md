# Informe de optimización de la RC5

Qué hacía lenta a la RC4, qué se ha cambiado y cuánto se nota. La comparación completa de las tres versiones está en
[`comparativa-rc3-rc4-rc5.md`](comparativa-rc3-rc4-rc5.md), y cómo se midió la RC4, en [`historico/rendimiento-rc4.md`](historico/rendimiento-rc4.md).

## Qué dicen estas cifras y qué no

**Todo está medido en un ordenador sin tarjeta gráfica o en emuladores de Android, no en un teléfono.** Las tres versiones pasan por lo mismo, con los mismos datos
y por turnos, así que las diferencias entre ellas valen. Los valores sueltos no: un teléfono de verdad dibuja mucho más deprisa y calcula más despacio.
«CPU ×6» quiere decir que se ha frenado el procesador seis veces, para parecerse a un aparato modesto.

La batería y la temperatura no se han medido, porque hace falta un aparato.

**La RC4 enseñó que medir bien lo que no importa no sirve.** Sus pruebas decían que mover el mapa iba más fluido, y lo movían con el ratón. Con el dedo no se movía.
Ahora lo primero que se mide es si la aplicación hace caso, y después, a qué ritmo.

## 1. En una página

{{RESUMEN}}

## 2. El mapa hace caso al dedo

| De lo que recorre el dedo, cuánto lo sigue el mapa (arrastrar / ampliar) | RC3 | RC4 | RC5 |
| --- | ---: | ---: | ---: |
{{DEDO}}

Pasa del 100 % porque el mapa sigue deslizándose al soltar. En las tablets, la RC3 se quedaba corta: este ordenador, sin tarjeta gráfica, dibuja esas pantallas a tres o cuatro imágenes por segundo.
La RC5 llega porque cada imagen le cuesta menos. La nitidez durante el gesto es del 100 % en la RC5, del 75 al 100 % en la RC3 y del 50 al 80 % en la RC4.

**Cómo.** Mientras hay un dedo en el mapa no cambian la resolución, el estilo ni la cámara. La resolución se decide con el mapa quieto, un escalón cada vez, y se recuerda.

## 3. Cada imagen del mapa cuesta menos

| Milisegundos de procesador por imagen (mover / ampliar) | RC3 | RC4 | RC5 |
| --- | ---: | ---: | ---: |
| Perfil Equilibrado | 13,7 / 13,3 | 14,4 / 12,0 | **9,0 / 8,6** |
| Perfil Ahorro | 19,9 / 18,3 | 16,2 / 15,5 | **8,4 / 10,0** |

Pantalla de 800 × 1.280 con el mapa descargado del norte de Madrid. Qué se ha quitado:

- El nombre de cada sitio va siempre debajo de su icono. Buscarle el mejor hueco en cada imagen era el 40 % del coste en una ciudad.
- Los perfiles ligeros recolocaban todos los rótulos en cada imagen y trabajaban más que los demás. Ahora lo hacen cada 0,4 segundos.
- Al seguir al coche, el mapa se queda como mucho con dos tercios del procesador: el resto es para guiar.

## 4. Conducir

Veinte segundos de ruta sin conexión, CPU ×6, dos vueltas. Cuánto tiempo está la página sin poder contestar:

| | RC4 | RC5 |
| --- | ---: | ---: |
| Página parada | 11,9 y 12,3 s | **5,2 y 6,8 s** |
| Mensajes entre hilos | unos 8.000 | unos 1.450 |

La línea de la ruta se partía en unas cincuenta teselas que se rehacían tres veces por segundo al avanzar. Con menos niveles de detalle propios bastan cuatro o cinco, y el dibujo es el mismo.

## 5. Calcular sin parar la pantalla

Todo lo que se calcula sin conexión (rutas, direcciones y búsqueda en lo descargado) va en un hilo aparte ([`offline.worker.ts`](../web/src/offline/offline.worker.ts)).

| León–Astorga, sin conexión | RC4 | RC5 |
| --- | ---: | ---: |
| Hasta ver la ruta | 615 ms | **393 ms** |
| Hasta ver la ruta, CPU ×6 | 1.523 ms | **505 ms** |
| Página parada, CPU ×6 | 4.091 ms | **971 ms** |
| La parada más larga, CPU ×6 | 1.840 ms | **683 ms** |

El cálculo en sí también es más corto, porque busca a la vez desde el origen y desde el destino:

| Calcular una ruta en el teléfono | Antes | Ahora |
| --- | ---: | ---: |
| Zona de León | 113 ms | 17 ms |
| Norte de Madrid | 192 ms | 45 ms |
| Red de carreteras de España | 197 ms | 69 ms |

En menos del 3 % de los pares de puntos el camino sale distinto, y nunca más de un 1,5 % más largo.

## 6. El buscador

| 500 búsquedas reales, las dos versiones a la vez | RC4 | RC5 |
| --- | ---: | ---: |
| Hasta el primer resultado (mediana) | 0,29 s | **0,22 s** |
| Hasta el resultado buscado (nueve de cada diez) | 0,77 s | **0,66 s** |
| Hasta acabar (mediana) | 0,82 s | **0,76 s** |
| Peticiones por búsqueda | 33,6 | 40,2 |

- Las celdas de alrededor se leen a la vez y no una detrás de otra.
- Las fichas se preparan solo para los 40 primeros.
- Comparar dos nombres cuesta un tercio menos. Con tres millones de comparaciones no ha cambiado ni un resultado.
- **Entender 66 idiomas costaba 26 ms por letra; ahora, 3**, y se hace en el hilo del buscador.

Hace más peticiones que la RC4 porque mira también lo que se parece a lo escrito. Son lecturas pequeñas del mismo fichero.

## 7. La guía turística

| CPU ×4 | RC3 | RC4 | RC5 |
| --- | ---: | ---: | ---: |
| Primera ficha | 1.372 ms | 1.257 ms | **1.123 ms** |
| Página parada | 1.228 ms | 1.491 ms | **1.027 ms** |
| Volver a abrirla | — | 241 ms | **68 ms**, sin pedir nada |

La guía completa tarda algo más la primera vez (2,8 s; la RC4, 2,6): trae más.

## 8. Abrir la aplicación

| Hasta poder tocarla | RC3 | RC4 | RC5 |
| --- | ---: | ---: | ---: |
| Navegador, CPU ×6 (mediana de nueve) | 384 ms | 388 ms | 466 ms |
{{ENTRADA}}

**En el navegador la RC5 tarda 80 ms más que la RC4**, con el procesador frenado seis veces: lleva más programa dentro. En un Android de emulador, en cambio, se abre antes, porque la
animación la dibuja el sistema mientras la página se carga y nada le quita tiempo.

La animación no espera a nadie. En cuanto el mapa está listo, se retira. Con «Quitar animaciones» o en el perfil Ahorro sale el icono quieto.

## 9. Volver a la aplicación y cambiar de ventana

{{VENTANAS}}

## 10. Memoria

{{MEMORIA}}

## 11. Lo que se adapta solo

| Perfil | Qué hace |
| --- | --- |
| Automático | Empieza en Equilibrado y nunca sube a Alta calidad por su cuenta. Baja si el aparato es modesto, si se calienta, con poca batería o si nota tirones |
| Alta calidad | Edificios en 3D, relieve y toda la resolución |
| Equilibrado | Nítido y fluido. En recta dibuja la mitad de imágenes, que ahí no se nota |
| Máxima fluidez | Menos resolución, sin 3D ni relieve y con menos iconos |
| Ahorro de batería | Lo justo para conducir, sin animaciones. **El mapa se mueve igual** |

Si dibujar una imagen cuesta más de 160 ms, algo que solo pasa sin gráfica, la resolución baja nada más abrir y no después de sufrirlo. La información para conducir no se recorta en ninguno.

## 12. Lo que ha empeorado

- **Ocupa más**: {{PESO}} MB frente a 3,8. Los idiomas son 0,7, los nombres de ciudades en otros idiomas 0,9, las palabras del buscador 0,2 y el hilo de cálculo 0,2.
- **El arranque en el navegador**, 80 ms con CPU ×6.
- **Una búsqueda hace unas siete lecturas más.**

## 13. Repetir las medidas

```bash
cd web && npm run build
node test/perf/dedo.mjs --dist dist --label RC5            # el mapa bajo el dedo
node test/perf/hilo.mjs --src . --label RC5 --ya           # coste de cada imagen
node test/perf/sin-red.mjs --dist dist --label RC5 --cpu 6 --segundos 20
node test/perf/boot.mjs --rounds 9 --cpu 6 RC4=<carpeta> RC5=dist
node test/perf/compare.mjs --help
```

Los datos en bruto están en [`rendimiento/rc5/`](rendimiento/rc5/).
