// 관리자 > 시설 모으기: 시설 연락처(관리자만 보는 표) + 담당자 가입 초대 메일
// 데이터베이스: supabase/15-facility-contacts.sql
window.AdminContacts = (() => {
  const { $, esc, TYPES } = SH;
  const SOURCES = { phone: "전화로 확인", website: "홈페이지 공개", visit: "방문·명함", other: "기타" };
  const FILTERS = [
    ["all", "전체"], ["ready", "보낼 수 있음"], ["consent", "동의 필요"], ["sent", "보냄"], ["joined", "담당자 있음"], ["out", "수신 거부"],
  ];
  const DAY = 864e5;
  const day = (s) => (s ? new Date(s).toLocaleDateString("ko-KR", { month: "numeric", day: "numeric" }) : "");
  let ctx = null, box = null, rows = [], filter = "all", query = "", picked = null, editing = null;
  const sel = new Set();

  const recentlySent = (r) => r.invited_at && Date.now() - new Date(r.invited_at) < 30 * DAY;
  const sendable = (r) => r.consent && r.email && !r.opted_out_at && !r.has_manager && !recentlySent(r);
  function status(r) {
    if (r.opted_out_at) return ["out", "수신 거부", "vb-full"];
    if (r.has_manager) return ["joined", "담당자 있음", "vb-open"];
    if (r.applied) return ["applied", "담당자 신청 심사 중", "vb-wait"];
    if (!r.email) return ["noemail", "이메일 없음", "vb-none"];
    if (!r.consent) return ["consent", "수신 동의 필요", "vb-none"];
    if (recentlySent(r)) return ["sent", `초대 보냄 ${day(r.invited_at)}`, "vb-wait"];
    return ["ready", r.invited_at ? `다시 보낼 수 있음 (${r.invite_count}번 보냄)` : "보낼 수 있음", "vb-old"];
  }
  const match = (r, f) => f === "all" || (f === "ready" ? sendable(r)
    : f === "consent" ? !r.consent && r.email && !r.opted_out_at && !r.has_manager
    : f === "sent" ? Boolean(r.invited_at)
    : f === "joined" ? r.has_manager
    : f === "out" ? Boolean(r.opted_out_at) : true);

  async function open(panel, context) {
    ctx = context; box = panel;
    box.innerHTML = `
      <p class="muted small">시설 이메일·전화는 <b>관리자만</b> 볼 수 있어요(사이트에는 보이지 않아요).
        초대 메일은 광고성 메일이라 <b>미리 받겠다고 동의한 연락처에만</b> 보내져요(정보통신망법 제50조).
        전화로 시니어 케어를 소개하고 "안내 메일 보내 드려도 될까요?" 동의를 받은 뒤 [수신 동의 받음]을 체크해 주세요.
        메일에는 제목 (광고) 표시와 수신 거부 링크가 자동으로 들어가요.</p>
      <div class="stat-row" id="ctStats"></div>
      <details class="ct-box" id="ctAddBox">
        <summary>연락처 한 곳 추가</summary>
        <div class="admin-search">
          <select id="ctType">${Object.entries(TYPES).map(([k, t]) => `<option value="${k}">${t.label}</option>`).join("")}</select>
          <select id="ctRegion"></select>
        </div>
        <form class="admin-search" id="ctFind">
          <input name="q" placeholder="시설 이름으로 찾기" />
          <button class="btn btn-outline" type="submit">찾기</button>
        </form>
        <div id="ctFound"></div>
        <form id="ctForm" class="ct-form" hidden>
          <p class="ct-picked" id="ctPicked"></p>
          <label>이메일 <input name="email" type="email" maxlength="200" placeholder="예) office@example.com" /></label>
          <label>전화 <input name="phone" maxlength="30" placeholder="예) 02-123-4567" /></label>
          <label>담당자 이름 <input name="contact_name" maxlength="30" placeholder="예) 김원장" /></label>
          <label>어디서 알았나요 <select name="source">${Object.entries(SOURCES).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></label>
          <label class="full">메모 <input name="note" maxlength="200" placeholder="예) 12/5 통화, 원장님 메일로 안내 요청" /></label>
          <label class="check full"><input type="checkbox" name="consent" /> 이 연락처에서 안내(광고) 메일 수신 동의를 받았어요</label>
          <div class="full ct-form-btns">
            <button class="btn btn-primary" type="submit" id="ctSave">추가</button>
            <button class="btn btn-outline" type="button" id="ctCancel">취소</button>
          </div>
          <p class="form-error full" id="ctErr" hidden></p>
        </form>
      </details>
      <details class="ct-box">
        <summary>여러 곳 한꺼번에 붙여넣기</summary>
        <p class="muted small">위 "연락처 한 곳 추가"에서 고른 <b>종류·시·도</b> 안에서 시설 이름으로 찾아요. 엑셀에서 복사해 붙여넣어도 돼요.<br>
          한 줄에 한 곳: <code>시설 이름, 이메일, 전화, 담당자 이름</code> (쉼표 또는 탭으로 구분, 이메일 뒤는 비워도 돼요)</p>
        <textarea id="ctPaste" rows="5" placeholder="행복요양원, happy@example.com, 02-123-4567, 김원장"></textarea>
        <label class="check"><input type="checkbox" id="ctPasteConsent" /> 이 목록은 모두 안내 메일 수신 동의를 받았어요</label>
        <button class="btn btn-primary" type="button" id="ctImport">불러오기</button>
        <div id="ctImportOut"></div>
      </details>
      <div class="ct-filter" id="ctFilter"></div>
      <form class="admin-search" id="ctSearch"><input name="q" placeholder="시설 이름·이메일·메모로 찾기" /><button class="btn btn-outline" type="submit">찾기</button></form>
      <div id="ctList"><p class="muted">불러오는 중…</p></div>
      <div class="ct-send" id="ctSend" hidden>
        <span id="ctSelN"></span>
        <button class="btn btn-primary" type="button" id="ctSendBtn">초대 메일 보내기</button>
      </div>`;
    $("#ctType").onchange = fillRegions;
    $("#ctRegion").onchange = () => { $("#ctFound").innerHTML = ""; };
    $("#ctFind").onsubmit = (e) => { e.preventDefault(); find(e.target.q.value.trim()); };
    $("#ctForm").onsubmit = (e) => { e.preventDefault(); saveOne(e.target); };
    $("#ctCancel").onclick = resetForm;
    $("#ctImport").onclick = importPaste;
    $("#ctSearch").onsubmit = (e) => { e.preventDefault(); query = e.target.q.value.trim(); paint(); };
    $("#ctSendBtn").onclick = send;
    box.addEventListener("click", onClick);
    box.addEventListener("change", (e) => {
      const cb = e.target.closest("[data-ct-sel]");
      if (cb) { cb.checked ? sel.add(Number(cb.dataset.ctSel)) : sel.delete(Number(cb.dataset.ctSel)); paintSend(); }
      if (e.target.id === "ctAll") {
        visible().filter(sendable).slice(0, 50).forEach((r) => (e.target.checked ? sel.add(r.id) : sel.delete(r.id)));
        paint();
      }
    });
    await fillRegions();
    load();
  }

  async function fillRegions() {
    const type = $("#ctType").value;
    const regions = await SH.regionsFor(type);
    $("#ctRegion").innerHTML = (type === "silver" ? `<option value="">전국</option>` : `<option value="">시·도 선택</option>`) +
      regions.map((r) => `<option>${esc(r)}</option>`).join("");
    $("#ctFound").innerHTML = "";
  }

  async function find(q) {
    const type = $("#ctType").value, region = $("#ctRegion").value, out = $("#ctFound");
    if (type !== "silver" && !region) { out.innerHTML = `<p class="muted small">시·도를 먼저 골라 주세요.</p>`; return; }
    if (!q && type !== "silver") { out.innerHTML = `<p class="muted small">시설 이름을 입력해 주세요.</p>`; return; }
    out.innerHTML = `<p class="muted">찾는 중…</p>`;
    const n = norm(q);
    const list = (await SH.facilitiesFor(type, region)).filter((f) => !n || norm(f.name).includes(n) || norm(f.address).includes(n));
    out.innerHTML = list.length
      ? `<div class="fac-list">${list.slice(0, 30).map((f) => `
          <button class="fac-item" type="button" data-ct-pick="${esc(f.id)}">
            <b>${esc(f.name)}</b> <span class="muted small">${esc(f.region || "")} ${esc(f.district || "")}</span>
            ${rows.some((r) => r.facility_id === f.id) ? `<span class="badge-mine">연락처 있음</span>` : ""}
          </button>`).join("")}</div>${list.length > 30 ? `<p class="muted small">${list.length}곳 중 30곳만 보여요.</p>` : ""}`
      : `<p class="muted">찾는 시설이 없어요.</p>`;
    out._list = list;
  }
  const norm = (s) => String(s || "").replace(/\s+/g, "").toLowerCase();

  function pick(f) {
    picked = { facility_id: f.id, facility_type: f.type, facility_name: f.name, region: f.region || null };
    const form = $("#ctForm");
    form.hidden = false;
    $("#ctPicked").innerHTML = `<b>${esc(f.name)}</b> <span class="muted small">${esc(TYPES[f.type]?.label || "")} · ${esc(f.region || "")}</span>`;
    form.email.focus();
  }

  function resetForm() {
    const form = $("#ctForm");
    form.reset(); form.hidden = true; picked = null; editing = null;
    $("#ctSave").textContent = "추가"; $("#ctErr").hidden = true;
  }

  const clean = (v) => { const t = String(v ?? "").trim(); return t || null; };

  async function saveOne(form) {
    const err = $("#ctErr"); err.hidden = true;
    const row = {
      email: clean(form.email.value), phone: clean(form.phone.value), contact_name: clean(form.contact_name.value),
      source: form.source.value, note: clean(form.note.value), consent: form.consent.checked,
    };
    if (!row.email && !row.phone) { err.textContent = "이메일이나 전화 중 하나는 적어 주세요."; err.hidden = false; return; }
    if (row.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(row.email)) { err.textContent = "이메일 주소를 다시 확인해 주세요."; err.hidden = false; return; }
    $("#ctSave").disabled = true;
    const { error } = editing
      ? await ctx.c.from("facility_contacts").update(row).eq("id", editing)
      : await ctx.c.from("facility_contacts").insert({ ...picked, ...row });
    $("#ctSave").disabled = false;
    if (error) {
      err.textContent = error.code === "23505" ? "이 시설에 같은 이메일이 이미 있어요." : ctx.fail(error, "저장하지 못했어요");
      err.hidden = false; return;
    }
    resetForm(); load();
  }

  function edit(r) {
    editing = r.id;
    picked = { facility_id: r.facility_id };
    $("#ctAddBox").open = true;
    const form = $("#ctForm");
    form.hidden = false;
    $("#ctPicked").innerHTML = `<b>${esc(r.facility_name || r.facility_id)}</b> <span class="muted small">고치는 중</span>`;
    for (const k of ["email", "phone", "contact_name", "note"]) form[k].value = r[k] || "";
    form.source.value = r.source; form.consent.checked = r.consent;
    $("#ctSave").textContent = "저장";
    form.scrollIntoView({ block: "center" });
  }

  // 붙여넣기: "시설 이름, 이메일, 전화, 담당자"
  async function importPaste() {
    const out = $("#ctImportOut");
    const type = $("#ctType").value, region = $("#ctRegion").value;
    if (type !== "silver" && !region) { out.innerHTML = `<p class="form-error">위 "연락처 한 곳 추가"에서 종류와 시·도를 먼저 골라 주세요.</p>`; $("#ctAddBox").open = true; return; }
    const lines = $("#ctPaste").value.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (!lines.length) { out.innerHTML = `<p class="form-error">붙여넣은 내용이 없어요.</p>`; return; }
    if (lines.length > 200) { out.innerHTML = `<p class="form-error">한 번에 200줄까지 불러올 수 있어요.</p>`; return; }
    const list = await SH.facilitiesFor(type, region);
    const consent = $("#ctPasteConsent").checked;
    const ok = [], miss = [];
    for (const line of lines) {
      const [name, email, phone, who] = line.split(/\t|,/).map((x) => x.trim());
      const n = norm(name);
      let hit = list.filter((f) => norm(f.name) === n);
      if (!hit.length) hit = list.filter((f) => norm(f.name).includes(n));
      const em = email && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? email : null;
      if (!n || hit.length !== 1) { miss.push(`${line} — ${hit.length > 1 ? `비슷한 이름 ${hit.length}곳` : "시설을 못 찾음"}`); continue; }
      if (!em && !phone) { miss.push(`${line} — 이메일·전화 없음`); continue; }
      const f = hit[0];
      ok.push({ facility_id: f.id, facility_type: f.type, facility_name: f.name, region: f.region || null,
        email: em, phone: phone ? phone.slice(0, 30) : null, contact_name: who ? who.slice(0, 30) : null, source: "other", consent });
    }
    let saved = 0, dup = 0;
    for (const r of ok) {
      const { error } = await ctx.c.from("facility_contacts").insert(r);
      if (!error) saved++;
      else if (error.code === "23505") dup++;
      else miss.push(`${r.facility_name} — ${ctx.fail(error, "저장 실패")}`);
    }
    out.innerHTML = `<p class="save-ok">${saved}곳 추가${dup ? `, 이미 있는 ${dup}곳은 건너뜀` : ""}</p>` +
      (miss.length ? `<p class="muted small">못 불러온 줄 (고쳐서 다시 붙여넣어 주세요)</p><ul class="ct-miss">${miss.map((m) => `<li>${esc(m)}</li>`).join("")}</ul>` : "");
    if (saved) { $("#ctPaste").value = ""; load(); }
  }

  async function load() {
    const { data, error } = await ctx.c.rpc("admin_facility_contacts");
    if (error) {
      $("#ctList").innerHTML = `<p class="form-error">${esc(ctx.fail(error, "불러오지 못했어요"))} — Supabase에서 <code>supabase/15-facility-contacts.sql</code>을 먼저 실행해 주세요.</p>`;
      return;
    }
    rows = data || [];
    for (const id of [...sel]) if (!rows.some((r) => r.id === id && sendable(r))) sel.delete(id);
    paint();
  }

  const visible = () => {
    const q = norm(query);
    return rows.filter((r) => match(r, filter) && (!q || norm(`${r.facility_name} ${r.email} ${r.note} ${r.contact_name} ${r.region}`).includes(q)));
  };

  function paint() {
    const n = (f) => rows.filter((r) => match(r, f)).length;
    const tile = (label, v, sub = "") => `<div class="stat"><span>${label}</span><b>${v.toLocaleString("ko-KR")}</b>${sub ? `<small>${sub}</small>` : ""}</div>`;
    $("#ctStats").innerHTML = tile("모은 연락처", rows.length, `수신 동의 ${rows.filter((r) => r.consent).length}곳`) +
      tile("초대 보냄", n("sent")) + tile("담당자 가입", n("joined"), `심사 중 ${rows.filter((r) => r.applied).length}곳`);
    $("#ctFilter").innerHTML = FILTERS.map(([k, label]) =>
      `<button type="button" class="ct-chip${filter === k ? " active" : ""}" data-ct-filter="${k}">${label} <small>${n(k)}</small></button>`).join("");
    const list = visible();
    const canSend = list.filter(sendable);
    $("#ctList").innerHTML = list.length ? `
      ${canSend.length ? `<label class="check ct-all"><input type="checkbox" id="ctAll" ${canSend.slice(0, 50).every((r) => sel.has(r.id)) ? "checked" : ""} /> 보낼 수 있는 곳 모두 고르기 (최대 50곳)</label>` : ""}
      <div class="ct-list">${list.map(card).join("")}</div>`
      : `<p class="muted">${rows.length ? "조건에 맞는 연락처가 없어요." : "아직 모은 연락처가 없어요. 위에서 추가해 주세요."}</p>`;
    paintSend();
  }

  function card(r) {
    const [, label, cls] = status(r);
    const url = `facility.html?id=${encodeURIComponent(r.facility_id)}${r.region ? `&r=${encodeURIComponent(r.region)}` : ""}`;
    return `
      <div class="ct-item">
        ${sendable(r) ? `<input type="checkbox" data-ct-sel="${r.id}" ${sel.has(r.id) ? "checked" : ""} aria-label="고르기" />` : `<span class="ct-nosel"></span>`}
        <div class="ct-body">
          <div><a href="${url}" target="_blank" rel="noopener"><b>${esc(r.facility_name || r.facility_id)}</b></a>
            <span class="muted small">${esc(TYPES[r.facility_type]?.label || "")} · ${esc(r.region || "")}</span>
            <span class="vbadge ${cls}">${esc(label)}</span></div>
          <div class="small">${[r.email && `✉ ${esc(r.email)}`, r.phone && `☎ ${esc(r.phone)}`, r.contact_name && esc(r.contact_name)].filter(Boolean).join(" · ")}</div>
          <div class="muted small">${esc(SOURCES[r.source] || "")}${r.consent ? ` · 수신 동의 ${day(r.consent_at)}` : ""}${r.note ? ` · ${esc(r.note)}` : ""}</div>
        </div>
        <div class="ct-btns">
          ${!r.opted_out_at && !r.consent && r.email ? `<button class="btn btn-outline btn-sm" type="button" data-ct-consent="${r.id}">수신 동의 받음</button>` : ""}
          <button class="btn btn-outline btn-sm" type="button" data-ct-edit="${r.id}">고치기</button>
          <button class="btn btn-danger btn-sm" type="button" data-ct-del="${r.id}">삭제</button>
        </div>
      </div>`;
  }

  function paintSend() {
    $("#ctSend").hidden = sel.size === 0;
    $("#ctSelN").textContent = `${sel.size}곳 고름`;
  }

  async function onClick(e) {
    const t = e.target;
    const p = t.closest("[data-ct-pick]");
    if (p) { const f = ($("#ctFound")._list || []).find((x) => x.id === p.dataset.ctPick); if (f) pick(f); return; }
    const fb = t.closest("[data-ct-filter]");
    if (fb) { filter = fb.dataset.ctFilter; paint(); return; }
    const row = (attr) => rows.find((r) => r.id === Number(t.closest(`[${attr}]`)?.getAttribute(attr)));
    if (t.closest("[data-ct-edit]")) return edit(row("data-ct-edit"));
    if (t.closest("[data-ct-consent]")) {
      const r = row("data-ct-consent");
      if (!confirm(`${r.facility_name}에서 안내(광고) 메일을 받겠다고 동의했나요?\n동의를 받지 않고 보내면 법 위반(과태료)이 될 수 있어요.`)) return;
      const { error } = await ctx.c.from("facility_contacts").update({ consent: true }).eq("id", r.id);
      if (error) alert(ctx.fail(error, "저장하지 못했어요")); else load();
      return;
    }
    if (t.closest("[data-ct-del]")) {
      const r = row("data-ct-del");
      if (!confirm(`${r.facility_name} 연락처를 삭제할까요?`)) return;
      const { error } = await ctx.c.from("facility_contacts").delete().eq("id", r.id);
      if (error) alert(ctx.fail(error, "삭제하지 못했어요")); else { sel.delete(r.id); load(); }
    }
  }

  async function send() {
    const ids = [...sel];
    if (!ids.length) return;
    if (ids.length > 50) { alert("한 번에 50곳까지 보낼 수 있어요."); return; }
    if (!confirm(`${ids.length}곳에 시설 등록 초대 메일을 보낼까요?\n(수신 동의한 곳에만, 같은 곳은 30일에 한 번, 하루 200통까지 보내져요)`)) return;
    const b = $("#ctSendBtn"); b.disabled = true;
    const { data, error } = await ctx.c.rpc("admin_send_invites", { p_ids: ids });
    b.disabled = false;
    if (error) { alert(ctx.fail(error, "보내지 못했어요")); return; }
    const r = Array.isArray(data) ? data[0] : data;
    alert(`${r.sent}곳에 보냈어요.${r.skipped ? ` ${r.skipped}곳은 조건이 안 맞거나 하루 한도라 건너뛰었어요.` : ""}`);
    sel.clear(); load();
  }

  return { open };
})();
