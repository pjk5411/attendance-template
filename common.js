import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, signOut, onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { firebaseConfig, ADMIN_EMAILS } from "./firebase-config.js";

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
export { onAuthStateChanged };

export const FS = "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

export const isAdmin = (user) =>
  !!user && ADMIN_EMAILS.map((e) => e.toLowerCase()).includes((user.email || "").toLowerCase());

export async function login() {
  const provider = new GoogleAuthProvider();
  try {
    await signInWithPopup(auth, provider);
  } catch (e) {
    if (["auth/popup-blocked", "auth/operation-not-supported-in-this-environment"].includes(e.code)) {
      await signInWithRedirect(auth, provider);
    } else if (e.code !== "auth/popup-closed-by-user") {
      alert("로그인 실패: " + e.message);
    }
  }
}
export const logout = () => signOut(auth);

// ---------- 문자열 도우미 ----------
export const clean = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
export const cleanName = (s) => String(s ?? "").replace(/\s+/g, "");
// 같은 학교+이름은 같은 문서 ID → 중복 서명 방지
export const makeKey = (school, name) =>
  (cleanName(school) + "_" + cleanName(name)).replace(/[\/.#\[\]]/g, "");

export const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const toDate = (ts) => (!ts ? null : ts.toDate ? ts.toDate() : new Date(ts));
export function fmtTime(ts) {
  const d = toDate(ts);
  if (!d) return "";
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
export function fmtDate(str) {
  if (!str) return "";
  const d = new Date(str + "T00:00:00");
  if (isNaN(d)) return str;
  const w = "일월화수목금토"[d.getDay()];
  return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}.(${w})`;
}
export const tsMillis = (ts) => toDate(ts)?.getTime() ?? Number.MAX_SAFE_INTEGER;

// 명단 붙여넣기 해석: "학교, 이름" / 탭(엑셀 복사) / "번호 학교 이름" 모두 허용
export function parseRoster(text) {
  const out = [];
  const seen = new Set();
  for (const line of String(text || "").split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    let parts = t.split(/\t|,/).map(clean).filter(Boolean);
    if (parts.length < 2) {
      const sp = t.split(/\s+/);
      if (sp.length < 2) continue;
      parts = [sp.slice(0, -1).join(" "), sp[sp.length - 1]];
    }
    if (parts.some((p) => /^(이름|성명|성 명)$/.test(p))) continue; // 머리글 줄
    if (/^\d+$/.test(parts[0]) && parts.length >= 3) parts = parts.slice(1);
    const school = clean(parts[0]);
    const name = cleanName(parts[1]);
    if (/학교|소속/.test(school) && /이름|성명/.test(name)) continue; // 머리글 줄
    const k = makeKey(school, name);
    if (!school || !name || seen.has(k)) continue;
    seen.add(k);
    out.push({ school, name });
  }
  return out;
}
