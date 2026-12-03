import {
  db, auth, isAdmin, login, logout, onAuthStateChanged,
  esc, fmtTime, fmtDate, parseRoster, makeKey, tsMillis
} from "./common.js";
import {
  collection, doc, addDoc, updateDoc, deleteDoc, getDocs, onSnapshot,
  query, orderBy, serverTimestamp, writeBatch
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $ = (id) => document.getElementById(id);
const show = (id, on = true) => $(id).classList.toggle("hidden", !on);

let trainings = [];
let current = null;      // 선택한 연수 {id, ...}
let attendees = [];
let unsubList = null, unsubDoc = null, unsubAtt = null;
let editingId = null;

// ---------- 로그인 ----------
onAuthStateChanged(auth, (user) => {
  $("who").innerHTML = user ? `${esc(user.email)} <button id="logoutBtn" class="small">로그아웃</button>` : "";
  if (user) $("logoutBtn").onclick = logout;
  const admin = isAdmin(user);
  show("loginView", !user);
  show("denyView", !!user && !admin);
  show("adminView", admin);
  if (admin) startList();
  else { unsubList?.(); unsubDoc?.(); unsubAtt?.(); unsubList = unsubDoc = unsubAtt = null; }
});
$("loginBtn").onclick = login;
$("logoutBtn2").onclick = logout;

function view(name) {
  ["listView", "formView", "detailView"].forEach((v) => show(v, v === name));
  window.scrollTo(0, 0);
}

// ---------- 목록 ----------
function startList() {
  if (unsubList) return;
  unsubList = onSnapshot(
    query(collection(db, "trainings"), orderBy("createdAt", "desc")),
    (snap) => {
      trainings = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      renderList();
    },
    (err) => alert("목록을 불러오지 못했습니다: " + err.message)
  );
  const hid = location.hash.slice(1);
  if (hid) openDetail(hid); else view("listView");
}

function renderList() {
  if (!trainings.length) {
    $("tList").innerHTML = `<div class="card meta">아직 만든 연수가 없습니다. ‘+ 새 연수’를 눌러 시작하세요.</div>`;
    return;
  }
  $("tList").innerHTML = trainings.map((t) => `
    <div class="card t-item" data-id="${t.id}">
      <div><b>${esc(t.title)}</b>
        <div class="meta">${esc(fmtDate(t.date))} ${esc(t.time || "")} ${t.place ? "· " + esc(t.place) : ""}</div></div>
      <span class="badge ${t.open ? "on" : "off"}">${t.open ? "서명 받는 중" : "마감"}</span>
    </div>`).join("");
  $("tList").querySelectorAll(".t-item").forEach((el) => (el.onclick = () => openDetail(el.dataset.id)));
}

$("backList").onclick = () => {
  unsubDoc?.(); unsubAtt?.(); unsubDoc = unsubAtt = null;
  current = null; history.replaceState(null, "", location.pathname);
  view("listView");
};

// ---------- 만들기 / 수정 ----------
$("newBtn").onclick = () => {
  editingId = null;
  $("formTitle").textContent = "새 연수 만들기";
  ["fTitle", "fTime", "fPlace", "fHost", "fRoster"].forEach((id) => ($(id).value = ""));
  $("fDate").value = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  updateRosterCount();
  view("formView");
};
$("editBtn").onclick = () => {
  if (!current) return;
  editingId = current.id;
  $("formTitle").textContent = "연수 정보 수정";
  $("fTitle").value = current.title || "";
  $("fDate").value = current.date || "";
  $("fTime").value = current.time || "";
  $("fPlace").value = current.place || "";
  $("fHost").value = current.host || "";
  $("fRoster").value = (current.roster || []).map((r) => `${r.school}, ${r.name}`).join("\n");
  updateRosterCount();
  view("formView");
};
$("cancelForm").onclick = () => (editingId ? view("detailView") : view("listView"));

function updateRosterCount() {
  const n = parseRoster($("fRoster").value).length;
  $("rosterCount").textContent = n ? `명단 ${n}명 인식됨 → 선생님들은 학교·이름을 목록에서 고릅니다.` : "명단 없음 → 선생님들이 학교·이름을 직접 입력합니다.";
}
$("fRoster").oninput = updateRosterCount;

$("saveForm").onclick = async () => {
  const data = {
    title: $("fTitle").value.trim(),
    date: $("fDate").value,
    time: $("fTime").value.trim(),
    place: $("fPlace").value.trim(),
    host: $("fHost").value.trim(),
    roster: parseRoster($("fRoster").value)
  };
  if (!data.title) return alert("연수명을 입력하세요.");
  $("saveForm").disabled = true;
  try {
    if (editingId) {
      await updateDoc(doc(db, "trainings", editingId), data);
      openDetail(editingId);
    } else {
      const ref = await addDoc(collection(db, "trainings"), { ...data, open: true, createdAt: serverTimestamp() });
      openDetail(ref.id);
    }
  } catch (e) {
    alert("저장 실패: " + e.message);
  } finally {
    $("saveForm").disabled = false;
  }
};

// ---------- 상세 ----------
const signUrl = (id) => new URL("sign.html?id=" + encodeURIComponent(id), location.href).href;

function makeQr(text) {
  const q = qrcode(0, "M");
  q.addData(text);
  q.make();
  return q;
}

function openDetail(id) {
  unsubDoc?.(); unsubAtt?.();
  history.replaceState(null, "", "#" + id);
  view("detailView");
  unsubDoc = onSnapshot(doc(db, "trainings", id), (snap) => {
    if (!snap.exists()) { alert("연수를 찾을 수 없습니다."); $("backList").onclick(); return; }
    current = { id, ...snap.data() };
    renderDetail();
    renderAttendees();
  });
  unsubAtt = onSnapshot(
    query(collection(db, "trainings", id, "attendees"), orderBy("signedAt", "asc")),
    (snap) => {
      attendees = snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) }));
      renderAttendees();
    },
    (err) => alert("참석자를 불러오지 못했습니다: " + err.message)
  );
}

