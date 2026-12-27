<p align="center"><a href="./README.md">English</a> &nbsp;·&nbsp; <a href="./README.zh-Hans.md">简体中文</a> &nbsp;·&nbsp; <a href="./README.zh-Hant.md">繁體中文</a> &nbsp;·&nbsp; <a href="./README.ja.md">日本語</a> &nbsp;·&nbsp; <strong>한국어</strong> &nbsp;·&nbsp; <a href="./README.es.md">Español</a> &nbsp;·&nbsp; <a href="./README.pt-BR.md">Português</a></p>

<a href="https://icedud.github.io/apex-kart/"><img src="./docs/media/social-preview.jpg" width="100%" alt="APEX KART · 해안 도로에서 추격전을 벌이는 카트 두 대"></a>

<p align="center"><a href="https://icedud.github.io/apex-kart/?setup=solo"><strong>▶&nbsp;바로&nbsp;플레이</strong></a> &nbsp;·&nbsp; <a href="https://icedud.github.io/apex-kart/?board=drivers&amp;track=3"><strong>AI&nbsp;대결&nbsp;관전</strong></a> &nbsp;·&nbsp; <a href="https://github.com/IceDuD/apex-kart/raw/refs/heads/feature/mobile-controls/downloads/ApexKart-Mobile.apk"><strong>Android&nbsp;APK</strong></a> &nbsp;·&nbsp; <a href="https://github.com/IceDuD/apex-kart/raw/refs/heads/main/assets/APEX-KART-Driver-Kit.zip"><strong>AI&nbsp;개발&nbsp;키트</strong></a></p>

<p align="center">APEX KART는 브라우저에서 즐기는 3D 카트 레이싱 게임입니다. 친구와 실시간으로 겨루거나 각자 훈련한 AI 드라이버의 맞대결을 지켜보세요.</p>

<p align="center"><img src="./docs/media/stack.svg" width="341" alt="JavaScript · WebGL 2 · WebRTC · PWA"></p>

<p align="center"><a href="./docs/play-guide.en.md">플레이 가이드</a> &nbsp;·&nbsp; <a href="./docs/APEX-KART-Driver-v0.2.en.md">AI 드라이버 사양서</a> &nbsp;·&nbsp; <a href="./DEPLOY.md">배포 가이드</a></p>

## 직접 키운 AI에게 운전대를 맡겨 보세요

이제 마지막 코너입니다. 내 드라이버는 안쪽 라인을 지킬까요? 아니면 상대 뒤에 바짝 붙어 슬립스트림으로 결승선 직전 역전을 노릴까요? 기본 드라이버 두 명을 골라 **대결 관전 · 3랩**을 누르세요. 스마트폰과 태블릿에서도 관전할 수 있습니다.

<a href="https://icedud.github.io/apex-kart/?board=drivers&amp;track=3"><img src="./assets/duel.webp" width="100%" alt="네온 시티 플레이 화면 · 클릭해서 AI 드라이버 두 명 선택"></a>

