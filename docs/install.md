# 설치

> **English summary** — Needs Node.js 22.13+, git, curl and Claude Code. One line: `curl -fsSL https://raw.githubusercontent.com/gosky2/marudeck/main/install.sh | sh` (run again to update). By hand: `npm ci && npm link`, `marudeck init`, `marudeck start`, `marudeck hook install`. Docker: fill `.env`, `docker compose up -d --build`, then `join.sh`. After a reboot run `marudeck start` (the Docker version starts by itself). To connect other machines, make the hub reachable (`PUBLIC_URL`, `HOST`, HTTPS proxy) and run `marudeck join-command`'s one-liner there, then approve the code in the hub's to-do tab.

## 필요한 것

| | 버전 | 왜 |
|---|---|---|
| Node.js | 22.13 이상 | 허브 서버(`node:sqlite`)와 `marudeck` 명령 |
| Claude Code | 최신 | 세션. `claude auth login`으로 로그인해 둠 |
| git | | 설치 스크립트가 저장소를 받을 때 |
| curl, sh | | 훅 스크립트. 윈도우는 Git Bash(Claude Code가 훅을 Git Bash로 돌림) |
| python3 | 선택 | 있으면 세션 답·토큰 사용량을 허브 대화창에 보여 줌(없으면 '쉬는 중'만) |
| Docker | 선택 | 허브를 컨테이너로 돌릴 때 |

## 1. 한 컴퓨터에 설치 (가장 흔한 경우)

```sh
curl -fsSL https://raw.githubusercontent.com/gosky2/marudeck/main/install.sh | sh
```

먼저 읽어 보려면 [`install.sh`](../install.sh). `~/marudeck`에 받고, `~/.local/bin/marudeck`을 만들고, 비밀번호를 정하고, 허브를 켜고, 훅을 넣은 뒤 `marudeck doctor`로 점검합니다. sudo는 쓰지 않습니다. 받을 폴더는 `MARUDECK_DIR`, 처음 설치할 때 포트는 `MARUDECK_PORT`로 바꿉니다: `curl … | MARUDECK_PORT=4300 sh`.

- **새 판으로**: 같은 줄을 다시 실행. 비밀번호와 자료(`~/marudeck/data`)는 그대로입니다.
- **컴퓨터를 다시 켰을 때**: `marudeck start`. 저절로 켜지게 하려면 Docker로 쓰는 것이 간단합니다.

손으로 하려면:

```sh
git clone https://github.com/gosky2/marudeck.git && cd marudeck
npm ci
npm link                # 전역 `marudeck` 명령. 권한 오류(EACCES)가 나면 sudo 대신 `node cli/marudeck.mjs …`로 쓰거나 위의 한 줄 설치를 쓰세요
marudeck init              # .env, marudeck.config.json 생성. 화면 비밀번호가 한 번 출력됨
marudeck start             # 백그라운드로 허브 실행 → http://localhost:4200 (로그 .marudeck/hub.log)
marudeck hook install      # ~/.claude에 훅 스크립트·ai-hub.env, settings.json에 훅 5종 합치기
marudeck doctor
```

`marudeck init` 옵션: `--machine 이름`(허브에 보일 컴퓨터 이름, 기본 hostname), `--port 4300`, `--url https://hub.example.com`, `--workspace ~/marudeck-sessions`(세션 폴더 기본 위치), `--lang ko|en`(허브가 세션에 쓰는 글·역할·스크립트의 언어, 기본은 컴퓨터 언어), `--force`(비밀값 다시 만들기).

이미 켜져 있던 Claude Code 세션은 다시 시작해야 훅이 붙습니다. 그 뒤 새로 여는 세션은 자동으로 허브에 `[컴퓨터] 폴더이름` 카드로 뜹니다.

### Docker

Node.js가 없어도 됩니다. 비밀값을 채우고 켭니다.

```sh
git clone https://github.com/gosky2/marudeck.git && cd marudeck
cp .env.example .env
for k in VIEW_PASSWORD EVENT_TOKEN COOKIE_SECRET; do
  sed -i.bak "s|^$k=.*|$k=$(openssl rand -hex 24)|" .env
done; rm .env.bak
sed -i.bak 's/^HUB_LANG=.*/HUB_LANG=ko/' .env && rm .env.bak   # 세션에 쓰는 글의 언어: ko 또는 en
chmod 600 .env
docker compose up -d --build
grep VIEW_PASSWORD .env   # 화면 비밀번호
```

훅은 Docker 밖, Claude Code가 도는 컴퓨터에 넣습니다. 아래를 실행하고 허브의 **내 할 일**에서 코드를 확인합니다.

```sh
curl -fsSL http://localhost:4200/join.sh | sh -s -- "my-pc"
```

Node.js가 있으면 `marudeck init`, `marudeck start --docker`, `marudeck hook install`로 같은 일을 합니다. 새 판은 `git pull` 뒤 `docker compose up -d --build`.

데이터는 `./data`(sqlite DB와 올린 파일)에 남습니다. 컨테이너는 `127.0.0.1:${PORT}`에만 열립니다.

## 2. 설정

`.env`(비밀값, git에 안 들어감)와 `marudeck.config.json`(CLI 설정). 예시는 [`.env.example`](../.env.example), [`marudeck.config.example.json`](../marudeck.config.example.json).