function renderDetail() {
  const t = current;
  $("dTitle").textContent = t.title;
  $("dMeta").textContent = [fmtDate(t.date) + " " + (t.time || ""), t.place, t.host].filter((s) => s && s.trim()).join(" · ");
  $("dStatus").textContent = t.open ? "🟢 서명 받는 중" : "⚪ 서명 마감됨";
  $("toggleOpen").textContent = t.open ? "서명 마감하기" : "서명 다시 열기";
  $("qr").innerHTML = makeQr(signUrl(t.id)).createSvgTag({ cellSize: 6, margin: 2, scalable: true });
  $("ovTitle").textContent = t.title;
}

function renderAttendees() {
  if (!current) return;
  const roster = current.roster || [];
  $("dCount").textContent = roster.length ? `(${attendees.length} / ${roster.length}명)` : `(${attendees.length}명)`;
  $("ovCount").textContent = `현재 ${attendees.length}명 서명 완료`;
  $("aBody").innerHTML = attendees.length
    ? attendees.map((a, i) => `
      <tr>
        <td>${i + 1}</td><td>${esc(a.school)}</td><td>${esc(a.name)}</td>
        <td><img src="${a.signature}" alt="서명"></td>
        <td>${fmtTime(a.signedAt)}</td>
        <td><button class="small danger" data-del="${esc(a.id)}">삭제</button></td>
      </tr>`).join("")
    : `<tr><td colspan="6" class="meta">아직 서명한 사람이 없습니다.</td></tr>`;
  $("aBody").querySelectorAll("[data-del]").forEach((b) => (b.onclick = () => delAttendee(b.dataset.del)));

  const signed = new Set(attendees.map((a) => a.id));
  const unsigned = roster.filter((r) => !signed.has(makeKey(r.school, r.name)));
  show("unsignedBox", roster.length > 0);
  $("uCount").textContent = `(${unsigned.length}명)`;
  $("uList").textContent = unsigned.length ? unsigned.map((r) => `${r.school} ${r.name}`).join(", ") : "모두 서명했습니다 🎉";
}

async function delAttendee(aid) {
  const a = attendees.find((x) => x.id === aid);
  if (!confirm(`${a?.school} ${a?.name} 선생님의 서명을 삭제할까요?\n(삭제하면 다시 서명할 수 있습니다)`)) return;
  try { await deleteDoc(doc(db, "trainings", current.id, "attendees", aid)); }
  catch (e) { alert("삭제 실패: " + e.message); }
}

$("toggleOpen").onclick = async () => {
  try { await updateDoc(doc(db, "trainings", current.id), { open: !current.open }); }
  catch (e) { alert("변경 실패: " + e.message); }
};

$("bigQr").onclick = () => {
  $("ovQr").innerHTML = makeQr(signUrl(current.id)).createSvgTag({ cellSize: 10, margin: 2, scalable: true });
  show("qrOverlay");
  document.documentElement.requestFullscreen?.().catch(() => {});
};
$("qrOverlay").onclick = () => {
  show("qrOverlay", false);
  if (document.fullscreenElement) document.exitFullscreen();
};

$("saveQr").onclick = () => {
  const a = document.createElement("a");
  a.href = makeQr(signUrl(current.id)).createDataURL(12, 4);
  a.download = `QR_${current.title}.gif`;
  a.click();
};

$("copyLink").onclick = async () => {
  const url = signUrl(current.id);
  try { await navigator.clipboard.writeText(url); alert("링크를 복사했습니다.\n" + url); }
  catch { prompt("아래 링크를 복사하세요", url); }
};

$("printBtn").onclick = () => window.open("print.html?id=" + encodeURIComponent(current.id), "_blank");

$("csvBtn").onclick = () => {
  const q = (s) => `"${String(s ?? "").replace(/"/g, '""')}"`;
  const lines = [["번호", "학교", "이름", "서명시각"].map(q).join(",")];
  [...attendees].sort((a, b) => tsMillis(a.signedAt) - tsMillis(b.signedAt))
    .forEach((a, i) => lines.push([i + 1, a.school, a.name, fmtTime(a.signedAt)].map(q).join(",")));
  const blob = new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `출석명단_${current.title}.csv`;
  link.click();
};

$("delBtn").onclick = async () => {
  if (!confirm(`‘${current.title}’ 연수와 서명 ${attendees.length}건을 모두 삭제합니다.\nA4 출석부(PDF)를 먼저 저장하셨나요?`)) return;
  if (!confirm("정말 삭제할까요? 되돌릴 수 없습니다.")) return;
  try {
    const id = current.id;
    unsubDoc?.(); unsubAtt?.(); unsubDoc = unsubAtt = null;
    const snap = await getDocs(collection(db, "trainings", id, "attendees"));
    for (let i = 0; i < snap.docs.length; i += 400) {
      const batch = writeBatch(db);
      snap.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
    await deleteDoc(doc(db, "trainings", id));
    $("backList").onclick();
  } catch (e) {
    alert("삭제 실패: " + e.message);
  }
};
