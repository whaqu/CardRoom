# CardRoom

세븐 포커, 텍사스 홀덤, 블랙잭, 다우트, 컬러 카드, 원카드. 초대 코드로 친구와 하거나 AI와 합니다. 세로 화면 전용.

- 화면: `docs/` (GitHub Pages)
- 게임 서버: Supabase Edge Function `cardroom` (`src/`, `games/`)
- 계정·전적·방: `supabase/schema.sql` (`cardroom_` 테이블)

## 설치

1. Supabase SQL Editor에서 `supabase/schema.sql` 실행
2. `supabase/functions/cardroom/index.ts`를 함수 이름 `cardroom`으로 배포 (JWT 검증 끔)
3. GitHub 저장소 Settings → Pages → Branch `main`, 폴더 `/docs`

## 개발

    npm install
    npm test        # 게임 규칙 테스트
    npm run build   # Edge Function 파일 생성

## 규칙 메모

- 전적: 포커는 칩을 건 판마다, 블랙잭은 라운드마다(무승부 제외), 나머지는 게임마다. 진행 중 나가면 패.
- 접속이 끊기면 AI가 대신 둡니다. 같은 계정으로 다른 기기에서 로그인하면 이어서 합니다.
- 칩은 게임 점수이며 현금 가치가 없습니다.
