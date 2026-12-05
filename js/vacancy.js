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
        <button class="btn btn-outline btn-sm" type="button" data-vac-ask>빈자리 문의하기</button></div>`;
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
      <div class="vac-btns">${btn}</div>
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
    const draw = (msg = "") => {
      const v = row || { status: "", waiting: null, wait_period: null, note: "" };
      const step = (k, label) => `
        <div class="vac-step"><span>${esc(label)}</span>
          <span class="vac-ctl"><button type="button" data-dec="${k}" aria-label="${esc(label)} 하나 줄이기">−</button>
          <input name="${k}" inputmode="numeric" pattern="[0-9]*" maxlength="4" value="${Number.isInteger(v[k]) ? v[k] : ""}" placeholder="-" aria-label="${esc(label)}" />
          <button type="button" data-inc="${k}" aria-label="${esc(label)} 하나 늘리기">+</button></span></div>`;
      box.innerHTML = `
        <form class="vac-edit" onsubmit="return false">
          <p class="vac-last">${row ? `마지막 확인: <b>${when(row)}</b>${freshness(row) !== "ok" ? ` <span class="vac-warn">· 확인한 지 오래돼서 사이트에 ${freshness(row) === "old" ? "회색으로" : "\"정보 없음\"으로"} 보여요</span>` : ""}` : "아직 빈자리 정보를 입력하지 않았어요."}</p>
          ${row ? `<button class="vac-same" type="button" data-same>✔ 변동 없음 — 오늘 날짜로 확인</button>
          <p class="muted small vac-or">바뀐 게 있으면 아래를 고치고 [저장]을 눌러 주세요</p>` : ""}
          <div class="vac-seg" role="radiogroup" aria-label="상태">
            ${["open", "wait", "full"].map((s) => `<label class="vac-seg-${s}"><input type="radio" name="status" value="${s}" ${v.status === s ? "checked" : ""} /><span>${DOT[s]} ${s === "open" ? `${K.verb} 가능` : s === "wait" ? "대기" : "마감"}</span></label>`).join("")}
          </div>
          ${K.fields.map(([k, label]) => step(k, label)).join("")}
          ${step("waiting", K.waitLabel)}
          <label class="vac-field">예상 대기 기간
            <select name="wait_period"><option value="">선택 안 함</option>${Object.entries(PERIODS).map(([k, t]) => `<option value="${k}" ${v.wait_period === k ? "selected" : ""}>${t}</option>`).join("")}</select></label>
          <label class="vac-field">한 줄 안내 <span class="muted small">(선택, 80자까지)</span>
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
      if (e.target.matches(".vac-ctl input")) e.target.value = e.target.value.replace(/[^0-9]/g, "");
    };
  }

  return { load, get, badge, card, editor, isOpen, freshness, KIND, PERIODS };
})();
