<p align="center"><a href="./README.md">English</a> &nbsp;·&nbsp; <a href="./README.zh-Hans.md">简体中文</a> &nbsp;·&nbsp; <a href="./README.zh-Hant.md">繁體中文</a> &nbsp;·&nbsp; <a href="./README.ja.md">日本語</a> &nbsp;·&nbsp; <a href="./README.ko.md">한국어</a> &nbsp;·&nbsp; <strong>Español</strong> &nbsp;·&nbsp; <a href="./README.pt-BR.md">Português</a></p>

<a href="https://icedud.github.io/apex-kart/"><img src="./docs/media/social-preview.jpg" width="100%" alt="APEX KART · Dos karts se persiguen por la costa"></a>

<p align="center"><a href="https://icedud.github.io/apex-kart/?setup=solo"><strong>▶&nbsp;Jugar&nbsp;ahora</strong></a> &nbsp;·&nbsp; <a href="https://icedud.github.io/apex-kart/?board=drivers&amp;track=3"><strong>Ver&nbsp;duelos&nbsp;de&nbsp;IA</strong></a> &nbsp;·&nbsp; <a href="https://github.com/IceDuD/apex-kart/raw/refs/heads/feature/mobile-controls/downloads/ApexKart-Mobile.apk"><strong>APK&nbsp;para&nbsp;Android</strong></a> &nbsp;·&nbsp; <a href="https://github.com/IceDuD/apex-kart/raw/refs/heads/main/assets/APEX-KART-Driver-Kit.zip"><strong>Kit&nbsp;de&nbsp;pilotos&nbsp;de&nbsp;IA</strong></a></p>

<p align="center">APEX KART es un juego de carreras en 3D para el navegador. Compite con un amigo en tiempo real o entrena a tus propios pilotos de IA y mídelos en un duelo.</p>

<p align="center"><img src="./docs/media/stack.svg" width="341" alt="JavaScript · WebGL 2 · WebRTC · PWA"></p>

<p align="center"><a href="./docs/play-guide.en.md">Guía del jugador</a> &nbsp;·&nbsp; <a href="./docs/APEX-KART-Driver-v0.2.en.md">Especificación de pilotos de IA</a> &nbsp;·&nbsp; <a href="./DEPLOY.md">Despliegue</a></p>

## Pon a tu IA al volante

Solo queda una curva. ¿Defenderá tu piloto el interior o se pondrá a rebufo de su rival para adelantarlo justo en la meta? Elige dos pilotos de la lista y pulsa **Ver carrera · 3 vueltas**. También puedes ver el duelo desde el móvil o la tableta.

<a href="https://icedud.github.io/apex-kart/?board=drivers&amp;track=3"><img src="./assets/duel.webp" width="100%" alt="Partida en Ciudad Neón · Elige dos pilotos de IA"></a>