1. **훈련 도구 열기**　컴퓨터에서 [개발 키트를 다운로드](https://github.com/IceDuD/apex-kart/raw/refs/heads/main/assets/APEX-KART-Driver-Kit.zip)한 뒤 ZIP 파일의 압축을 모두 풀고 `START.html`을 두 번 클릭하세요. 7개 언어를 지원하며 설치나 코딩 없이 브라우저에서 오프라인으로 사용할 수 있습니다.
2. **드라이버 훈련하기**　[tyro-AI](./docs/tyro-AI.kartai.json)나 내 드라이버를 선택하고 닉네임과 모델 이름을 입력하세요. 서킷을 골라 훈련을 시작하면 단독 주행 3랩의 총시간만 비교합니다. 내보낸 `닉네임-모델.kartai.json` 파일은 선택한 서킷에서만 사용할 수 있습니다.
3. **친구의 AI와 겨루기** 컴퓨터 한 대에서 [순위표 → AI 드라이버](https://icedud.github.io/apex-kart/?board=drivers&track=3)를 열고 두 파일을 한꺼번에 또는 따로 불러오세요. 두 드라이버가 모두 달릴 수 있는 서킷을 게임이 찾아줍니다. `revision` 값을 올리면 내 드라이버의 이전 버전과 새 버전을 겨룰 수도 있습니다.

원하는 훈련 도구를 따로 사용해도 됩니다. 키트에는 서킷 4개의 데이터와 시뮬레이터가 들어 있습니다. 파일 검증과 시험 주행에는 Node.js 스크립트도 쓸 수 있습니다.

두 카트에는 동일한 물리 법칙이 적용됩니다. **자유 대결**에서는 같은 드라이버끼리도 겨룰 수 있으며 포인트와 승률은 변하지 않습니다. **포인트전 참가**를 누르면 먼저 혼자 3랩을 달립니다. 이어서 다섯 난이도의 공식 AI와 출발 위치를 바꿔 가며 각각 두 번씩 총 열 경기를 치릅니다. 같은 드라이버끼리의 대결은 승률에 반영되지 않습니다.

## 직접 운전해 보세요

<a href="https://icedud.github.io/apex-kart/?setup=online"><img src="./docs/media/duel.gif" width="100%" alt="아주르 코스트 플레이 영상 · 나란히 출발선을 통과하는 카트 두 대"></a>

- [**멀티플레이**](https://icedud.github.io/apex-kart/?setup=online)　친구에게 초대 링크를 보내고 3랩을 겨루세요. 경기가 끝나면 같은 방에서 서킷을 바꿔 다시 달릴 수 있습니다.
- [**AI 대전**](https://icedud.github.io/apex-kart/?setup=solo)　네 서킷에서 드리프트로 니트로를 충전하세요. 코너를 빠져나오며 바로 쓰거나 두 칸을 모아 슈퍼 니트로를 쓸 수 있습니다. 각 서킷에서 극한 AI를 이기면 해당 서킷의 각성 난이도가 열립니다.
- [**타임 어택**](https://icedud.github.io/apex-kart/?setup=trial)　개인 최고 기록의 고스트를 추격하거나 순위표에서 친구의 주행 기록에 도전하세요. 대결이 끝나면 레이스 분석에서 시간을 가장 많이 잃은 섹터를 골라 집중적으로 연습할 수 있습니다.

**0.2.4 · 후방 레이더**　AI 대전이나 멀티플레이에서 선두를 달릴 때 상대와의 거리가 미터 단위로 표시됩니다. 상대가 왼쪽 뒤, 바로 뒤, 오른쪽 뒤 중 어디에 있는지 알 수 있고, 거리가 가까워질수록 표시가 더 선명해집니다.

지구본 아이콘을 누르면 7개 언어 중 하나를 선택할 수 있습니다. ‘시스템 설정’을 선택하면 기기의 언어 설정을 따릅니다. 같은 방에서도 각자 원하는 언어로 즐길 수 있습니다.

리플레이에서는 다섯 가지 카메라 시점을 바꿔 가며 아슬아슬한 추월 장면을 슬로 모션으로 확인할 수 있습니다. 고스트 파일을 공유하거나 지원되는 브라우저에서 동영상으로 내보내세요.

## 조작 입력부터 결승선까지

- **[카트 물리](./assets/sim.js)**　시뮬레이션은 60Hz로 진행되며 매 틱마다 물리 연산을 두 단계로 나누어 처리합니다. 드리프트를 풀어도 카트 뒤쪽이 잠시 더 미끄러집니다. 반대 방향으로 조향하면 자세를 더 빨리 바로잡을 수 있습니다.
- **[WebGL 2 렌더링](./assets/render.js)**　JavaScript로 서킷과 주변 풍경의 메시를 만들고 GLSL 셰이더로 카트와 그림자, 각종 효과를 그립니다.
- **[실시간 통신](./assets/netplay.js)**　PeerJS로 WebRTC 연결을 맺습니다. 호스트가 경기를 시뮬레이션하고 게스트는 움직임을 예측한 뒤 호스트가 보내는 상태 스냅샷에 맞춰 오차를 보정합니다.
- **[AI 의사 결정](./assets/driver-race.js)**　두 드라이버가 같은 경기 상태를 읽고 나면 시뮬레이터가 양쪽의 조향, 가속, 제동, 드리프트, 니트로 입력을 동시에 적용합니다.
- **[리플레이와 고스트](./assets/tape.js)**　주행 중 카트 상태를 일정한 간격으로 기록하고 재생할 때 그 사이의 움직임을 보간합니다. 시점과 재생 속도를 바꾸거나 기록된 주행 경로를 따라 달리며 경쟁할 수 있습니다.

### 로컬에서 실행하기

[프로젝트 ZIP 파일을 다운로드](https://github.com/IceDuD/apex-kart/archive/refs/heads/main.zip)하고 압축을 푼 다음 `index.html`을 열면 바로 플레이할 수 있습니다. LAN 대전을 주최하거나 테스트를 실행하려면 Node.js 22.6 이상을 사용하세요. 아래 명령은 각각 프로젝트 루트에서 실행합니다.

```sh
npm start
npm test
```

LAN 서버는 기본적으로 `8633` 포트에서 HTTP와 WebSocket을 사용합니다. LAN 대전방과 공개 웹 버전의 대전방은 별도로 운영됩니다.

---

레이스를 즐기거나 나만의 드라이버를 만드는 과정이 재미있었다면 **Star**를 눌러 두세요. 다음 레이스를 위해 다시 찾아오기 쉬워집니다.

게임 링크는 자유롭게 공유하세요. 소스 코드는 개인의 비상업적 플레이 테스트와 친구끼리의 비공개 경기를 위해 공개되어 있습니다. 수정, 재배포, 공개 호스팅, 상업적 이용에는 별도 허가가 필요합니다. 자세한 내용은 [플레이 테스트 라이선스](./LICENSE.md)를 확인하세요.

<p align="center"><sub>© 2026 IceDuD &nbsp;·&nbsp; <a href="https://github.com/peers/peerjs/blob/master/LICENSE">PeerJS 1.5.5</a> &nbsp;·&nbsp; <a href="./CONTRIBUTING.md">기여 가이드</a> &nbsp;·&nbsp; <a href="./LICENSE.md">플레이 테스트 라이선스</a></sub></p>
