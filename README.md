# 교사 연수 전자서명 출석부 (GitHub Pages + Firebase Firestore)

QR 찍기 → 연수명 확인 → 학교·이름 확인 → 손가락 서명 → A4 출석부(PDF) 자동 작성

| 파일 | 역할 |
|---|---|
| `index.html` / `admin.js` | 관리자 화면 (연수 만들기, QR, 실시간 참석 현황, 마감, 출력) |
| `sign.html` / `sign.js` | 선생님 서명 화면 (QR로 접속) |
| `print.html` / `print.js` | A4 출석부 (인쇄 또는 PDF 저장) |
| `firebase-config.js` | **내 Firebase 설정 + 관리자 이메일 (꼭 수정)** |
| `common.js`, `style.css` | 공통 코드·디자인 |
| `firestore.rules` | Firestore 보안 규칙 (콘솔에 붙여넣기) |

---

## 1. Firebase 준비 (약 10분)

1. https://console.firebase.google.com → **프로젝트 추가** (애널리틱스는 꺼도 됨)
2. **빌드 → Firestore Database → 데이터베이스 만들기**
   - 위치: `asia-northeast3 (서울)` 권장 / **프로덕션 모드**로 시작
3. **빌드 → Authentication → 시작하기 → 로그인 방법 → Google → 사용 설정**
4. **프로젝트 설정(⚙) → 일반 → 내 앱 → 웹(</>) 앱 추가**
   - 나오는 `firebaseConfig` 값을 `firebase-config.js`에 붙여넣기
   - 같은 파일의 `ADMIN_EMAILS`에 내 구글 이메일 입력 (여러 명 가능)
5. **Firestore Database → 규칙** 탭에 `firestore.rules` 내용을 붙여넣고
   `your-email@gmail.com`을 내 이메일로 바꾼 뒤 **게시**
   - 관리자가 여러 명이면 `['a@gmail.com', 'b@gmail.com']`

## 2. GitHub Pages 올리기

1. GitHub에서 새 저장소 만들기 (예: `attendance`, Public)
2. **Add file → Upload files**로 이 폴더의 파일 전부 업로드 → Commit
3. **Settings → Pages → Source: Deploy from a branch → `main` / `(root)` → Save**
4. 1~2분 뒤 주소 생성: `https://내아이디.github.io/attendance/`
5. **Firebase → Authentication → 설정 → 승인된 도메인 → `내아이디.github.io` 추가**
   (이걸 안 하면 관리자 로그인이 안 됩니다)

## 3. 사용 방법

1. `https://내아이디.github.io/attendance/` 접속 → 구글 로그인
2. **+ 새 연수** → 연수명·날짜·장소 입력
   - **명단(선택)**: 엑셀에서 `학교 | 이름` 두 열을 복사해 붙여넣으면
     선생님들은 학교→이름을 목록에서 고르기만 하면 됩니다 (오타 없음, 미서명자 확인 가능)
   - 명단이 없으면 선생님이 직접 입력
3. **QR 화면에 크게 띄우기** → 연수장 TV/프로젝터에 띄움 (화면 클릭하면 닫힘)
4. 관리자 화면에서 서명이 실시간으로 올라옴
5. 연수가 끝나면 **서명 마감하기**
6. **A4 출석부** → 정렬·쪽당 인원 선택 → **인쇄 / PDF 저장**
   - 인쇄 창에서 대상 `PDF로 저장`, 용지 `A4`, 여백 `없음`, 배율 `100%`
   - PDF 파일명은 `출석부_연수명_날짜`로 자동 지정됨

### 자주 생기는 상황
- **잘못 서명함** → 관리자 화면에서 그 줄 `삭제` → 다시 서명하면 됨
- **같은 사람이 두 번 서명** → 학교+이름이 같으면 자동으로 막힘
- **명단에 없는 사람** → 서명 화면의 “명단에 제 이름이 없어요”로 직접 입력 가능 (출석부 맨 뒤에 추가됨)
- **한 휴대폰으로 여러 명 서명** → 완료 화면의 “다른 선생님 서명하기”

## 4. 참고
- 무료(Spark) 요금제로 충분합니다. 서명 1건은 약 5~20KB 이미지로 저장됩니다.
- `firebase-config.js`의 apiKey는 공개돼도 괜찮은 값입니다. 실제 보호는 보안 규칙이 합니다
  (서명 열람·삭제·연수 관리는 관리자 계정만 가능).
- 서명은 개인정보입니다. **PDF로 보관한 뒤에는 관리자 화면에서 ‘연수 삭제’**로 서버 데이터를 지우는 것을 권장합니다.
- 명단을 넣으면 서명 링크를 아는 사람은 대상자 학교·이름 목록을 볼 수 있습니다.
