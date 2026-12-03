// ① Firebase 콘솔 → 프로젝트 설정 → 내 앱(웹)에서 복사한 값을 붙여넣으세요.
export const firebaseConfig = {
  apiKey: "여기에-API-KEY",
  authDomain: "프로젝트ID.firebaseapp.com",
  projectId: "프로젝트ID",
  storageBucket: "프로젝트ID.appspot.com",
  messagingSenderId: "000000000000",
  appId: "1:000000000000:web:0000000000000000"
};

// ② 관리자(출석부를 만들고 볼 사람)의 구글 계정 이메일.
//    firestore.rules 안의 이메일과 똑같이 맞춰 주세요.
export const ADMIN_EMAILS = [
  "your-email@gmail.com"
];
