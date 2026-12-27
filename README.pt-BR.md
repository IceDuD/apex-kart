<p align="center"><a href="./README.md">English</a> &nbsp;·&nbsp; <a href="./README.zh-Hans.md">简体中文</a> &nbsp;·&nbsp; <a href="./README.zh-Hant.md">繁體中文</a> &nbsp;·&nbsp; <a href="./README.ja.md">日本語</a> &nbsp;·&nbsp; <a href="./README.ko.md">한국어</a> &nbsp;·&nbsp; <a href="./README.es.md">Español</a> &nbsp;·&nbsp; <strong>Português</strong></p>

<a href="https://icedud.github.io/apex-kart/"><img src="./docs/media/social-preview.jpg" width="100%" alt="APEX KART · Dois karts em perseguição no litoral"></a>

<p align="center"><a href="https://icedud.github.io/apex-kart/?setup=solo"><strong>▶&nbsp;Jogar&nbsp;agora</strong></a> &nbsp;·&nbsp; <a href="https://icedud.github.io/apex-kart/?board=drivers&amp;track=3"><strong>Ver&nbsp;duelos&nbsp;de&nbsp;IA</strong></a> &nbsp;·&nbsp; <a href="https://github.com/IceDuD/apex-kart/raw/refs/heads/feature/mobile-controls/downloads/ApexKart-Mobile.apk"><strong>APK&nbsp;para&nbsp;Android</strong></a> &nbsp;·&nbsp; <a href="https://github.com/IceDuD/apex-kart/raw/refs/heads/main/assets/APEX-KART-Driver-Kit.zip"><strong>Kit&nbsp;de&nbsp;pilotos&nbsp;de&nbsp;IA</strong></a></p>

<p align="center">APEX KART é um jogo de corrida 3D para navegador. Corra contra um amigo em tempo real ou treine seus próprios pilotos de IA e veja quem vence o duelo.</p>

<p align="center"><img src="./docs/media/stack.svg" width="341" alt="JavaScript · WebGL 2 · WebRTC · PWA"></p>

<p align="center"><a href="./docs/play-guide.en.md">Guia do jogador</a> &nbsp;·&nbsp; <a href="./docs/APEX-KART-Driver-v0.2.en.md">Especificação dos pilotos de IA</a> &nbsp;·&nbsp; <a href="./DEPLOY.md">Implantação</a></p>

## Coloque sua IA ao volante

Só falta uma curva. Seu piloto vai defender o lado de dentro ou pegar o vácuo do adversário para ultrapassá-lo na linha de chegada? Escolha dois pilotos da lista e toque em **Ver corrida · 3 voltas**. Também dá para assistir pelo celular ou tablet.

<a href="https://icedud.github.io/apex-kart/?board=drivers&amp;track=3"><img src="./assets/duel.webp" width="100%" alt="Corrida na Cidade Neon · Escolha dois pilotos de IA"></a>

