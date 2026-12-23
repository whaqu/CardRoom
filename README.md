# CardRoom

포커, 블랙잭, 다우트, 컬러 카드, 원카드. 초대 코드로 친구와 하거나 AI와 합니다. 세로 화면 전용.

## 실행

    npm install
    npm start

http://localhost:3000

## 계정과 전적

리프트 허브 Supabase의 계정(`hub_accounts`)을 씁니다.
전적 테이블은 `supabase/cardroom.sql`을 SQL Editor에서 한 번 실행해 만들고,
서버 환경변수 `CARDROOM_SECRET`을 설정해야 저장됩니다.

- 포커: 칩을 건 판마다, 블랙잭: 라운드마다(무승부 제외), 나머지: 게임마다 승/패
- 진행 중에 나가면 패

## 배포

Node 웹 서비스로 올립니다. Build `npm install`, Start `npm start`.

## 참고

- 방 정보는 서버 메모리에만 있어 재시작하면 사라집니다.
- 접속이 끊기면 20초 뒤부터 AI가 대신 둡니다. 같은 계정으로 다른 기기에서 로그인하면 이어서 합니다.
- 칩은 게임 점수이며 현금 가치가 없습니다.

## 테스트

    npm test
