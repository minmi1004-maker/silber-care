// 빈자리 정보 (입소 가능 여부·대기 현황) — supabase/13-vacancy.sql
// 시설 담당자·관리자가 입력하고, 상세 화면·검색 결과에 보여요.
// 확인한 지 14일이 넘으면 "확인한 지 오래됐어요", 30일이 넘으면 "정보 없음"으로 보여요.
window.Vacancy = (() => {
  const { esc } = SH;
  const OLD_DAYS = 14, EXPIRE_DAYS = 30;
  const PERIODS = { "1m": "1개월 이내", "1-3m": "1~3개월", "3-6m": "3~6개월", "6m+": "6개월 이상", unknown: "알 수 없음" };

  // 종류별 문구와 입력 칸
  const KIND = {
    nursing: { verb: "입소", unit: "명", status: { open: "지금 입소 가능", wait: "대기 후 입소", full: "입소 마감" },
      fields: [["female", "여자 어르신 빈자리", "자리"], ["male", "남자 어르신 빈자리", "자리"]], waitLabel: "대기 인원" },
    daycare: { verb: "이용", unit: "명", status: { open: "지금 이용 가능", wait: "대기 후 이용", full: "이용 마감" },
      fields: [["seats", "빈자리", "자리"]], waitLabel: "대기 인원" },
    homecare: { verb: "이용", unit: "명", status: { open: "새 이용자 받는 중", wait: "대기 후 이용", full: "새 이용자 마감" },
      fields: [], waitLabel: "대기 인원" },
    silver: { verb: "입주", unit: "세대", status: { open: "지금 입주 가능", wait: "대기 후 입주", full: "입주 마감" },
      fields: [["single_units", "1인 세대 입주 가능", "세대"], ["couple_units", "부부 세대 입주 가능", "세대"]], waitLabel: "대기 세대" },
  };
  const ALL_FIELDS = ["female", "male", "seats", "single_units", "couple_units"];
  const DOT = { open: "🟢", wait: "🟡", full: "🔴" };

  // ---------- 날짜 ----------
  const daysAgo = (v) => Math.max(0, Math.floor((Date.now() - new Date(v.checked_at).getTime()) / 864e5));
  function freshness(v) {
    if (!v) return "none";
    const d = daysAgo(v);
    return d > EXPIRE_DAYS ? "none" : d > OLD_DAYS ? "old" : "ok";
  }
  function when(v) {
    const t = new Date(v.checked_at), d = daysAgo(v);
    return `${t.getMonth() + 1}월 ${t.getDate()}일 (${d === 0 ? "오늘" : `${d}일 전`})`;
  }
  const openCount = (v) => ALL_FIELDS.reduce((n, k) => n + (Number.isInteger(v[k]) ? v[k] : 0), 0);
  const hasCount = (v) => ALL_FIELDS.some((k) => Number.isInteger(v[k]));
  // 검색 결과 "빈자리 있는 곳만": 확인한 지 14일 이내이고 입소 가능인 곳
  const isOpen = (v) => Boolean(v) && freshness(v) === "ok" && v.status === "open";

  // ---------- 불러오기 ----------
  const cache = new Map(); // 종류 → Promise<Map(시설번호 → 행)>
  async function fetchRows(query) {
    const cfg = window.SUPABASE_CONFIG || {};
    if (!cfg.url || !cfg.anonKey) return [];
    try {
      const res = await fetch(`${cfg.url}/rest/v1/facility_vacancy?select=*&${query}`,
        { headers: { apikey: cfg.anonKey }, signal: AbortSignal.timeout(8000) });
      return res.ok ? await res.json() : [];
    } catch { return []; }
  }
  function load(type) {
    if (!cache.has(type)) cache.set(type, fetchRows(`facility_type=eq.${type}`).then((rows) => new Map(rows.map((r) => [r.facility_id, r]))));
    return cache.get(type);
  }
  async function get(id) {
    const [row] = await fetchRows(`facility_id=eq.${encodeURIComponent(id)}`);
    return row || null;
  }

  // ---------- 검색 결과 카드에 붙는 표시 ----------
  function badge(v, type) {
    const K = KIND[type];
    const fr = freshness(v);
    if (fr === "none") return `<span class="vbadge vb-none">빈자리 정보 없음 · 문의 필요</span>`;
    if (fr === "old") return `<span class="vbadge vb-old">⚪ 빈자리: 확인한 지 오래됐어요 <small>· ${daysAgo(v)}일 전</small></span>`;
    const ago = `<small>· ${daysAgo(v) === 0 ? "오늘" : `${daysAgo(v)}일 전`} 확인</small>`;
    if (v.status === "open") {
      const n = openCount(v);
      return `<span class="vbadge vb-open">🟢 ${K.verb} 가능${hasCount(v) && n ? ` ${n}${K.fields[0]?.[2] || "자리"}` : ""} ${ago}</span>`;
    }
    if (v.status === "wait") {
      return `<span class="vbadge vb-wait">🟡 대기${Number.isInteger(v.waiting) ? ` ${v.waiting}${K.unit}` : ""}${v.wait_period && v.wait_period !== "unknown" ? ` · 약 ${PERIODS[v.wait_period]}` : ""} ${ago}</span>`;
    }
    return `<span class="vbadge vb-full">🔴 ${K.verb} 마감 ${ago}</span>`;
  }

  // ---------- 상세 화면 카드 ----------
  function card(v, f) {
    const K = KIND[f.type];
    const fr = freshness(v);
    const btn = `<button class="btn btn-primary btn-lg" type="button" data-vac-ask>💬 빈자리 문의하기</button>`;
    if (fr === "none") {
      return `<div class="vac-none-line">
        <span>빈자리 정보: <b>시설에 문의 필요</b> <span class="muted small">(시설이 아직 알려 주지 않았어요)</span></span>
        <span class="vac-none-btns"><button class="btn btn-outline btn-sm" type="button" data-vac-ask>빈자리 문의하기</button>
        <button class="btn btn-outline btn-sm" type="button" data-vac-alert>🔔 자리 나면 알림</button></span></div>`;
    }
    const cells = [];
    for (const [k, label, unit] of K.fields) {
      if (!Number.isInteger(v[k])) continue;
      cells.push(`<div class="vac-cell${v[k] ? "" : " zero"}"><span>${esc(label.replace(" 빈자리", "").replace(" 입주 가능", ""))}</span><b>${v[k] ? `${v[k]}${unit}` : "없음"}</b></div>`);
    }
    if (Number.isInteger(v.waiting)) cells.push(`<div class="vac-cell"><span>${K.waitLabel}</span><b>${v.waiting ? `${v.waiting}${K.unit}` : "없음"}</b></div>`);
    if (v.wait_period && v.wait_period !== "unknown" && v.status !== "open") cells.push(`<div class="vac-cell"><span>예상 대기</span><b>약 ${PERIODS[v.wait_period]}</b></div>`);
    return `<div class="vac vac-${fr === "old" ? "old" : v.status}">
      <div class="vac-top">
        <span class="vac-state"><i class="vac-dot"></i>${esc(K.status[v.status])}</span>
        <span class="vac-fresh">${fr === "old" ? "⚠ 확인한 지 오래됐어요" : "✔ 시설 확인"} · ${when(v)}</span>
      </div>
      ${cells.length ? `<div class="vac-grid">${cells.join("")}</div>` : ""}
      ${v.note ? `<p class="vac-msg">💬 ${esc(v.note)}</p>` : ""}
      ${fr === "old" ? `<p class="vac-msg small">지금은 달라졌을 수 있어요. 문의로 꼭 확인해 주세요.</p>` : ""}
      <div class="vac-btns">${btn}<button class="btn btn-outline btn-lg" type="button" data-vac-alert>🔔 자리 나면 알림 받기</button></div>
    </div>`;
  }

  // ---------- 입력 화면 (마이페이지 > 빈자리, 관리자 > 시설 정보) ----------
  // fac: { id, type, name, region }, c: Supabase 클라이언트
  async function editor(box, { c, fac, fail = (e, m) => m }) {
    const K = KIND[fac.type];
    if (!K) { box.innerHTML = ""; return; }
    box.innerHTML = `<p class="muted">불러오는 중…</p>`;
    const { data, error } = await c.from("facility_vacancy").select("*").eq("facility_id", fac.id).maybeSingle();
    if (error) { box.innerHTML = `<p class="form-error">${esc(fail(error, "빈자리 정보를 불러오지 못했어요. (13 SQL을 실행했는지 확인해 주세요)"))}</p>`; return; }
    let row = data;
    // 이 시설 자리를 기다리는 알림 수 (14 SQL). 누가 신청했는지는 보이지 않아요
    let waitLine = "";
    try {
      const { data: cnt } = await c.rpc("vacancy_alert_counts", { p_facility_id: fac.id });
      const x = cnt?.[0];
      if (x) waitLine = `🔔 자리 나면 알림을 기다리는 가족: <b>이 시설 ${x.facility_count}명</b> · ${esc(fac.region || "")} ${esc(SH.TYPES[fac.type]?.label || "")} 전체 ${x.area_count}명
        <br><span class="muted small">"${K.verb} 가능"으로 저장하면 이분들께 바로 메일이 가요.</span>`;
    } catch { /* 14 SQL 전 */ }
    const draw = (msg = "") => {
      const v = row || { status: "", waiting: null, wait_period: null, note: "" };
      const step = (k, label) => `
        <div class="vac-step"><span>${esc(label)}</span>
          <span class="vac-ctl"><button type="button" data-dec="${k}" aria-label="${esc(label)} 하나 줄이기">−</button>
          <input name="${k}" inputmode="numeric" pattern="[0-9]*" maxlength="4" value="${Number.isInteger(v[k]) ? v[k] : ""}" placeholder="-" aria-label="${esc(label)}" />
          <button type="button" data-inc="${k}" aria-label="${esc(label)} 하나 늘리기">+</button></span></div>`;
      box.innerHTML = `
        <form class="vac-edit" onsubmit="return false">
          ${waitLine ? `<p class="vac-waiters">${waitLine}</p>` : ""}
          <p class="vac-last">${row ? `마지막 확인: <b>${when(row)}</b>${freshness(row) !== "ok" ? ` <span class="vac-warn">· 확인한 지 오래돼서 사이트에 ${freshness(row) === "old" ? "회색으로" : "\"정보 없음\"으로"} 보여요</span>` : ""}` : "아직 빈자리 정보를 입력하지 않았어요."}</p>
          ${row ? `<button class="vac-same" type="button" data-same>✔ 변동 없음 — 오늘 날짜로 확인</button>
          <p class="muted small vac-or">바뀐 게 있으면 아래를 고치고 [저장]을 눌러 주세요</p>` : ""}
          <div class="vac-seg" role="radiogroup" aria-label="상태">
            ${["open", "wait", "full"].map((s) => `<label class="vac-seg-${s}"><input type="radio" name="status" value="${s}" ${v.status === s ? "checked" : ""} /><span>${DOT[s]} ${s === "open" ? `${K.verb} 가능` : s === "wait" ? "대기" : "마감"}</span></label>`).join("")}
          </div>
          <p class="muted small vac-auto">숫자를 바꾸면 상태가 자동으로 바뀌어요 (직접 고를 수도 있어요)</p>
          ${K.fields.map(([k, label]) => step(k, label)).join("")}
          ${step("waiting", K.waitLabel)}
          <label class="vac-field"><span>예상 대기 기간</span>
            <select name="wait_period"><option value="">선택 안 함</option>${Object.entries(PERIODS).map(([k, t]) => `<option value="${k}" ${v.wait_period === k ? "selected" : ""}>${t}</option>`).join("")}</select></label>
          <label class="vac-field"><span>한 줄 안내 <span class="muted small">(선택, 80자까지)</span></span>
            <input name="note" maxlength="80" value="${esc(v.note || "")}" placeholder="예: 치매 어르신 입소 가능, 남자 어르신은 대기" /></label>
          <p class="form-error" data-err hidden></p>
          ${msg ? `<p class="save-ok">${msg}</p>` : ""}
          <button class="btn btn-primary btn-lg vac-save" type="button" data-save>저장</button>
          <p class="muted small">빈 칸("-")은 사이트에 보이지 않아요. 14일 넘게 확인하지 않으면 사이트에 "확인한 지 오래됐어요"로, 30일이 넘으면 "정보 없음"으로 보여요.</p>
          ${row ? `<button class="btn-link vac-del" type="button" data-del>빈자리 정보 지우기</button>` : ""}
        </form>`;
    };
    draw();

    const showErr = (m) => { const el = box.querySelector("[data-err]"); el.textContent = m; el.hidden = !m; };
    const busy = (btn, on, text) => { btn.disabled = on; if (text) btn.textContent = text; };
    box.onclick = async (e) => {
      const t = e.target;
      const form = box.querySelector("form");
      if (t.dataset.inc || t.dataset.dec) {
        const input = form.elements[t.dataset.inc || t.dataset.dec];
        const n = parseInt(input.value, 10);
        input.value = Math.max(0, Math.min(999, (Number.isNaN(n) ? 0 : n) + (t.dataset.inc ? 1 : -1)));
        autoStatus(form);
        return;
      }
      if (t.dataset.same != null) {
        busy(t, true, "확인 중…");
        const { data: d, error: er } = await c.from("facility_vacancy").update({ status: row.status }).eq("facility_id", fac.id).select().maybeSingle();
        if (er || !d) { busy(t, false, "✔ 변동 없음 — 오늘 날짜로 확인"); return showErr(fail(er || {}, "확인하지 못했어요. 잠시 후 다시 시도해 주세요.")); }
        row = d; draw("✅ 오늘 날짜로 확인했어요. 사이트에 바로 보여요.");
        return;
      }
      if (t.dataset.save != null) {
        const fd = new FormData(form);
        const status = fd.get("status");
        if (!status) return showErr("상태(가능·대기·마감)를 골라 주세요.");
        const num = (k) => {
          const s = String(fd.get(k) ?? "").trim();
          if (!s) return null;
          const n = Number(s);
          return Number.isInteger(n) && n >= 0 && n <= 999 ? n : NaN;
        };
        const rec = { facility_id: fac.id, facility_type: fac.type, facility_name: fac.name || null, region: fac.region || null, status };
        for (const k of ALL_FIELDS) rec[k] = K.fields.some(([x]) => x === k) ? num(k) : null;
        rec.waiting = num("waiting");
        if (Object.values(rec).some((x) => Number.isNaN(x))) return showErr("숫자 칸에는 0~999 사이 숫자만 넣어 주세요.");
        rec.wait_period = fd.get("wait_period") || null;
        rec.note = String(fd.get("note") || "").trim() || null;
        busy(t, true, "저장 중…"); showErr("");
        const { data: d, error: er } = await c.from("facility_vacancy").upsert(rec).select().single();
        if (er) { busy(t, false, "저장"); return showErr(fail(er, "저장하지 못했어요. 잠시 후 다시 시도해 주세요.")); }
        row = d; draw("✅ 저장했어요. 사이트에 바로 보여요.");
        return;
      }
      if (t.dataset.del != null) {
        if (!confirm("빈자리 정보를 지울까요? 사이트에는 \"정보 없음\"으로 보여요.")) return;
        const { error: er } = await c.from("facility_vacancy").delete().eq("facility_id", fac.id);
        if (er) return showErr(fail(er, "지우지 못했어요."));
        row = null; draw("빈자리 정보를 지웠어요.");
      }
    };
    box.oninput = (e) => {
      if (e.target.matches(".vac-ctl input")) { e.target.value = e.target.value.replace(/[^0-9]/g, ""); autoStatus(e.target.form); }
    };
    // 숫자에 맞춰 상태를 골라 줘요: 빈자리 1 이상 → 가능 / 빈자리 0 + 대기 1 이상 → 대기 / 빈자리 0 + 대기 0 → 마감
    function autoStatus(form) {
      const n = (k) => { const v = String(form.elements[k]?.value ?? "").trim(); return v === "" ? null : Number(v); };
      const seats = K.fields.map(([k]) => n(k)).filter((x) => x != null);
      const waiting = n("waiting");
      let st = null;
      if (seats.some((x) => x > 0)) st = "open";
      else if (waiting > 0) st = "wait";
      else if (seats.length && waiting === 0) st = "full";
      if (!st) return;
      const r = form.querySelector(`input[name=status][value=${st}]`);
      if (r && !r.checked) r.checked = true;
    }
  }

  // ---------- 보호자 "자리 나면 알림 받기" (14 SQL) ----------
  const ALERT_AFTER_LOGIN = "sh-open-alert";
  const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
  const typeLabel = (t) => SH.TYPES[t]?.label || "시설";
  // box: 상세 화면 빈자리 카드 아래 칸, f: 시설, me: 로그인 사용자(없으면 null)
  async function alertPanel(box, f, me) {
    box.hidden = false;
    if (!me) {
      Inquiry.loginBox(box, `<b>로그인하면 이 시설에 자리가 날 때 메일로 알려 드려요.</b>`);
      box.querySelectorAll("[data-oauth]").forEach((b) => b.addEventListener("click", () => sessionStorage.setItem(ALERT_AFTER_LOGIN, f.id), { capture: true }));
      return;
    }
    const c = SH.sb();
    box.innerHTML = `<p class="muted">불러오는 중…</p>`;
    const { data: mine, error } = await c.from("vacancy_alerts").select("*");
    if (error) { box.innerHTML = `<p class="form-error">알림 기능을 준비하고 있어요. 잠시 후 다시 시도해 주세요.</p>`; return; }
    const facA = mine.find((a) => a.facility_id === f.id);
    const areaA = mine.find((a) => !a.facility_id && a.facility_type === f.type && a.region === f.region);
    const area = `${f.region} ${typeLabel(f.type)}`;
    const email = (facA || areaA)?.email || me.email || "";
    box.innerHTML = `
      <form class="vac-alert-form">
        <h3>🔔 자리 나면 알림 받기</h3>
        <p class="muted small">시설이 "${KIND[f.type].verb} 가능"으로 알려 오면 바로 메일을 보내 드려요.</p>
        ${facA || areaA ? `<ul class="vac-alert-on">
          ${facA ? `<li>✅ 「${esc(f.name)}」 알림 신청됨 <button class="btn-link" type="button" data-alert-del="${facA.id}">취소</button></li>` : ""}
          ${areaA ? `<li>✅ ${esc(area)} 전체 알림 신청됨 <button class="btn-link" type="button" data-alert-del="${areaA.id}">취소</button></li>` : ""}
        </ul>` : ""}
        ${facA && areaA ? "" : `
        ${facA ? "" : `<label class="check"><input type="checkbox" name="fac" checked /> <span>「${esc(f.name)}」에 자리가 나면 알려 주세요</span></label>`}
        ${areaA ? "" : `<label class="check"><input type="checkbox" name="area" /> <span>${esc(area)} 다른 곳에 자리가 나도 알려 주세요 <span class="muted small">(하루 1번까지)</span></span></label>`}
        <label class="vac-field">알림 받을 이메일<input name="email" type="email" maxlength="200" required value="${esc(email)}" placeholder="example@email.com" autocomplete="email" /></label>
        <label class="check small"><input type="checkbox" name="agree" required /> <span>이메일 주소를 빈자리 알림을 보내는 데에만 쓰고, 알림을 취소하거나 6개월이 지나면 지우는 것에 동의해요. (<a href="privacy.html" target="_blank">개인정보처리방침</a>)</span></label>
        <p class="form-error" data-err hidden></p>
        <button class="btn btn-primary btn-lg" type="submit">알림 신청</button>`}
        <p class="muted small">신청한 알림은 <a href="mypage.html#alerts">마이페이지 › 빈자리 알림</a>에서 보고 지울 수 있어요.</p>
      </form>`;
    const form = box.querySelector("form");
    const err = (m) => { const el = box.querySelector("[data-err]"); if (el) { el.textContent = m; el.hidden = !m; } };
    form.onclick = async (e) => {
      const id = e.target.dataset.alertDel;
      if (!id) return;
      e.target.disabled = true;
      await c.from("vacancy_alerts").delete().eq("id", Number(id));
      alertPanel(box, f, me);
    };
    form.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const mail = String(fd.get("email") || "").trim();
      if (!EMAIL.test(mail)) return err("이메일 주소를 확인해 주세요.");
      const rows = [];
      if (fd.get("fac")) rows.push({ facility_id: f.id, facility_type: f.type, facility_name: f.name, region: f.region, email: mail });
      if (fd.get("area")) rows.push({ facility_id: null, facility_type: f.type, facility_name: null, region: f.region, email: mail });
      if (!rows.length) return err("알림 받을 곳을 하나 이상 골라 주세요.");
      const btn = form.querySelector("button[type=submit]");
      btn.disabled = true; btn.textContent = "신청 중…"; err("");
      for (const r of rows) {
        const { error: er } = await c.from("vacancy_alerts").insert(r);
        if (er && er.code !== "23505") { btn.disabled = false; btn.textContent = "알림 신청"; return err(er.message?.includes("30개") ? er.message : "신청하지 못했어요. 잠시 후 다시 시도해 주세요."); }
      }
      await alertPanel(box, f, me);
      box.querySelector("h3").insertAdjacentHTML("afterend", `<p class="save-ok">✅ 알림을 신청했어요. 자리가 나면 ${esc(mail)}(으)로 알려 드려요.</p>`);
    };
  }
  // 로그인하고 돌아왔을 때 알림 칸을 다시 열지
  const reopenAlert = (id) => {
    if (sessionStorage.getItem(ALERT_AFTER_LOGIN) !== id) return false;
    sessionStorage.removeItem(ALERT_AFTER_LOGIN);
    return true;
  };

  // 마이페이지 › 빈자리 알림
  async function myAlerts(el) {
    const c = SH.sb();
    const { data, error } = await c.from("vacancy_alerts").select("*").order("created_at", { ascending: false });
    if (error) { el.innerHTML = `<p class="form-error">알림 기능을 준비하고 있어요.</p>`; return; }
    el.innerHTML = data.length ? `
      <p class="muted small">시설이 "가능"으로 알려 오면 메일을 보내 드려요. 신청한 지 6개월이 지나면 자동으로 지워져요.</p>
      <ul class="vac-alert-list">${data.map((a) => `
        <li><span>${a.facility_id ? `<a href="facility.html?id=${encodeURIComponent(a.facility_id)}&r=${encodeURIComponent(a.region)}">${esc(a.facility_name || a.facility_id)}</a>`
          : `<b>${esc(a.region)} ${esc(typeLabel(a.facility_type))} 전체</b>`}
          <span class="muted small">· ${esc(typeLabel(a.facility_type))} · ${esc(a.email || "로그인 이메일")} · ${new Date(a.created_at).toLocaleDateString("ko-KR")} 신청${a.last_sent_at ? ` · 마지막 알림 ${new Date(a.last_sent_at).toLocaleDateString("ko-KR")}` : ""}</span></span>
          <button class="btn btn-outline btn-sm" type="button" data-alert-del="${a.id}">취소</button></li>`).join("")}</ul>`
      : `<div class="empty-box"><p>신청한 빈자리 알림이 없어요.</p><p class="muted small">시설 상세 화면의 "🔔 자리 나면 알림 받기"로 신청할 수 있어요.</p>
        <a class="btn btn-outline" href="nursinghome.html">요양원 찾기</a></div>`;
    el.onclick = async (e) => {
      const id = e.target.dataset.alertDel;
      if (!id || !confirm("이 알림을 취소할까요?")) return;
      e.target.disabled = true;
      await c.from("vacancy_alerts").delete().eq("id", Number(id));
      myAlerts(el);
    };
  }

  return { load, get, badge, card, editor, isOpen, freshness, alertPanel, reopenAlert, myAlerts, KIND, PERIODS };
})();