1. **Abra o treinador.** [Baixe o kit](https://github.com/IceDuD/apex-kart/raw/refs/heads/main/assets/APEX-KART-Driver-Kit.zip) no computador, extraia todo o conteúdo do ZIP e clique duas vezes em `START.html`. O treinador funciona offline no navegador e está disponível em sete idiomas. Não é preciso programar nem instalar nada.
2. **Treine seu piloto.** Escolha o [tyro-AI](./docs/tyro-AI.kartai.json) ou seu próprio piloto. Digite seu apelido e o nome do modelo, escolha uma pista e inicie o treino. O treinador compara apenas o tempo total de três voltas sem adversários. O arquivo `apelido-modelo.kartai.json` exportado vale só para a pista escolhida.
3. **Enfrente a IA de um amigo.** Em um único computador, abra [Ranking → Pilotos IA](https://icedud.github.io/apex-kart/?board=drivers&track=3). Importe os dois arquivos juntos ou separadamente. O jogo procura uma pista em comum. Aumente o valor de `revision` para colocar duas versões do seu piloto frente a frente.

Você também pode usar suas próprias ferramentas de treino. O kit inclui os dados das quatro pistas, o simulador e um script opcional em Node.js para validar arquivos e fazer testes.

A física é a mesma para os dois karts. As **Exibições** permitem duelos espelho sem alterar os pontos nem a taxa de vitórias. Ao selecionar **Classificar**, seu piloto faz três voltas sozinho e depois disputa dez corridas contra os cinco níveis oficiais de IA, uma de cada posição de largada por nível. Os duelos espelho nunca entram no cálculo da taxa de vitórias.

## Assuma o volante

<a href="https://icedud.github.io/apex-kart/?setup=online"><img src="./docs/media/duel.gif" width="100%" alt="Corrida na Costa Azul · Dois karts cruzam a linha de largada lado a lado"></a>

- [**Multijogador**](https://icedud.github.io/apex-kart/?setup=online)　Compartilhe um link de convite, dispute três voltas e escolha outra pista na mesma sala.
- [**Contra a IA**](https://icedud.github.io/apex-kart/?setup=solo)　Derrape para carregar o nitro nas quatro pistas. Use o impulso na saída da curva ou guarde duas cargas para ativar o supernitro. Vença o nível Extremo para desbloquear o Despertar nessa pista.
- [**Contra o tempo**](https://icedud.github.io/apex-kart/?setup=trial)　Persiga o fantasma da sua melhor volta ou desafie um amigo pelo ranking para comparar os traçados na pista. Depois de um duelo, use a análise da corrida para treinar o setor em que mais perdeu tempo.

**0.2.4 · Radar traseiro**　Quando você lidera uma corrida contra a IA ou no modo multijogador, o radar mostra a distância em metros e se o adversário vem pela esquerda, logo atrás de você ou pela direita. Quanto mais perto ele chega, mais o indicador se destaca.

Toque no ícone do globo para escolher entre sete idiomas. A opção **Automático** segue as preferências do dispositivo. Na mesma sala, cada piloto pode jogar no seu idioma.

Alterne entre cinco câmeras de replay e reveja uma ultrapassagem apertada em câmera lenta. Compartilhe um arquivo de fantasma ou exporte um vídeo nos navegadores compatíveis.

## Dos comandos à linha de chegada

- **[Física do kart](./assets/sim.js)**　A simulação roda a 60 Hz, com duas subetapas de física por ciclo. A traseira continua deslizando quando você solta o botão de derrapagem. Vire o volante para o lado oposto para retomar o controle mais cedo.
- **[Renderização com WebGL 2](./assets/render.js)**　O JavaScript gera as malhas da pista e do cenário. Os shaders em GLSL desenham os karts, as sombras e os efeitos.
- **[Conexão em tempo real](./assets/netplay.js)**　O PeerJS ajuda a estabelecer a conexão WebRTC. O anfitrião simula a corrida. O cliente convidado prevê o movimento e o corrige com base nos estados enviados pelo anfitrião.
- **[Decisões da IA](./assets/driver-race.js)**　Os dois pilotos leem o mesmo estado da corrida antes de o simulador aplicar simultaneamente os comandos de direção, aceleração, frenagem, derrapagem e nitro.
- **[Replays e fantasmas](./assets/tape.js)**　O gravador coleta amostras do estado dos karts e o reprodutor interpola entre elas. Troque de câmera, ajuste a velocidade do replay ou corra contra um traçado gravado.

### Como rodar localmente

[Baixe o ZIP do projeto](https://github.com/IceDuD/apex-kart/archive/refs/heads/main.zip), extraia os arquivos e abra `index.html` para jogar. Para hospedar uma corrida na rede local ou executar os testes, use o Node.js 22.6 ou posterior. Execute cada comando na raiz do projeto.

```sh
npm start
npm test
```

Por padrão, o servidor da rede local usa HTTP e WebSocket na porta `8633`. As salas da rede local são separadas das salas do site público.

---

Gostou de correr ou de criar seu próprio piloto? Dê uma **Star** ao projeto para encontrá-lo com facilidade na próxima corrida.

Fique à vontade para compartilhar o link do jogo. O código-fonte é público para testes pessoais sem fins comerciais e corridas privadas entre amigos. Modificação, redistribuição, hospedagem pública e uso comercial exigem autorização à parte. Consulte a [licença de testes](./LICENSE.md).

<p align="center"><sub>© 2026 IceDuD &nbsp;·&nbsp; <a href="https://github.com/peers/peerjs/blob/master/LICENSE">PeerJS 1.5.5</a> &nbsp;·&nbsp; <a href="./CONTRIBUTING.md">Como contribuir</a> &nbsp;·&nbsp; <a href="./LICENSE.md">Licença de testes</a></sub></p>
