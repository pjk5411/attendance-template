import { db, clean, cleanName, makeKey, esc, fmtDate } from "./common.js";
import { doc, getDoc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $ = (id) => document.getElementById(id);
const show = (id, on = true) => $(id).classList.toggle("hidden", !on);
const steps = ["loading", "err", "step1", "step2", "done"];
const go = (id) => steps.forEach((s) => show(s, s === id));

const tid = new URLSearchParams(location.search).get("id");
let training = null;
let roster = [];
let manual = false;
let who = null; // { school, name }

function fail(html) { $("err").innerHTML = html; go("err"); }

async function init() {
  if (!tid) return fail("잘못된 링크입니다.<br>QR코드를 다시 찍어 주세요.");
  try {
    const snap = await getDoc(doc(db, "trainings", tid));
    if (!snap.exists()) return fail("연수 정보를 찾을 수 없습니다.");
    training = snap.data();
  } catch (e) {
    return fail("연결에 실패했습니다.<br>잠시 후 다시 시도해 주세요.<br><small>" + esc(e.message) + "</small>");
  }
  if (!training.open) return fail(`<h3>${esc(training.title)}</h3>출석 서명이 마감되었습니다.`);

  $("tTitle").textContent = training.title;
  $("tMeta").textContent = [fmtDate(training.date) + (training.time ? " " + training.time : ""), training.place, training.host]
    .filter((s) => s && s.trim()).join(" · ");

  roster = Array.isArray(training.roster) ? training.roster : [];
  setManual(roster.length === 0);
  if (roster.length) fillSchools();

  const prev = localStorage.getItem("signed_" + tid);
  if (prev) { $("doneMsg").textContent = prev + " 선생님은 이미 이 기기에서 서명하셨습니다."; go("done"); }
  else go("step1");
}

function setManual(on) {
  manual = on;
  show("rosterBox", !on);
  show("manualBox", on);
}

function fillSchools() {
  const schools = [...new Set(roster.map((r) => r.school))].sort((a, b) => a.localeCompare(b, "ko"));
  $("selSchool").innerHTML = `<option value="">학교를 선택하세요</option>` +
    schools.map((s) => `<option>${esc(s)}</option>`).join("");
  if (schools.length === 1) { $("selSchool").value = schools[0]; fillNames(); }
}
function fillNames() {
  const s = $("selSchool").value;
  const names = roster.filter((r) => r.school === s).map((r) => r.name).sort((a, b) => a.localeCompare(b, "ko"));
  $("selName").innerHTML = `<option value="">이름을 선택하세요</option>` + names.map((n) => `<option>${esc(n)}</option>`).join("");
  $("selName").disabled = !s;
}
$("selSchool").onchange = fillNames;
$("notInList").onclick = () => {
  setManual(true);
  $("inSchool").value = $("selSchool").value;
  $("inName").focus();
};

$("toStep2").onclick = () => {
  const school = manual ? clean($("inSchool").value) : $("selSchool").value;
  const name = manual ? cleanName($("inName").value) : $("selName").value;
  if (!school) return alert("학교를 입력(선택)해 주세요.");
  if (!name) return alert("이름을 입력(선택)해 주세요.");
  who = { school, name };
  $("cSchool").textContent = school;
  $("cName").textContent = name;
  go("step2");
  resizePad();
};
$("back").onclick = () => go("step1");

// ---------- 서명 패드 ----------
const canvas = $("pad");
const ctx = canvas.getContext("2d");
let strokes = [];
let current = null;

function style(c) { c.lineWidth = 2.6; c.lineCap = "round"; c.lineJoin = "round"; c.strokeStyle = "#111"; }
function drawStroke(c, pts) {
  if (!pts.length) return;
  c.beginPath();
  c.moveTo(pts[0].x, pts[0].y);
  if (pts.length === 1) c.lineTo(pts[0].x + 0.1, pts[0].y + 0.1);
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i + 1].x) / 2, my = (pts[i].y + pts[i + 1].y) / 2;
    c.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
  }
  if (pts.length > 1) c.lineTo(pts.at(-1).x, pts.at(-1).y);
  c.stroke();
}
function redraw() {
  const r = canvas.getBoundingClientRect();
  ctx.clearRect(0, 0, r.width, r.height);
  style(ctx);
  strokes.forEach((s) => drawStroke(ctx, s));
  show("padGuide", strokes.length === 0);
}
function resizePad() {
  const r = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(r.width * dpr);
  canvas.height = Math.round(r.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  redraw();
}
window.addEventListener("resize", () => { if (!$("step2").classList.contains("hidden")) resizePad(); });

const pos = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
canvas.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  canvas.setPointerCapture(e.pointerId);
  current = [pos(e)];
  strokes.push(current);
  show("padGuide", false);
});
canvas.addEventListener("pointermove", (e) => {
  if (!current) return;
  e.preventDefault();
  const p = pos(e), last = current.at(-1);
  if (Math.hypot(p.x - last.x, p.y - last.y) < 1) return;
  current.push(p);
  style(ctx);
  ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke();
});
const end = () => { if (current) { current = null; redraw(); } };
canvas.addEventListener("pointerup", end);
canvas.addEventListener("pointercancel", end);
$("clear").onclick = () => { strokes = []; redraw(); };

// 서명 부분만 잘라 작은 투명 PNG로 변환 (보통 5~20KB)
function exportSignature() {
  const pts = strokes.flat();
  if (pts.length < 8) return null;
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const pad = 6;
  const minX = Math.min(...xs) - pad, minY = Math.min(...ys) - pad;
  const w = Math.max(...xs) + pad - minX, h = Math.max(...ys) + pad - minY;
  const scale = Math.min(480 / w, 160 / h, 2);
  const out = document.createElement("canvas");
  out.width = Math.ceil(w * scale);
  out.height = Math.ceil(h * scale);
  const c = out.getContext("2d");
  c.scale(scale, scale);
  c.translate(-minX, -minY);
  style(c);
  strokes.forEach((s) => drawStroke(c, s));
  return out.toDataURL("image/png");
}

$("submit").onclick = async () => {
  const signature = exportSignature();
  if (!signature) return alert("서명을 해 주세요.");
  if (signature.length > 280000) return alert("서명이 너무 큽니다. 지우고 조금 작게 다시 서명해 주세요.");
  const btn = $("submit");
  btn.disabled = true; btn.textContent = "제출 중…";
  try {
    await setDoc(doc(db, "trainings", tid, "attendees", makeKey(who.school, who.name)), {
      school: who.school,
      name: who.name,
      signature,
      signedAt: serverTimestamp()
    });
    const label = `${who.school} ${who.name}`;
    localStorage.setItem("signed_" + tid, label);
    $("doneMsg").textContent = `${label} 선생님, 출석이 등록되었습니다.`;
    go("done");
  } catch (e) {
    if (e.code === "permission-denied") {
      alert("이미 서명이 등록되어 있거나 출석이 마감되었습니다.\n잘못 서명했다면 연수 담당자에게 말씀해 주세요.");
    } else {
      alert("제출에 실패했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.\n(" + e.message + ")");
    }
  } finally {
    btn.disabled = false; btn.textContent = "제출";
  }
};

$("another").onclick = () => {
  localStorage.removeItem("signed_" + tid);
  strokes = []; who = null;
  $("inName").value = ""; $("selName").value = "";
  go("step1");
};

init();
