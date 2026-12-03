import { db, auth, isAdmin, login, onAuthStateChanged, esc, fmtDate, fmtTime, makeKey, tsMillis } from "./common.js";
import { doc, getDoc, getDocs, collection } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $ = (id) => document.getElementById(id);
const tid = new URLSearchParams(location.search).get("id");
let t = null;
let attendees = [];

onAuthStateChanged(auth, async (user) => {
  if (!isAdmin(user)) {
    $("msg").textContent = user ? "관리자 계정이 아닙니다." : "관리자 로그인이 필요합니다.";
    $("loginArea").innerHTML = `<button class="go" id="lg">로그인</button>`;
    $("lg").onclick = login;
    return;
  }
  $("loginArea").innerHTML = "";
  if (!tid) { $("msg").textContent = "잘못된 주소입니다."; return; }
  try {
    const s = await getDoc(doc(db, "trainings", tid));
    if (!s.exists()) { $("msg").textContent = "연수를 찾을 수 없습니다."; return; }
    t = s.data();
    attendees = (await getDocs(collection(db, "trainings", tid, "attendees"))).docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (e) {
    $("msg").textContent = "불러오기 실패: " + e.message;
    return;
  }
  document.title = `출석부_${t.title}_${t.date || ""}`; // PDF 저장 시 기본 파일명
  const hasRoster = (t.roster || []).length > 0;
  $("incWrap").style.display = hasRoster ? "" : "none";
  if (!hasRoster) $("sort").value = "signed";
  $("msg").style.display = "none";
  render();
});

["sort", "inc", "per", "showTime"].forEach((id) => ($(id).onchange = render));
$("printBtn").onclick = () => window.print();

function buildRows() {
  const roster = t.roster || [];
  const order = new Map(roster.map((r, i) => [makeKey(r.school, r.name), i]));
  const signed = new Set(attendees.map((a) => a.id));
  let rows = attendees.map((a) => ({ ...a, key: a.id }));
  if (roster.length && $("inc").checked) {
    roster.forEach((r) => {
      const k = makeKey(r.school, r.name);
      if (!signed.has(k)) rows.push({ school: r.school, name: r.name, key: k });
    });
  }
  const sort = $("sort").value;
  const bySchool = (a, b) => a.school.localeCompare(b.school, "ko") || a.name.localeCompare(b.name, "ko");
  if (sort === "school") rows.sort(bySchool);
  else if (sort === "signed") rows.sort((a, b) => tsMillis(a.signedAt) - tsMillis(b.signedAt) || bySchool(a, b));
  else rows.sort((a, b) =>
    (order.get(a.key) ?? 1e9) - (order.get(b.key) ?? 1e9) || tsMillis(a.signedAt) - tsMillis(b.signedAt));
  return rows;
}

function render() {
  const rows = buildRows();
  const per = Number($("per").value);
  const rowh = Math.min(13, 190 / per).toFixed(2) + "mm";
  const showTime = $("showTime").checked;
  const pages = Math.max(1, Math.ceil(rows.length / per));
  const total = attendees.length;
  const rosterN = (t.roster || []).length;
  const when = [fmtDate(t.date), t.time].filter(Boolean).join(" ");

  const cols = showTime
    ? `<col style="width:11mm"><col><col style="width:30mm"><col style="width:52mm"><col style="width:17mm">`
    : `<col style="width:11mm"><col><col style="width:32mm"><col style="width:62mm">`;

  let html = "";
  for (let p = 0; p < pages; p++) {
    const chunk = rows.slice(p * per, (p + 1) * per);
    let body = "";
    for (let i = 0; i < per; i++) {
      const r = chunk[i];
      const n = p * per + i + 1;
      body += r
        ? `<tr><td>${n}</td><td>${esc(r.school)}</td><td>${esc(r.name)}</td>
             <td class="sig">${r.signature ? `<img src="${r.signature}" alt="">` : ""}</td>
             ${showTime ? `<td class="t">${r.signedAt ? fmtTime(r.signedAt) : ""}</td>` : ""}</tr>`
        : `<tr><td>${n}</td><td></td><td></td><td></td>${showTime ? "<td></td>" : ""}</tr>`;
    }
    html += `
    <section class="page" style="--rowh:${rowh}">
      <h1>연수 출석부</h1>
      <table class="info">
        <colgroup><col style="width:24mm"><col><col style="width:24mm"><col style="width:48mm"></colgroup>
        <tr><th>연 수 명</th><td colspan="3">${esc(t.title)}</td></tr>
        <tr><th>일 시</th><td>${esc(when)}</td><th>장 소</th><td>${esc(t.place || "")}</td></tr>
        <tr><th>주관/강사</th><td>${esc(t.host || "")}</td><th>참석 인원</th><td>${total}명${rosterN ? ` / 대상 ${rosterN}명` : ""}</td></tr>
      </table>
      <table class="att">
        <colgroup>${cols}</colgroup>
        <thead><tr><th>번호</th><th>소속(학교)</th><th>성 명</th><th>서 명</th>${showTime ? "<th>시각</th>" : ""}</tr></thead>
        <tbody>${body}</tbody>
      </table>
      <div class="foot"><span>전자서명 출석부</span><span>${p + 1} / ${pages}</span></div>
    </section>`;
  }
  $("pages").innerHTML = html;
}
