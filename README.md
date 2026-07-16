# 🌱 github-grass

`github-grass`는 GitHub 사용자의 Contribution Calendar를 조회해
일별 기여 내역을 JSON 형태로 제공하는 Fastify 기반 API입니다.

브라우저에서 GitHub 프로필을 직접 긁어오지 않고, 간단한 HTTP 요청으로 사용자의 잔디 데이터를 가져올 수 있습니다.

```text
GET /grass/:username
```

```json
{
  "username": "octocat",
  "totalContributions": 527,
  "from": "2026-01-01",
  "to": "2026-12-31",
  "calendar": [
    {
      "date": "2026-01-01",
      "count": 3,
      "level": 2
    }
  ]
}
```

---

## 왜 만들었나요?

GitHub 잔디를 개인 홈페이지나 포트폴리오에 표시하려면 몇 가지 불편한 점이 있습니다.

- GitHub GraphQL API를 직접 호출해야 합니다.
- Personal Access Token을 클라이언트에 노출할 수 없습니다.
- Contribution Calendar 응답 구조를 직접 가공해야 합니다.
- 날짜 범위와 색상 단계 처리가 필요합니다.

`touch-grass`는 이러한 처리를 API 서버에 모아두고, 프론트엔드에서는 정리된 잔디 데이터만 사용할 수 있도록 합니다.

---

## 주요 기능

- GitHub 사용자 Contribution Calendar 조회
- 시작일과 종료일을 이용한 기간 지정
- 일별 기여 횟수 제공
- GitHub 기여 단계별 레벨 제공
- GitHub GraphQL 오류 표준화
- Fastify Schema 기반 요청 검증
- GitHub Token 서버 측 관리

---

## API

### 잔디 조회

```http
GET /grass/:username
```

### Query Parameters

| 이름   | 타입     | 필수   | 설명        |
| ------ | -------- | ------ | ----------- |
| `from` | `string` | 아니요 | 조회 시작일 |
| `to`   | `string` | 아니요 | 조회 종료일 |

### 요청 예시

```bash
curl "http://localhost:3000/grass/octocat?from=2026-01-01&to=2026-12-31"
```

### 응답 예시

```json
{
  "username": "octocat",
  "totalContributions": 527,
  "from": "2026-01-01",
  "to": "2026-12-31",
  "calendar": [
    {
      "date": "2026-01-01",
      "count": 0,
      "level": 0
    },
    {
      "date": "2026-01-02",
      "count": 4,
      "level": 2
    },
    {
      "date": "2026-01-03",
      "count": 11,
      "level": 4
    }
  ]
}
```

---

## 잔디 레벨

GitHub의 Contribution Level을 프론트엔드에서 사용하기 쉬운 숫자로 변환합니다.

| Level | 의미           |
| ----- | -------------- |
| `0`   | 기여 없음      |
| `1`   | 낮은 기여      |
| `2`   | 보통 기여      |
| `3`   | 높은 기여      |
| `4`   | 매우 높은 기여 |

```ts
const grassColors = ["#ebedf0", "#9be9a8", "#40c463", "#30a14e", "#216e39"];

const color = grassColors[day.level];
```

---

## 기술 스택

- Node.js
- TypeScript
- Fastify
- GitHub GraphQL API
- Node Test Runner
- c8

---

## 시작하기

### 1. 저장소 복제

```bash
git clone https://github.com/your-name/touch-grass.git
cd touch-grass
```

### 2. 패키지 설치

```bash
npm install
```

### 3. 환경변수 설정

프로젝트 루트에 `.env` 파일을 생성합니다.

```env
GITHUB_TOKEN=github_pat_xxxxxxxxxxxxxxxxx
PORT=3000
```

GitHub Token은 서버에서만 사용해야 합니다.

`.env` 파일을 Git 저장소에 커밋하지 마세요.

### 4. 개발 서버 실행

```bash
npm run dev
```

서버는 기본적으로 다음 주소에서 실행됩니다.

```text
http://localhost:3000
```

---

## Scripts

```bash
npm run dev
```

개발 서버를 실행하고 TypeScript 변경사항을 감시합니다.

```bash
npm run build
```

TypeScript 코드를 빌드합니다.

```bash
npm start
```

빌드된 Fastify 애플리케이션을 실행합니다.

```bash
npm test
```

테스트를 실행합니다.

---

## 프로젝트 구조

```text
touch-grass
├─ src
│  ├─ plugins
│  ├─ routes
│  │  └─ grass
│  ├─ services
│  │  └─ github-contributions.ts
│  ├─ types
│  └─ app.ts
├─ test
├─ .env.example
├─ package.json
├─ tsconfig.json
└─ README.md
```

---

## 오류 응답

존재하지 않는 사용자이거나 GitHub API 요청에 실패한 경우 표준화된 오류를 반환합니다.

```json
{
  "statusCode": 404,
  "code": "GITHUB_USER_NOT_FOUND",
  "error": "Not Found",
  "message": "GitHub 사용자를 찾을 수 없습니다."
}
```

GitHub API 호출 한도를 초과한 경우 다음과 같이 응답할 수 있습니다.

```json
{
  "statusCode": 429,
  "code": "GITHUB_RATE_LIMIT_EXCEEDED",
  "error": "Too Many Requests",
  "message": "GitHub API 요청 한도를 초과했습니다."
}
```

---

## 사용 예시

`touch-grass`에서 받은 데이터로 포트폴리오에 잔디를 표시할 수 있습니다.

```ts
const response = await fetch("https://your-api.example.com/grass/octocat");

if (!response.ok) {
  throw new Error("잔디를 가져오지 못했습니다.");
}

const grass = await response.json();
```

```tsx
<ul className="grid grid-flow-col grid-rows-7 gap-1">
  {grass.calendar.map((day) => (
    <li
      key={day.date}
      title={`${day.date}: ${day.count} contributions`}
      data-level={day.level}
      className="size-2 rounded-sm"
    />
  ))}
</ul>
```

---

## License

MIT License