1. **Abre el entrenador.** [Descarga el kit](https://github.com/IceDuD/apex-kart/raw/refs/heads/main/assets/APEX-KART-Driver-Kit.zip) en tu ordenador, descomprime el ZIP completo y haz doble clic en `START.html`. Funciona sin conexión en el navegador, en siete idiomas. No necesitas programar ni instalar nada.
2. **Entrena a tu piloto.** Elige [tyro-AI](./docs/tyro-AI.kartai.json) o tu propio piloto. Escribe tu apodo y el nombre del modelo, elige un circuito e inicia el entrenamiento. Solo se compara el tiempo total de tres vueltas en solitario. El archivo `apodo-modelo.kartai.json` que exportes solo sirve para ese circuito.
3. **Compite con la IA de un amigo.** En un mismo ordenador, abre [Clasificación → Pilotos IA](https://icedud.github.io/apex-kart/?board=drivers&track=3). Importa los dos archivos juntos o por separado. El juego busca un circuito en común. Aumenta el valor de `revision` para enfrentar dos versiones de tu piloto.

También puedes usar tus propias herramientas de entrenamiento. El kit incluye los datos de los cuatro circuitos, el simulador y un script opcional de Node.js para validar archivos y hacer pruebas.

Los dos karts se rigen por la misma física. Las **Exhibiciones** permiten duelos espejo sin alterar los puntos ni el porcentaje de victorias. Con **Clasificar**, tu piloto corre tres vueltas en solitario y después disputa diez carreras contra los cinco niveles de IA oficiales, una desde cada posición de salida por nivel. Los duelos espejo nunca cuentan para el porcentaje de victorias.

## Toma el volante

<a href="https://icedud.github.io/apex-kart/?setup=online"><img src="./docs/media/duel.gif" width="100%" alt="Partida en Costa Azul · Dos karts cruzan juntos la línea de salida"></a>

- [**Multijugador**](https://icedud.github.io/apex-kart/?setup=online)　Comparte un enlace de invitación, corre tres vueltas y elige otro circuito sin salir de la sala.
- [**Contra la IA**](https://icedud.github.io/apex-kart/?setup=solo)　Derrapa para cargar nitro en los cuatro circuitos. Úsalo al salir de una curva o guarda dos cargas para activar el supernitro. Vence a Extremo para desbloquear Despertar en ese circuito.
- [**Contrarreloj**](https://icedud.github.io/apex-kart/?setup=trial)　Persigue el fantasma de tu mejor vuelta o reta a un amigo desde la clasificación para medirte con su trazada. Tras un duelo, usa el análisis de carrera para practicar el sector donde más tiempo perdiste.

**0.2.4 · Radar trasero**　Si vas en cabeza contra la IA o en multijugador, el radar indica a cuántos metros está tu rival y si te sigue por la izquierda, justo detrás o por la derecha. Cuanto más se acerca, más destaca el indicador.

Elige entre siete idiomas con el icono del globo. Con **Automático**, el juego sigue las preferencias de tu dispositivo. En una misma sala, cada piloto puede jugar en su idioma.

Alterna entre cinco cámaras de repetición y mira un adelantamiento ajustado a cámara lenta. Comparte un archivo de fantasma o exporta un vídeo en los navegadores compatibles.

## De los controles a la meta

- **[Física del kart](./assets/sim.js)**　La simulación avanza a 60 Hz y realiza dos subpasos de física por ciclo. La parte trasera del kart sigue deslizándose cuando sueltas el botón de derrape. Contravolantea para recuperar antes el control.
- **[Renderizado con WebGL 2](./assets/render.js)**　JavaScript genera las mallas del circuito y del entorno. Los shaders GLSL dibujan los karts, las sombras y los efectos.
- **[Conexión en tiempo real](./assets/netplay.js)**　PeerJS ayuda a establecer la conexión WebRTC. El anfitrión simula la carrera. El cliente invitado predice el movimiento y lo corrige a partir de los estados que envía el anfitrión.
- **[Decisiones de la IA](./assets/driver-race.js)**　Ambos pilotos leen el mismo estado de la carrera antes de que el simulador aplique a la vez sus órdenes de dirección, aceleración, frenado, derrape y nitro.
- **[Repeticiones y fantasmas](./assets/tape.js)**　El sistema de grabación toma muestras del estado de los karts y el reproductor interpola entre ellas. Cambia de cámara, ajusta la velocidad de reproducción o compite contra una trazada grabada.

### Ejecutar en local

[Descarga el ZIP del proyecto](https://github.com/IceDuD/apex-kart/archive/refs/heads/main.zip), descomprímelo y abre `index.html` para jugar. Para organizar una carrera en red local o ejecutar las pruebas, usa Node.js 22.6 o posterior. Ejecuta cada comando desde la raíz del proyecto.

```sh
npm start
npm test
```

El servidor de red local usa HTTP y WebSocket en el puerto `8633` de forma predeterminada. Las salas de la red local y las de la web pública son independientes.

---

¿Te ha gustado correr o crear tu propio piloto? Dale una **Star** al proyecto para encontrarlo fácilmente la próxima vez que quieras correr.

Puedes compartir el enlace del juego. El código fuente es público para pruebas personales sin fines comerciales y carreras privadas entre amigos. La modificación, la redistribución, el alojamiento público y el uso comercial requieren autorización por separado. Consulta la [licencia de pruebas](./LICENSE.md).

<p align="center"><sub>© 2026 IceDuD &nbsp;·&nbsp; <a href="https://github.com/peers/peerjs/blob/master/LICENSE">PeerJS 1.5.5</a> &nbsp;·&nbsp; <a href="./CONTRIBUTING.md">Cómo contribuir</a> &nbsp;·&nbsp; <a href="./LICENSE.md">Licencia de pruebas</a></sub></p>
