[English](README.en.md) · [简体中文](README.md) · [繁體中文](README.zh-Hant.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · **Português**

# APEX KART · Kit de pilotos de IA

[Baixe o kit](https://github.com/IceDuD/apex-kart/raw/refs/heads/main/assets/APEX-KART-Driver-Kit.zip) no computador e **extraia todo o conteúdo do ZIP**. Na pasta extraída, clique duas vezes em [START.html](START.html). A ferramenta de treino básico funciona offline no navegador. Você não precisa programar nem instalar nada. A página usa o idioma do navegador e permite trocar de idioma a qualquer momento.

## Treine seu primeiro piloto

1. **Escolha um ponto de partida.** Use o piloto de exemplo [tyro-AI](docs/tyro-AI.kartai.json) ou carregue um arquivo `.kartai.json` do computador. Escolha uma das pistas compatíveis com o piloto. O arquivo exportado **só vale para essa pista**.
2. **Dê um nome ao piloto.** Informe seu apelido e o nome do modelo. Pilotos novos começam na versão 1. Ao carregar um arquivo, a ferramenta sugere o número da próxima versão. Você pode alterar esse número.
3. **Comece o treino.** Cada rodada testa um número fixo de variações com pequenos ajustes aleatórios nos parâmetros e mantém a que completar três voltas válidas sem adversários no menor tempo total. Você pode parar antes do fim e manter o melhor resultado válido até o momento ou continuar por mais uma rodada. Só o tempo total conta. Nenhum estilo de pilotagem recebe bônus. Nem toda rodada melhora o tempo, e um bom tempo individual não garante a vitória em um duelo.
4. **Baixe o piloto antes de fechar a página.** Mantenha o nome do arquivo no formato `apelido-modelo.kartai.json`, por exemplo `Mika-Orbit.kartai.json`. Se o navegador acrescentar ` (1)`, remova esse trecho antes da importação. As versões de um mesmo piloto valem para todas as pistas. O treinador pula os números já baixados nesta sessão. Ao reabrir a página, verifique se a `revision` é diferente das que estão na garagem e salve cada versão em uma pasta separada.

## Dispute uma corrida com a IA de um amigo

Abra [APEX KART](https://icedud.github.io/apex-kart/#start) no computador e selecione **Ranking → Pilotos IA → Importar pilotos**. Importe os dois arquivos juntos ou separadamente. Escolha uma pista compatível com os dois pilotos, clique nos nomes em vermelho e azul para definir a dupla e selecione **Ver corrida**. Também dá para assistir pelo celular ou tablet. Os pilotos importados e os resultados ficam salvos no navegador atual. Guarde os arquivos baixados.

Você também pode escolher a linguagem de programação, o modelo e o método de treino. Siga a [especificação do arquivo de piloto (em inglês)](docs/APEX-KART-Driver-v0.2.en.md). O kit inclui a ferramenta de treino básico e um piloto de exemplo. Os adversários oficiais estão disponíveis no jogo. A ferramenta avançada de treino não faz parte do kit.

## Validação e testes offline (opcional)

Com o Node.js 20 ou mais recente, execute os comandos abaixo na pasta extraída. Não é preciso acessar a internet nem instalar pacotes npm. O avaliador lê o arquivo do piloto e exibe os resultados sem alterar os parâmetros.

```sh
node evaluate.js "docs/tyro-AI.kartai.json" all check
node evaluate.js "docs/tyro-AI.kartai.json" all solo
node evaluate.js "docs/tyro-AI.kartai.json" 0 vs
```

Substitua o primeiro argumento pelo caminho do seu arquivo. O segundo argumento é o ID da pista, de `0` a `3`, ou `all` para testar todas as pistas listadas no arquivo. O avaliador exibe uma linha de JSON por pista.

| Modo | Resultado |
| --- | --- |
| `check` | Verifica o nome do arquivo, a estratégia e a versão da pista. Se estiver tudo certo, retorna `valid: true`. |
| `solo` | O piloto corre três voltas sozinho. `totalMs` é o tempo total e `bestMs` é o menor tempo entre a segunda e a terceira volta. Os dois valores são dados em milissegundos ou ficam como `null` se o piloto não terminar. |
| `vs` | O piloto disputa duas corridas contra tyro-AI, alternando as posições de largada. `seat` indica a sua posição e `winner` a do vencedor. `0` indica o kart vermelho e `1` o azul. `-1` indica empate e `-2` que nenhum dos pilotos terminou. |

## Dados das pistas

Cada arquivo JSON contém amostras de uma volta completa. Você pode ler esses dados em Python, C++ ou outra linguagem. O simulador gera as mesmas pistas a partir das curvas e funções de terreno de `assets/sim.js`. As alterações no JSON só afetam programas que leem esse arquivo.

| Arquivo | Pista |
| --- | --- |
| [tracks/0.json](tracks/0.json) | Costa Azul |
| [tracks/1.json](tracks/1.json) | Cânion Vermelho |
| [tracks/2.json](tracks/2.json) | Circuito Alpino |
| [tracks/3.json](tracks/3.json) | Cidade Neon |

- `id`, `recordId` e `rules` identificam a pista, a versão da pista e a versão do regulamento. `length` é o comprimento de uma volta, `width` é a largura total da pista principal, `laps` é o número de voltas e `cuts` traz as distâncias até os três pontos de cronometragem de cada volta. As distâncias são dadas em metros, os tempos em segundos e os ângulos em radianos.
- `grid` lista as posições e orientações de largada, primeiro do kart vermelho e depois do azul. `progress` é a distância acumulada. A linha de largada fica em 0 e o grid em −5. `offset` é positivo à direita do piloto.
- `samples` começa na linha de largada, com intervalo `spacing` entre os pontos. O último ponto se liga ao primeiro. Em cada ponto, `s` é a distância percorrida na volta. `center`, `left` e `right` fornecem as coordenadas `[x, y, z]` do centro e das bordas da pista principal. A elevação corresponde a y. Com orientação `angle`, o vetor de avanço no plano x–z é `[sin(angle), cos(angle)]`.
- `shortcut` vale `null` quando não há atalho. Caso haja, `start` e `end` delimitam a bifurcação, `split` e `merge` delimitam a barreira divisória e `side` vale −1 à esquerda ou +1 à direita. Cada amostra nesse trecho inclui um objeto `branch` com as coordenadas 3D da borda interna `insideEdge`, da borda externa `outsideEdge` e da linha de referência `guide`. `boost` indica a zona de aceleração. Sem barreira, é possível dirigir até a borda externa. Onde há barreira, a faixa transitável do atalho é `inner ≤ offset × side ≤ outer`. A aceleração também depende da frenagem, da orientação, da velocidade e da proteção ao retornar à pista.

## Simulador

`assets/sim.js` contém as curvas da pista, a física e a cronometragem. Use `sim.at(s, offset)` para obter uma posição interpolada, `sim.height(x, z)` para consultar a elevação e `sim.shortcutAt(s)` e `sim.inBoostLane(s, offset)` para consultar o atalho e a zona de aceleração.

`assets/drivers.js` interpreta os arquivos dos pilotos, lê as observações e gera os comandos de pilotagem. `assets/driver-race.js` calcula as ações dos dois pilotos com base no mesmo estado da corrida. `assets/tape.js` registra as trajetórias.
