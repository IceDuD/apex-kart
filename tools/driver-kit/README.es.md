[English](README.en.md) · [简体中文](README.md) · [繁體中文](README.zh-Hant.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · **Español** · [Português](README.pt-BR.md)

# APEX KART · Kit de pilotos de IA

[Descarga el kit](https://github.com/IceDuD/apex-kart/raw/refs/heads/main/assets/APEX-KART-Driver-Kit.zip) en tu ordenador y **extrae todo el contenido del ZIP**. Haz doble clic en [START.html](START.html) dentro de la carpeta extraída. El entrenador básico funciona sin conexión en tu navegador. No hace falta programar ni instalar nada. La página usa el idioma del navegador y puedes cambiarlo cuando quieras.

## Entrena a tu primer piloto

1. **Elige un punto de partida.** Usa el piloto de ejemplo [tyro-AI](docs/tyro-AI.kartai.json) o abre un archivo `.kartai.json` de tu ordenador. Elige uno de los circuitos compatibles con el piloto. El archivo que descargues **solo servirá para ese circuito**.
2. **Ponle nombre.** Introduce tu apodo y el nombre del modelo. Los pilotos nuevos empiezan en la versión 1. Si cargas un archivo, la herramienta te propone la siguiente versión. Puedes cambiar el número.
3. **Inicia el entrenamiento.** Cada ronda prueba un número fijo de variantes con pequeños cambios aleatorios en los parámetros y conserva la que complete tres vueltas válidas en solitario en el menor tiempo total. Puedes parar antes y conservar el mejor resultado válido hasta ese momento o seguir con otra ronda. Solo cuenta el tiempo total. Ningún estilo de conducción recibe bonificaciones. No todas las rondas mejoran el tiempo y un buen tiempo en solitario no garantiza ganar un duelo.
4. **Descarga tu piloto antes de cerrar la página.** Conserva el formato `apodo-modelo.kartai.json`, por ejemplo `Mika-Orbit.kartai.json`. Si el navegador añade ` (1)`, quítalo antes de importar el archivo. Un mismo nombre comparte versiones en todos los circuitos. El entrenador omite los números ya descargados en esta sesión. Al volver a abrirlo, comprueba que la `revision` no se repita en el garaje y guarda cada versión en una carpeta distinta.

## Compite con la IA de un amigo

Abre [APEX KART](https://icedud.github.io/apex-kart/#start) en el ordenador y elige **Clasificación → Pilotos IA → Importar pilotos**. Importa los archivos juntos o por separado. Elige un circuito compatible con ambos, pulsa los nombres de los pilotos rojo y azul para emparejarlos y selecciona **Ver carrera**. También puedes ver carreras en móviles y tabletas. Los pilotos y los resultados se guardan en el navegador actual. Conserva los archivos descargados.

También puedes elegir tu propio lenguaje, modelo y método de entrenamiento. Sigue la [especificación de archivos de piloto (en inglés)](docs/APEX-KART-Driver-v0.2.en.md). El kit incluye el entrenador básico y un piloto de ejemplo. Los rivales oficiales están disponibles en el juego. El entrenador avanzado no forma parte del kit.

## Validación y pruebas sin conexión (opcional)

Con Node.js 20 o posterior, ejecuta estos comandos desde la carpeta extraída. No necesitas conexión ni paquetes de npm. El evaluador lee el archivo del piloto e imprime los resultados sin modificar ningún parámetro.

```sh
node evaluate.js "docs/tyro-AI.kartai.json" all check
node evaluate.js "docs/tyro-AI.kartai.json" all solo
node evaluate.js "docs/tyro-AI.kartai.json" 0 vs
```

Sustituye el primer argumento por la ruta de tu archivo. El segundo es el identificador del circuito, de `0` a `3`, o `all` para todos los circuitos que figuren en el archivo. Se genera una línea de JSON por circuito.

| Modo | Resultado |
| --- | --- |
| `check` | Comprueba el nombre del archivo, la estrategia y la versión del circuito. Devuelve `valid: true` si todo es correcto. |
| `solo` | Corre tres vueltas en solitario. `totalMs` es el tiempo total y `bestMs` es el mejor tiempo entre la segunda y la tercera vuelta. Ambos se expresan en milisegundos o valen `null` si el piloto no termina. |
| `vs` | Disputa dos carreras contra tyro-AI intercambiando las posiciones de salida. `seat` identifica tu posición y `winner` la del ganador. `0` indica el kart rojo y `1` el azul. `-1` indica empate y `-2` que ninguno terminó. |

## Datos de los circuitos

Cada archivo JSON contiene muestras de una vuelta completa. Puedes leerlas con Python, C++ u otro lenguaje. El simulador genera los mismos circuitos a partir de las curvas y las funciones de terreno de `assets/sim.js`. Los cambios en el JSON solo afectan a los programas que lean ese archivo.

| Archivo | Circuito |
| --- | --- |
| [tracks/0.json](tracks/0.json) | Costa Azul |
| [tracks/1.json](tracks/1.json) | Cañón Rojo |
| [tracks/2.json](tracks/2.json) | Circuito Alpino |
| [tracks/3.json](tracks/3.json) | Ciudad Neón |

- `id`, `recordId` y `rules` identifican el circuito, su versión y la versión del reglamento. `length` es la longitud de una vuelta, `width` es la anchura total de la pista principal, `laps` indica el número de vueltas y `cuts` contiene las distancias a los tres puntos de cronometraje de cada vuelta. Las distancias se expresan en metros, los tiempos en segundos y los ángulos en radianes.
- `grid` contiene la posición y la orientación iniciales del kart rojo y luego del azul. `progress` es la distancia acumulada. La línea de salida está en 0 y la parrilla en −5. `offset` es positivo a la derecha del piloto.
- `samples` empieza en la línea de salida y los puntos están separados por `spacing`. El último conecta con el primero. En cada punto, `s` es la distancia recorrida en la vuelta. `center`, `left` y `right` dan las coordenadas `[x, y, z]` del centro y de los bordes de la pista principal. La altura es y. Con orientación `angle`, el vector de avance en el plano x–z es `[sin(angle), cos(angle)]`.
- `shortcut` vale `null` si no hay atajo. Si lo hay, `start` y `end` delimitan el desvío, `split` y `merge` delimitan la barrera de separación y `side` vale −1 a la izquierda o +1 a la derecha. Las muestras del desvío incluyen un objeto `branch` con las coordenadas 3D del borde interior `insideEdge`, el exterior `outsideEdge` y la línea de referencia `guide`. `boost` indica la zona de aceleración. Sin barrera, se puede circular hasta el borde exterior. Donde hay barrera, el atajo es transitable si `inner ≤ offset × side ≤ outer`. La aceleración también depende del frenado, la orientación, la velocidad y la protección tras volver a pista.

## Simulador

`assets/sim.js` contiene las curvas, la física y el cronometraje. Usa `sim.at(s, offset)` para obtener una posición interpolada, `sim.height(x, z)` para consultar la altura y `sim.shortcutAt(s)` y `sim.inBoostLane(s, offset)` para consultar el atajo y la zona de aceleración.

`assets/drivers.js` interpreta los archivos de piloto, lee las observaciones y genera las órdenes de conducción. `assets/driver-race.js` calcula las acciones de ambos pilotos a partir del mismo estado de carrera. `assets/tape.js` registra las trayectorias.
