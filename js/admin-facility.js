// 관리자 페이지 > 시설 정보: 시설 찾기 → 연락처·소개·사진·가격(실버타운)·추가 정보(노인돌봄) 입력
// 저장하면 facility_info 표에 들어가고, 사이트에서 원래 정보보다 먼저 보여요.
window.AdminFacility = (() => {
  const { $, esc, TYPES } = SH;
  const BUCKET = "facility-photos";
  const MAX_PHOTOS = 10;
  let ctx = null, box = null, ready = false;
  let cur = null; // { f: 시설, row: 저장된 정보 또는 null, photos: [] }
  let dirty = false; // 저장하지 않은 글 변경이 있는지
  const setDirty = (on) => {
    dirty = on;
    const bar = $("#saveState");
    if (bar) {
      bar.textContent = on ? "✏️ 저장하지 않은 변경 사항이 있어요. 아래 [저장]을 눌러 주세요." : "";
      bar.hidden = !on;
    }
  };
  window.addEventListener("beforeunload", (e) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } });

  // ---------- 숫자 입력 도우미 ----------
  const digits = (v) => { const n = String(v ?? "").replace(/[^\d]/g, ""); return n ? Number(n) : null; };
  const decimal = (v) => { const n = parseFloat(String(v ?? "").replace(/[^\d.]/g, "")); return Number.isFinite(n) ? n : null; };
  const won = (n) => (n == null ? "" : n.toLocaleString("ko-KR"));
  const eok = (n) => {
    if (!n) return "";
    const e = Math.floor(n / 1e8), m = Math.round((n % 1e8) / 1e4);
    return [e ? `${e}억` : "", m ? `${m.toLocaleString("ko-KR")}만` : ""].filter(Boolean).join(" ") + " 원";
  };
  const txt = (v) => (v == null ? "" : esc(String(v)));
  const clean = (v) => { const t = String(v ?? "").trim(); return t || null; };

  // ---------- 처음 열 때: 시설 찾기 화면 ----------
  async function open(panel, context) {
    ctx = context; box = panel;
    if (ready && !context.refresh) return;
    ready = true;
    box.innerHTML = `
      <div class="fac-picker">
        <p class="muted small">시설에서 받은 정보를 입력하면 사이트에서 공공데이터보다 먼저 보여요. 비워 둔 칸은 원래 정보가 그대로 나와요.</p>
        <div class="admin-search">
          <select id="facType">${Object.entries(TYPES).map(([k, t]) => `<option value="${k}">${t.label}</option>`).join("")}</select>
          <select id="facRegion"></select>
        </div>
        <form class="admin-search" id="facSearch">
          <input name="q" placeholder="시설 이름으로 찾기" />
          <button class="btn btn-primary" type="submit">찾기</button>
        </form>
        <div id="facResults"></div>
        <h2 class="section-title">최근 입력한 시설</h2>
        <div id="facRecent"><p class="muted">불러오는 중…</p></div>
      </div>
      <div id="facEditor" hidden></div>`;
    $("#facType").onchange = fillRegions;
    $("#facRegion").onchange = () => search("");
    $("#facSearch").onsubmit = (e) => { e.preventDefault(); search(e.target.q.value.trim()); };
    box.addEventListener("click", onClick);
    await fillRegions();
    loadRecent();
  }

  async function fillRegions() {
    const type = $("#facType").value;
    const regions = await SH.regionsFor(type);
    $("#facRegion").innerHTML = (type === "silver" ? `<option value="">전국</option>` : `<option value="">시·도 선택</option>`) +
      regions.map((r) => `<option>${esc(r)}</option>`).join("");
    search("");
  }

  async function search(q) {
    const type = $("#facType").value, region = $("#facRegion").value;
    const out = $("#facResults");
    if (type !== "silver" && !region) { out.innerHTML = `<p class="muted small">시·도를 고른 뒤 시설 이름으로 찾아 주세요.</p>`; return; }
    out.innerHTML = `<p class="muted">찾는 중…</p>`;
    let list = await SH.facilitiesFor(type, region);
    if (q) list = list.filter((f) => f.name.includes(q) || (f.address || "").includes(q));
    if (type !== "silver" && !q) { out.innerHTML = `<p class="muted small">${esc(region)} ${TYPES[type].label} ${list.length.toLocaleString()}곳 — 시설 이름으로 찾아 주세요.</p>`; return; }
    list.sort((a, b) => `${a.region}${a.name}`.localeCompare(`${b.region}${b.name}`, "ko"));
    out.innerHTML = list.length
      ? `<div class="fac-list">${list.slice(0, 40).map((f) => `
          <button class="fac-item" type="button" data-pick="${esc(f.id)}" data-region="${esc(f.region || "")}">
            <b>${esc(f.name)}</b> <span class="muted small">${esc(f.region || "")} ${esc(f.district || "")}</span>
            ${f.info ? `<span class="badge-mine">입력됨</span>` : ""}${f.plans ? `<span class="badge-mine">가격</span>` : ""}
          </button>`).join("")}</div>${list.length > 40 ? `<p class="muted small">${list.length}곳 중 40곳만 보여요. 이름을 더 자세히 입력해 주세요.</p>` : ""}`
      : `<p class="muted">찾는 시설이 없어요.</p>`;
  }

  async function loadRecent() {
    const { data, error } = await ctx.c.from("facility_info").select("facility_id,facility_type,facility_name,region,updated_at").order("updated_at", { ascending: false }).limit(20);
    const el = $("#facRecent");
    if (error) { el.innerHTML = `<p class="form-error">${esc(ctx.fail(error, "불러오지 못했어요"))} — Supabase에서 <code>supabase/04-facility-info.sql</code>을 먼저 실행해 주세요.</p>`; return; }
    el.innerHTML = data.length
      ? `<div class="fac-list">${data.map((r) => `
          <button class="fac-item" type="button" data-pick="${esc(r.facility_id)}" data-region="${esc(r.region || "")}">
            <b>${esc(r.facility_name || r.facility_id)}</b> <span class="muted small">${esc(TYPES[r.facility_type]?.label || "")} · ${ctx.dt(r.updated_at)}</span>
          </button>`).join("")}</div>`
      : `<p class="muted">아직 입력한 시설이 없어요.</p>`;
  }

  // ---------- 클릭 처리 ----------
  async function onClick(e) {
    const pick = e.target.closest("[data-pick]");
    if (pick) return edit(pick.dataset.pick, pick.dataset.region);
    if (e.target.closest("#facBack")) {
      if (dirty && !confirm("저장하지 않은 변경 사항이 있어요. 저장하지 않고 목록으로 갈까요?")) return;
      return closeEditor();
    }
    if (e.target.closest("#addUnit")) { setDirty(true); return addUnitRow({}); }
    const delUnit = e.target.closest("[data-del-unit]");
    if (delUnit) { delUnit.closest(".unit-row").remove(); setDirty(true); return preview(); }
    const delPhoto = e.target.closest("[data-del-photo]");
    if (delPhoto) return removePhoto(delPhoto.dataset.delPhoto);
    const movePhoto = e.target.closest("[data-first-photo]");
    if (movePhoto) return firstPhoto(movePhoto.dataset.firstPhoto);
    if (e.target.closest("#facSave")) return save();
    if (e.target.closest("#facDelete")) return removeAll();
  }

  function closeEditor() {
    cur = null;
    setDirty(false);
    $("#facEditor").hidden = true;
    box.querySelector(".fac-picker").hidden = false;
    loadRecent();
  }

  // ---------- 편집 화면 ----------
  async function edit(id, region) {
    const f = await SH.findFacility(id, region);
    if (!f) return alert("시설을 찾지 못했어요");
    const { data: row, error } = await ctx.c.from("facility_info").select("*").eq("facility_id", id).maybeSingle();
    if (error) return alert(ctx.fail(error, "시설 정보를 불러오지 못했어요"));
    cur = { f, row, photos: SH.safePhotos(row?.photos) };
    const X = row?.extra || {};
    const silver = f.type === "silver";
    const base = (silver && (row?.prices || (typeof SILVER_PRICE_DATA !== "undefined" && SILVER_PRICE_DATA[id]))) || null;
    cur.priceBase = base ? JSON.parse(JSON.stringify(base)) : {};
    const P = cur.priceBase;
    const careFields = {
      homecare: [["hours", "가능 요일·시간대"], ["serviceArea", "방문 가능 지역"], ["nonbenefit", "비급여 비용"]],
      daycare: [["hours", "운영시간"], ["serviceArea", "차량 송영 가능 지역"], ["programs", "프로그램"], ["nonbenefit", "비급여 비용 (식사재료비 등)"]],
      nursing: [["visit", "면회 조건"], ["programs", "프로그램"], ["nonbenefit", "비급여 비용 (식사재료비·상급침실 등)"]],
    }[f.type] || [];

    box.querySelector(".fac-picker").hidden = true;
    const ed = $("#facEditor");
    ed.hidden = false;
    ed.innerHTML = `
      <button class="btn-link" id="facBack" type="button">← 시설 목록으로</button>
      <h2>${esc(f.name)}</h2>
      <p class="muted small">${esc(TYPES[f.type].label)} · ${esc(f.address || `${f.region} ${f.district}`)}
        · <a href="${SH.detailUrl(f)}" target="_blank" rel="noopener">사이트에서 보기</a>
        ${row ? ` · 마지막 수정 ${ctx.dt(row.updated_at)}` : " · 아직 입력한 정보 없음"}</p>

      <form id="facForm" class="fac-form" onsubmit="return false">
        <fieldset>
          <legend>기본 정보</legend>
          <label>전화번호<input name="phone" value="${txt(row?.phone)}" placeholder="${txt(f.phone || "예: 02-123-4567")}" maxlength="30" inputmode="tel" /></label>
          <label>홈페이지<input name="homepage" value="${txt(row?.homepage)}" placeholder="https://" maxlength="300" inputmode="url" /></label>
          <label>이메일<input name="email" value="${txt(row?.email)}" placeholder="시설 담당자 이메일 (사이트에 공개돼요)" maxlength="200" inputmode="email" /></label>
          <label>시설 소개<textarea name="intro" rows="4" maxlength="2000" placeholder="시설의 특징, 분위기, 강점 등">${txt(row?.intro)}</textarea></label>
        </fieldset>

        <fieldset>
          <legend>사진 <span class="muted small">(최대 ${MAX_PHOTOS}장, 첫 번째 사진이 대표 사진)</span></legend>
          <div class="photo-grid" id="photoGrid"></div>
          <label class="btn btn-outline upload-btn">📷 사진 올리기<input type="file" id="photoInput" accept="image/*" multiple hidden /></label>
          <p class="muted small" id="photoMsg">사진은 올리는 즉시 저장돼요 (다른 칸은 아래 [저장] 버튼을 눌러야 저장돼요). 큰 사진은 자동으로 줄여서 올려요.</p>
        </fieldset>

        ${silver ? `
        <fieldset>
          <legend>가격표</legend>
          <p class="muted small">${row?.prices ? "입력한 가격표예요." : base ? "지금 사이트에 나오는 공식 가격표를 불러왔어요. 고친 뒤 저장하면 이 내용으로 바뀌어요." : "아직 가격표가 없어요."} 보증금은 <b>만 원</b>, 월 금액은 <b>원</b> 단위로 넣어 주세요.</p>
          <div class="unit-head"><span>평형/타입</span></div>
          <div id="units"></div>
          <button class="btn btn-outline" id="addUnit" type="button">＋ 평형 추가</button>
          <div class="form-grid">
            <label>면적 단위<select name="areaUnit"><option value="㎡"${P.areaUnit !== "평" ? " selected" : ""}>㎡</option><option value="평"${P.areaUnit === "평" ? " selected" : ""}>평</option></select></label>
            <label>면적 이름 (선택)<input name="areaLabel" value="${txt(P.areaLabel)}" placeholder="예: 전용면적, 계약면적" /></label>
            <label>1인 의무 식비 (원/월)<input name="mealSingle" value="${txt(won(P.meal?.single))}" inputmode="numeric" /></label>
            <label>부부 의무 식비 (원/월)<input name="mealCouple" value="${txt(won(P.meal?.couple))}" inputmode="numeric" /></label>
            <label>1인 식사 설명<input name="mealTextSingle" value="${txt(P.mealText?.single)}" placeholder="예: 월 60식 의무 48만 원" /></label>
            <label>부부 식사 설명<input name="mealTextCouple" value="${txt(P.mealText?.couple)}" /></label>
            <label>1인 입주 안내<input name="peopleSingle" value="${txt(P.people?.single)}" placeholder="예: 1인 (모든 평형)" /></label>
            <label>부부 입주 안내<input name="peopleCouple" value="${txt(P.people?.couple)}" placeholder="예: 2인 (76㎡ 이상)" /></label>
          </div>
          <label class="check"><input type="checkbox" name="mealIncluded"${P.mealIncluded ? " checked" : ""} /> 월 생활비에 식비가 이미 포함돼 있어요</label>
          <label>계약 방식<input name="contract" value="${txt(P.contract)}" placeholder="예: 임대보증금 방식 (최소 3년)" /></label>
          <label>입주 조건<input name="condition" value="${txt(P.condition)}" placeholder="예: 만 60세 이상, 독립생활 가능" /></label>
          <label>생활 서비스 (생활비에 포함)<textarea name="services" rows="2">${txt(P.services)}</textarea></label>
          <label>별도 비용<textarea name="extraCost" rows="2">${txt(P.extra)}</textarea></label>
          <label>보증금 반환·위약금<textarea name="refund" rows="2">${txt(P.refund)}</textarea></label>
          <label>참고 사항<textarea name="note" rows="2">${txt(P.note)}</textarea></label>
          <div class="form-grid">
            <label>가격 확인일<input type="date" name="checkedAt" value="${txt(P.checkedAt || new Date().toISOString().slice(0, 10))}" /></label>
            <label>출처 이름<input name="sourceName" value="${txt(P.sourceName)}" placeholder="예: 시설 제공 자료, 공식 홈페이지" /></label>
          </div>
          <label>출처 주소 (선택)<input name="source" value="${txt(P.source)}" placeholder="https://" inputmode="url" /></label>
          <div class="price-preview" id="pricePreview"></div>
        </fieldset>` : `
        <fieldset>
          <legend>추가 정보</legend>
          ${careFields.map(([k, label]) => `<label>${label}<textarea name="x_${k}" rows="2" maxlength="1000">${txt(X[k])}</textarea></label>`).join("")}
        </fieldset>`}

        <div class="save-bar">
          <p class="save-state" id="saveState" hidden></p>
          <p class="form-error" id="facError" hidden></p>
          <p class="save-ok" id="facOk" hidden></p>
          <button class="btn btn-primary btn-lg" id="facSave" type="button">저장</button>
        </div>
        <div class="admin-actions">
          ${row ? `<button class="btn btn-danger" id="facDelete" type="button">입력 정보 모두 지우기</button>` : ""}
        </div>
      </form>`;
    paintPhotos();
    setDirty(false);
    $("#photoInput").onchange = (e) => upload([...e.target.files]);
    $("#facForm").addEventListener("input", (e) => { if (e.target.id !== "photoInput") setDirty(true); });
    if (silver) {
      (P.units?.length ? P.units : [{}]).forEach(addUnitRow);
      $("#facForm").addEventListener("input", preview);
      preview();
    }
    window.scrollTo({ top: box.offsetTop - 80 });
  }

  // 평형 한 줄
  function addUnitRow(u) {
    const [dmin, dmax] = Array.isArray(u.deposit) ? u.deposit : [u.deposit, null];
    const man = (n) => (n == null ? "" : won(Math.round(n / 1e4)));
    const el = document.createElement("div");
    el.className = "unit-row";
    el.innerHTML = `
      <label>면적<input data-k="area" value="${txt(u.area)}" inputmode="decimal" placeholder="예: 49.6" /></label>
      <label>보증금 (만 원)<input data-k="depMin" value="${man(dmin)}" inputmode="numeric" placeholder="예: 23,000" /></label>
      <label>보증금 최고 (선택)<input data-k="depMax" value="${man(dmax)}" inputmode="numeric" placeholder="범위일 때만" /></label>
      <label>월 임대료 (원)<input data-k="rent" value="${won(u.rent)}" inputmode="numeric" placeholder="없으면 비움" /></label>
      <label>1인 월 생활비 (원)<input data-k="single" value="${won(u.single)}" inputmode="numeric" placeholder="1인 불가면 비움" /></label>
      <label>부부 월 생활비 (원)<input data-k="couple" value="${won(u.couple)}" inputmode="numeric" placeholder="부부 불가면 비움" /></label>
      <label>1인 월 합계 (선택)<input data-k="singleTotal" value="${won(u.singleTotal)}" inputmode="numeric" placeholder="공식 합계가 있을 때" /></label>
      <label>부부 월 합계 (선택)<input data-k="coupleTotal" value="${won(u.coupleTotal)}" inputmode="numeric" /></label>
      <button class="btn-link" type="button" data-del-unit>이 평형 삭제</button>`;
    $("#units").appendChild(el);
    preview();
  }

  // 폼 → 가격표(data/silver-prices.js 와 같은 모양)
  function readPrices() {
    const fd = new FormData($("#facForm"));
    const units = [...document.querySelectorAll("#units .unit-row")].map((r) => {
      const g = (k) => r.querySelector(`[data-k="${k}"]`).value;
      const dmin = digits(g("depMin")), dmax = digits(g("depMax"));
      const u = { area: decimal(g("area")), deposit: dmin == null ? null : dmax && dmax !== dmin ? [dmin * 1e4, dmax * 1e4] : dmin * 1e4 };
      for (const k of ["rent", "single", "couple", "singleTotal", "coupleTotal"]) { const v = digits(g(k)); if (v != null) u[k] = v; }
      if (u.single === undefined) u.single = null;
      if (u.couple === undefined) u.couple = null;
      return u;
    }).filter((u) => u.area != null || u.deposit != null || u.single != null || u.couple != null);
    const mealS = digits(fd.get("mealSingle")), mealC = digits(fd.get("mealCouple"));
    const pair = (a, b) => (clean(a) || clean(b) ? { single: clean(a), couple: clean(b) } : null);
    return {
      ...cur.priceBase, // 폼에 없는 항목(직접 지정한 화면 문구 등)은 그대로 둬요
      units,
      areaUnit: fd.get("areaUnit") === "평" ? "평" : undefined,
      areaLabel: clean(fd.get("areaLabel")) || undefined,
      meal: mealS != null || mealC != null ? { single: mealS, couple: mealC } : null,
      mealText: pair(fd.get("mealTextSingle"), fd.get("mealTextCouple")),
      people: pair(fd.get("peopleSingle"), fd.get("peopleCouple")),
      mealIncluded: fd.get("mealIncluded") ? true : undefined,
      contract: clean(fd.get("contract")),
      condition: clean(fd.get("condition")),
      services: clean(fd.get("services")),
      extra: clean(fd.get("extraCost")),
      refund: clean(fd.get("refund")),
      note: clean(fd.get("note")),
      checkedAt: clean(fd.get("checkedAt")),
      sourceName: clean(fd.get("sourceName")),
      source: clean(fd.get("source")),
    };
  }

  // 사이트에 어떻게 보일지 미리보기
  function preview() {
    const el = $("#pricePreview");
    if (!el || typeof window.buildSilverPrice !== "function") return;
    document.querySelectorAll("#units .unit-row").forEach((r) => {
      const d = r.querySelector('[data-k="depMin"]');
      d.title = eok((digits(d.value) || 0) * 1e4);
    });
    const p = window.buildSilverPrice(readPrices());
    const col = (m, label) => (m ? `<div><b>${label}</b><br>보증금 ${esc(m.deposit || "-")}<br>월 생활비 ${esc(m.living || "-")}<br>월 필수 부담액 ${esc(m.required || "-")}</div>` : `<div><b>${label}</b><br><span class="muted">입주 정보 없음</span></div>`);
    el.innerHTML = `<p class="small"><b>사이트 미리보기</b></p><div class="preview-cols">${col(p.single, "1인")}${col(p.couple, "부부")}</div>`;
  }

  // ---------- 저장 · 삭제 ----------
  const baseRow = () => ({ facility_id: cur.f.id, facility_type: cur.f.type, facility_name: cur.f.name, region: cur.f.region || null });

  async function save() {
    const fd = new FormData($("#facForm"));
    const err = $("#facError");
    err.hidden = true;
    $("#facOk").hidden = true;
    const homepage = clean(fd.get("homepage")), email = clean(fd.get("email"));
    const fix = (u) => (u && !/^https?:\/\//i.test(u) ? `https://${u}` : u);
    const row = {
      ...baseRow(),
      phone: clean(fd.get("phone")),
      homepage: fix(homepage),
      email,
      intro: clean(fd.get("intro")),
      photos: cur.photos,
    };
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { err.textContent = "이메일 주소 형식을 확인해 주세요"; err.hidden = false; return; }
    if (cur.f.type === "silver") {
      const p = readPrices();
      if (p.source) p.source = fix(p.source);
      // 코드 파일의 공식 가격표를 고치지 않고 그대로 두었으면 저장하지 않아요 (공식 가격표가 계속 쓰여요)
      const norm = (d) => JSON.stringify(window.buildSilverPrice(d), (k, v) => (v === undefined ? null : v));
      const changed = Boolean(cur.row?.prices) || norm(p) !== norm(cur.priceBase);
      row.prices = p.units.length && changed ? JSON.parse(JSON.stringify(p)) : null;
      row.extra = cur.row?.extra || {};
    } else {
      const extra = {};
      for (const [k, v] of fd.entries()) if (k.startsWith("x_") && clean(v)) extra[k.slice(2)] = clean(v);
      row.extra = extra;
      row.prices = null;
    }
    const btn = $("#facSave");
    btn.disabled = true; btn.textContent = "저장 중…";
    const { error } = await ctx.c.from("facility_info").upsert(row);
    btn.disabled = false; btn.textContent = "저장";
    if (error) {
      err.hidden = false;
      err.scrollIntoView({ block: "center" });
      err.textContent = /homepage/.test(error.message) ? "홈페이지 주소를 확인해 주세요 (https:// 로 시작)" : /email/.test(error.message) ? "이메일 주소를 확인해 주세요" : ctx.fail(error, "저장하지 못했어요");
      err.hidden = false;
      return;
    }
    setDirty(false);
    await edit(cur.f.id, cur.f.region);
    const ok = $("#facOk");
    ok.textContent = "✅ 저장했어요. 사이트에 바로 반영돼요.";
    ok.hidden = false;
    ok.scrollIntoView({ block: "center" });
  }

  async function removeAll() {
    if (!confirm("이 시설에 입력한 정보와 사진을 모두 지울까요?\n사이트에는 원래 공공데이터 정보만 나오게 돼요.")) return;
    const paths = cur.photos.map(pathOf).filter(Boolean);
    if (paths.length) await ctx.c.storage.from(BUCKET).remove(paths);
    const { error } = await ctx.c.from("facility_info").delete().eq("facility_id", cur.f.id);
    if (error) return alert(ctx.fail(error, "지우지 못했어요"));
    closeEditor();
  }

  // ---------- 사진 ----------
  const pathOf = (url) => url.split(`/object/public/${BUCKET}/`)[1] || null;

  function paintPhotos() {
    $("#photoGrid").innerHTML = cur.photos.length
      ? cur.photos.map((u, i) => `
        <div class="photo-cell">
          <img src="${esc(u)}" alt="사진 ${i + 1}" loading="lazy" />
          ${i === 0 ? `<span class="badge-mine">대표</span>` : `<button class="btn-link" type="button" data-first-photo="${esc(u)}">대표로</button>`}
          <button class="btn-link" type="button" data-del-photo="${esc(u)}">삭제</button>
        </div>`).join("")
      : `<p class="muted small">아직 사진이 없어요.</p>`;
  }

  // 사진 목록만 바로 저장 (다른 칸은 건드리지 않음)
  async function savePhotos() {
    const { error } = await ctx.c.from("facility_info").upsert({ ...baseRow(), photos: cur.photos });
    if (error) throw new Error(ctx.fail(error, "사진 목록을 저장하지 못했어요"));
    if (!cur.row) cur.row = { photos: cur.photos };
  }

  // 큰 사진은 긴 변 1600px JPEG로 줄여요
  async function shrink(file) {
    const img = await createImageBitmap(file).catch(() => null);
    if (!img) return file;
    const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
    if (scale === 1 && file.size < 800 * 1024 && /jpe?g|webp/.test(file.type)) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * scale); canvas.height = Math.round(img.height * scale);
    canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise((res) => canvas.toBlob((b) => res(b || file), "image/jpeg", 0.85));
  }

  async function upload(files) {
    const msg = $("#photoMsg");
    const room = MAX_PHOTOS - cur.photos.length;
    if (room <= 0) { msg.textContent = `사진은 ${MAX_PHOTOS}장까지 올릴 수 있어요.`; return; }
    files = files.filter((f) => f.type.startsWith("image/")).slice(0, room);
    try {
      for (const [i, file] of files.entries()) {
        msg.textContent = `사진 올리는 중… (${i + 1}/${files.length})`;
        const blob = await shrink(file);
        const ext = blob.type === "image/png" ? "png" : blob.type === "image/webp" ? "webp" : "jpg";
        const path = `${cur.f.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const { error } = await ctx.c.storage.from(BUCKET).upload(path, blob, { contentType: blob.type || "image/jpeg", cacheControl: "31536000" });
        if (error) throw new Error(/row-level|policy|Unauthorized/i.test(error.message) ? "사진을 올릴 권한이 없어요 (관리자 지정·04-facility-info.sql 확인)" : /size|large/i.test(error.message) ? "사진이 너무 커요 (5MB까지)" : "사진을 올리지 못했어요");
        cur.photos.push(ctx.c.storage.from(BUCKET).getPublicUrl(path).data.publicUrl);
        await savePhotos();
        paintPhotos();
      }
      msg.textContent = "사진을 저장했어요.";
    } catch (e) {
      msg.textContent = e.message;
    }
    $("#photoInput").value = "";
  }

  async function removePhoto(url) {
    if (!confirm("이 사진을 삭제할까요?")) return;
    const path = pathOf(url);
    if (path) await ctx.c.storage.from(BUCKET).remove([path]);
    cur.photos = cur.photos.filter((u) => u !== url);
    try { await savePhotos(); } catch (e) { alert(e.message); }
    paintPhotos();
  }

  async function firstPhoto(url) {
    cur.photos = [url, ...cur.photos.filter((u) => u !== url)];
    try { await savePhotos(); } catch (e) { alert(e.message); }
    paintPhotos();
  }

  return { open };
})();