| 키 | 기본 | 뜻 |
|---|---|---|
| `VIEW_PASSWORD` | 무작위 | 화면 로그인 비밀번호 |
| `EVENT_TOKEN` | 무작위 | 이 컴퓨터 훅이 쓰는 관리자 토큰(다른 컴퓨터는 승인으로 따로 받음) |
| `COOKIE_SECRET` | 무작위 | 로그인 쿠키·공유 링크 서명 |
| `PORT` / `HOST` | 4200 / 127.0.0.1 | 듣는 곳. 다른 컴퓨터에서 붙으려면 `0.0.0.0` 또는 프록시 |
| `PUBLIC_URL` | http://localhost:4200 | 다른 컴퓨터·공유 링크가 쓰는 주소 |
| `SHORT_URL` | (없음) | 짧은 공유 주소용 도메인(그 도메인의 `/s/`를 허브로 프록시) |
| `COOKIE_PATH` | `/` | 프록시 아래 `/marudeck/`에 둘 때 |
| `TEXT_LIMIT` | 4000 | 지시·메시지·답을 기록에 남길 글자 수. 대화창 답도 이 길이까지(0이면 내용 안 남김) |
| `DB_PATH` / `FILES_DIR` | data/hub.db / data/files | 저장 위치 |
| `TZ` | 시스템 | 토큰 사용량의 '오늘' 기준 |

`marudeck.config.json`: `hubUrl`(CLI가 부를 허브 주소), `machine`, `workspace`, `rolesDir`, `claudeArgs`(세션을 띄울 때 `claude`에 더 넘길 인자, 예: `["--permission-mode", "plan"]`).

## 3. 다른 컴퓨터 붙이기

1. 허브를 그 컴퓨터에서 닿게 합니다. 인터넷에 열 땐 **HTTPS 리버스 프록시 뒤**에 둡니다(아래).
   `.env`: `PUBLIC_URL=https://hub.example.com`, 프록시 없이 같은 네트워크면 `HOST=0.0.0.0`, `PUBLIC_URL=http://<허브 IP>:4200`.
2. 허브 컴퓨터에서 `marudeck join-command` → 나온 한 줄을 그 컴퓨터 터미널(윈도우는 Git Bash)에서 실행:
   ```sh
   curl -fsSL https://hub.example.com/join.sh | sh -s -- "laptop"
   ```
3. 터미널에 승인 코드가 뜨고, 허브 **내 할 일**에 `새 기기 붙이기 승인`이 올라옵니다. 코드가 같으면 **했어요**.
4. 그 컴퓨터 전용 토큰이 `~/.claude/ai-hub.env`(600)에 저장되고, 훅이 `~/.claude/settings.json`에 합쳐집니다(백업 `settings.json.bak-ai-hub`).

그 컴퓨터에서 `marudeck` 명령도 쓰려면 저장소를 받아 `npm ci && npm link` 후 `marudeck.config.json`의 `hubUrl`을 허브 주소로, 환경 변수 `MARUDECK_PASSWORD`에 화면 비밀번호를 넣습니다(세션 띄우기·목록은 로컬 `claude`로 하고, 허브 조회만 비밀번호를 씀).

## 4. HTTPS 리버스 프록시 예 (nginx)

```nginx
location / {
  proxy_pass http://127.0.0.1:4200;
  proxy_http_version 1.1;
  proxy_set_header Upgrade $http_upgrade;      # 화면 실시간 갱신(웹소켓)
  proxy_set_header Connection "upgrade";
  proxy_set_header Host $host;
  proxy_read_timeout 120s;                     # 훅의 지시 기다리기(롱폴 50초)
  client_max_body_size 0;                      # 큰 파일 올리기
}
```

하위 경로(`/marudeck/`)에 둘 땐 `location /marudeck/ { proxy_pass http://127.0.0.1:4200/; … }`, `.env`에 `COOKIE_PATH=/marudeck/`, `PUBLIC_URL=https://example.com/marudeck`.

## 지우기

```sh
marudeck hook uninstall     # 이 컴퓨터 ~/.claude에서 허브 훅·스크립트·토큰 파일 제거 (settings.json 백업 후)
marudeck stop               # 또는 marudeck stop --docker
rm -rf data .env marudeck.config.json .marudeck
```

## AI Hub에서 올리기

MaruDeck의 예전 이름은 AI Hub입니다. 받아 둔 폴더에서 `git pull && npm ci`를 하고 `aihub stop`, `aihub start`, `aihub hook install`을 실행하면 됩니다. 비밀번호, 자료(`data/`), 훅, 붙여 둔 컴퓨터는 그대로입니다.

- `aihub` 명령은 계속 됩니다. 새 이름으로 쓰려면 그 폴더에서 `npm link`를 한 번 더 실행합니다.
- `aihub.config.json`, `.aihub/`, `AIHUB_*` 환경 변수는 있으면 그대로 씁니다. 옮길 필요가 없습니다.
- `~/.claude/ai-hub.env`, `AI_HUB_*`, `hub-*.sh`는 이름이 바뀌지 않았습니다.
- 다른 컴퓨터는 바로 바꾸지 않아도 됩니다. 새 스크립트를 받으려면 그 컴퓨터에서 `marudeck join-command`가 알려 주는 줄을 다시 실행합니다(토큰은 그대로).
- 허브가 쓰는 글의 언어가 생겼습니다. 처음 `start` 할 때 컴퓨터 언어로 정해집니다. `docker compose`로 바로 켠다면 `.env`에 `HUB_LANG=ko`를 적으세요(없으면 영어).
- GitHub의 옛 주소는 새 주소로 이어집니다.
