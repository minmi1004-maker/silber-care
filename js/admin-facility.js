// 시설 정보 입력: 소개·사진·가격(실버타운)·추가 정보(노인돌봄)
// 저장하면 facility_info 표에 들어가고, 사이트에서 원래 정보보다 먼저 보여요.
// 관리자 페이지 > 시설 정보: 모든 시설을 찾아서 입력
// 마이페이지 > 시설 정보 (시설 담당자): ctx.facilities 로 받은 내 담당 시설만 (supabase/09-manager-facility-edit.sql)
window.AdminFacility = (() => {
  const { $, esc, TYPES } = SH;
  const BUCKET = "facility-photos";
  const MAX_PHOTOS = 10;
  let ctx = null, box = null, ready = false;
  let cur = null; // { f: 시설, row: 저장된 정보 또는 null, photos: [] }
  let dirty = false; // 저장하지 않은 글 변경이 있는지
  const isManager = () => Boolean(ctx?.facilities); // 시설 담당자 화면인지 (관리자 아님)
  const setDirty = (on) => {
    dirty = on;
    const bar = $("#saveState");
    if (bar) {
      bar.textContent = on ? "✏️ 저장하지 않은 변경 사항이 있어요. 아래 [저장]을 눌러 주세요." : "";
      bar.hidden = !on;
    }
  };
  window.addEventListener("beforeunload", (e) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } });

  // ---------- 입력 도우미 ----------
  const txt = (v) => (v == null ? "" : esc(String(v)));
  const clean = (v) => { const t = String(v ?? "").trim(); return t || null; };

  // ---------- 처음 열 때: 시설 찾기 화면 ----------
  async function open(panel, context) {
    ctx = context; box = panel;
    if (ready && !context.refresh) return;
    ready = true;
    if (isManager()) return openManager();
    box.innerHTML = `
      <div class="fac-picker">
        <p class="muted small">시설에서 받은 정보를 입력하면 사이트에서 공공데이터보다 먼저 보여요. 비워 둔 칸은 원래 정보가 그대로 나와요.</p>
        <div class="admin-search">
          <select id="facType">${Object.entries(TYPES).map(([k, t]) => `<option value="${k}">${t.label}</option>`).join("")}</select>
          <select id="facRegion"></select>
          <select id="facSgg" hidden aria-label="시·군·구"></select>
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
    $("#facRegion").onchange = async () => { await fillSgg(); search(); };
    $("#facSgg").onchange = () => search();
    $("#facSearch").onsubmit = (e) => { e.preventDefault(); search(e.target.q.value.trim()); };
    box.addEventListener("click", onClick);
    await fillRegions();
    loadRecent();
  }

  // 시설 담당자: 내가 맡은 시설 목록에서 고르기
  async function openManager() {
    const list = ctx.facilities;
    box.innerHTML = `
      <div class="fac-picker">
        <p class="muted small">입력한 정보는 [저장]을 누르면 바로 사이트에 보여요. 비워 둔 칸은 원래 공공데이터 정보가 그대로 나와요.
          사실과 다른 정보를 올리면 <a href="partner-terms.html" target="_blank" rel="noopener">시설 담당자 약관</a>에 따라 담당자에게 책임이 있어요.
          고친 내용은 모두 기록돼요.</p>
        <div class="fac-list">${list.map((m) => `
          <button class="fac-item" type="button" data-pick="${esc(m.facility_id)}" data-region="${esc(m.region || "")}">
            <b>${esc(m.facility_name || m.facility_id)}</b> <span class="muted small">${esc(TYPES[m.facility_type]?.label || "")}</span>
          </button>`).join("")}</div>
      </div>
      <div id="facEditor" hidden></div>`;
    box.addEventListener("click", onClick);
    if (list.length === 1) edit(list[0].facility_id, list[0].region || "");
  }

  async function fillRegions() {
    const type = $("#facType").value;
    const regions = await SH.regionsFor(type);
    $("#facRegion").innerHTML = (type === "silver" ? `<option value="">전국</option>` : `<option value="">시·도 선택</option>`) +
      regions.map((r) => `<option>${esc(r)}</option>`).join("");
    await fillSgg();
    const qInput = $("#facSearch")?.q;
    if (qInput) qInput.value = ""; // 종류가 바뀌면 검색어도 비워요
    search("");
  }

  // 시·군·구: 시·도를 고르면 그 안의 시·군·구 목록 (곳 수 함께). 고르면 검색어 없이도 그 지역 시설이 모두 나와요
  async function fillSgg() {
    const type = $("#facType").value, region = $("#facRegion").value, sel = $("#facSgg");
    if (!region) { sel.hidden = true; sel.innerHTML = ""; return; }
    const counts = new Map();
    for (const f of await SH.facilitiesFor(type, region)) if (f.district) counts.set(f.district, (counts.get(f.district) || 0) + 1);
    const list = [...counts].sort((a, b) => a[0].localeCompare(b[0], "ko"));
    sel.hidden = !list.length;
    sel.innerHTML = `<option value="">시·군·구 전체</option>` + list.map(([d, n]) => `<option value="${esc(d)}">${esc(d)} (${n.toLocaleString()})</option>`).join("");
  }

  const PAGE = 40;
  let lastQ = "", shown = PAGE;
  async function search(q = lastQ, more = false) {
    lastQ = q;
    shown = more ? shown + PAGE : PAGE;
    const type = $("#facType").value, region = $("#facRegion").value, sgg = $("#facSgg").value;
    const out = $("#facResults");
    if (type !== "silver" && !region) { out.innerHTML = `<p class="muted small">시·도를 고른 뒤 시·군·구를 고르거나 시설 이름으로 찾아 주세요.</p>`; return; }
    if (!more) out.innerHTML = `<p class="muted">찾는 중…</p>`;
    let list = await SH.facilitiesFor(type, region);
    if (sgg) list = list.filter((f) => f.district === sgg);
    if (type !== "silver" && !q && !sgg) { out.innerHTML = `<p class="muted small">${esc(region)} ${TYPES[type].label} ${list.length.toLocaleString()}곳 — 시·군·구를 고르거나 시설 이름으로 찾아 주세요.</p>`; return; }
    // 검색어: 이름에 들어간 곳 먼저, 그다음 주소에만 들어간 곳
    const byName = (a, b) => SH.regionCmp(a.region, b.region) || a.name.localeCompare(b.name, "ko");
    if (q) {
      const inName = list.filter((f) => f.name.includes(q)).sort(byName);
      const inAddr = list.filter((f) => !f.name.includes(q) && (f.address || "").includes(q)).sort(byName);
      list = [...inName, ...inAddr];
    } else list.sort(byName);
    const rest = list.length - Math.min(list.length, shown);
    out.innerHTML = list.length
      ? `<p class="muted small">${list.length.toLocaleString()}곳</p><div class="fac-list">${list.slice(0, shown).map((f) => `
          <button class="fac-item" type="button" data-pick="${esc(f.id)}" data-region="${esc(f.region || "")}">
            <b>${esc(f.name)}</b> <span class="muted small">${esc(f.region || "")} ${esc(f.district || "")}</span>
            ${f.info ? `<span class="badge-mine">입력됨</span>` : ""}${f.plans ? `<span class="badge-mine">가격</span>` : ""}
            ${q && !f.name.includes(q) ? `<span class="muted small">· 주소에 "${esc(q)}"</span>` : ""}
          </button>`).join("")}</div>${rest > 0 ? `<p><button class="btn btn-outline" type="button" id="facMore">더 보기 (${rest.toLocaleString()}곳 남음)</button></p>` : ""}`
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
    if (e.target.closest("#facMore")) return search(lastQ, true);
    if (e.target.closest("#facBack")) {
      if (dirty && !confirm("저장하지 않은 변경 사항이 있어요. 저장하지 않고 목록으로 갈까요?")) return;
      return closeEditor();
    }
    const delPhoto = e.target.closest("[data-del-photo]");
    if (delPhoto) return removePhoto(delPhoto.dataset.delPhoto);
    const movePhoto = e.target.closest("[data-first-photo]");
    if (movePhoto) return firstPhoto(movePhoto.dataset.firstPhoto);
    if (e.target.closest("#facSave")) return save();
    const mgr = e.target.closest("[data-mgr]");
    if (mgr) return setManager(mgr.dataset.mgr, mgr.dataset.on === "1", mgr.dataset.label);
    if (e.target.closest("#facDelete")) return removeAll();
  }

  function closeEditor() {
    cur = null;
    setDirty(false);
    $("#facEditor").hidden = true;
    box.querySelector(".fac-picker").hidden = false;
    if (!isManager()) loadRecent();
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
    // 지금 사이트에 보이는 가격 문구 (저장할 때 바뀌었는지 비교용)
    cur.priceShown = base && typeof window.buildSilverPrice === "function" ? window.buildSilverPrice(base) : null;
    const careFields = {
      homecare: [["hours", "가능 요일·시간대"], ["serviceArea", "방문 가능 지역"], ["nonbenefit", "비급여 비용"]],
      daycare: [["hours", "운영시간"], ["serviceArea", "차량 송영 가능 지역"], ["programs", "프로그램"], ["nonbenefit", "비급여 비용 (식사재료비 등)"]],
      nursing: [["visit", "면회 조건"], ["programs", "프로그램"], ["nonbenefit", "비급여 비용 (식사재료비·상급침실 등)"]],
      bath: [["hours", "가능 요일·시간대"], ["serviceArea", "방문 가능 지역"], ["nonbenefit", "비급여 비용"]],
      nurse: [["hours", "가능 요일·시간대"], ["serviceArea", "방문 가능 지역"], ["nonbenefit", "비급여 비용"]],
      short: [["programs", "프로그램"], ["nonbenefit", "비급여 비용 (식사재료비 등)"]],
    }[f.type] || [];

    box.querySelector(".fac-picker").hidden = true;
    const ed = $("#facEditor");
    ed.hidden = false;
    ed.innerHTML = `
      ${isManager() && ctx.facilities.length === 1 ? "" : `<button class="btn-link" id="facBack" type="button">← 시설 목록으로</button>`}
      <h2>${esc(f.name)}</h2>
      <p class="muted small">${esc(TYPES[f.type].label)} · ${esc(f.address || `${f.region} ${f.district}`)}
        · <a href="${SH.detailUrl(f)}" target="_blank" rel="noopener">사이트에서 보기</a>
        ${row ? ` · <a href="${FacX.homeUrl(f.id)}" target="_blank" rel="noopener">🌐 시설 홈페이지 보기</a>` : ""}
        ${row ? ` · 마지막 수정 ${ctx.dt(row.updated_at)}` : " · 아직 입력한 정보 없음"}</p>

      <div class="fx-homebox">
        <b>🌐 시설 홈페이지</b>
        <span>여기에 입력한 소개·사진·비용·식단표·프로그램·빈자리·공지사항이 <b>모쉼</b>와 <b>시설 홈페이지</b>에 함께 보여요. 한 번 입력으로 두 곳이 바뀌어요.</span>
        ${row ? `<span class="fx-homeurl"><code id="homeUrl">${esc(location.origin + FacX.homeUrl(f.id))}</code>
          <button class="btn btn-outline btn-sm" type="button" id="copyHome">주소 복사</button>
          <a class="btn btn-outline btn-sm" href="${FacX.homeUrl(f.id)}" target="_blank" rel="noopener">열어 보기</a></span>`
          : `<span class="muted small">처음 [저장]하면 홈페이지 주소가 만들어져요.</span>`}
      </div>
      <form id="facForm" class="fac-form" onsubmit="return false">
        <fieldset>
          <legend>시설 소개</legend>
          <label>한 줄 제목 <span class="muted small">(소개글 위에 크게 나와요, 40자까지)</span>
            <input name="headline" maxlength="40" value="${txt(X.headline)}" placeholder="예: 도심 속 숲세권, 건강하고 활기찬 일상" /></label>
          <label>시설 소개<textarea name="intro" rows="6" maxlength="2000" placeholder="시설의 특징, 분위기, 강점 등. 빈 줄을 넣으면 문단이 나뉘어요">${txt(row?.intro)}</textarea></label>
          <label>특징 태그 <span class="muted small">(쉼표로 나눠 최대 8개, 하나에 15자까지)</span>
            <input name="tags" maxlength="200" value="${txt((Array.isArray(X.tags) ? X.tags : []).join(", "))}" placeholder="예: 단지 내 산책로, 대학병원 협약, 하루 3식 제공" /></label>
          <p class="muted small">한 줄 제목·소개·특징 태그·사진은 시설 상세 화면의 "기본 정보"와 "이용 정보" 사이에 "시설 소개"로 보여요.</p>
        </fieldset>

        <fieldset>
          <legend>사진 <span class="muted small">(최대 ${MAX_PHOTOS}장, 첫 번째 사진이 대표 사진)</span></legend>
          <div class="photo-grid" id="photoGrid"></div>
          <label class="btn btn-outline upload-btn">📷 사진 올리기<input type="file" id="photoInput" accept="image/*" multiple hidden /></label>
          <p class="muted small" id="photoMsg">사진은 올리는 즉시 저장돼요 (다른 칸은 아래 [저장] 버튼을 눌러야 저장돼요). 큰 사진은 자동으로 줄여서 올려요.</p>
        </fieldset>

        ${silver ? priceForm(row, base) : `
        <fieldset>
          <legend>추가 정보</legend>
          ${careFields.map(([k, label]) => `<label>${label}<textarea name="x_${k}" rows="2" maxlength="1000">${txt(X[k])}</textarea></label>`).join("")}
        </fieldset>`}

        ${homeFields(f, X)}

        <div class="save-bar">
          <p class="save-state" id="saveState" hidden></p>
          <p class="form-error" id="facError" hidden></p>
          <p class="save-ok" id="facOk" hidden></p>
          <button class="btn btn-primary btn-lg" id="facSave" type="button">저장</button>
        </div>
        <div class="admin-actions">
          ${row && !isManager() ? `<button class="btn btn-danger" id="facDelete" type="button">입력 정보 모두 지우기</button>` : ""}
        </div>
      </form>
      ${window.Vacancy && !isManager() ? `<section class="fac-form">
        <fieldset>
          <legend>빈자리 <span class="muted small">(저장하면 바로 사이트에 보여요. 위 [저장]과는 따로예요)</span></legend>
          <div id="facVacancy"></div>
        </fieldset>
      </section>` : ""}
      ${isManager() ? "" : `<section class="fac-form">
        <fieldset>
          <legend>시설 담당자</legend>
          <p class="muted small">담당자로 지정한 회원은 마이페이지에서 이 시설로 온 문의에 답변하고 시설 정보를 고칠 수 있어요.
            담당자가 먼저 카카오·구글로 한 번 로그인해야 회원 목록에 나와요.</p>
          <div id="mgrList"><p class="muted">불러오는 중…</p></div>
          <form class="admin-search" id="mgrSearch">
            <input name="q" placeholder="회원 이메일·이름으로 찾기" />
            <button class="btn btn-outline" type="submit">찾기</button>
          </form>
          <div id="mgrFound"></div>
        </fieldset>
      </section>`}`;
    paintPhotos();
    bindHomeFields(X);
    if (!isManager()) {
      loadManagers();
      $("#mgrSearch").onsubmit = (e) => { e.preventDefault(); findMembers(e.target.q.value.trim()); };
    }
    setDirty(false);
    $("#photoInput").onchange = (e) => upload([...e.target.files]);
    $("#facForm").addEventListener("input", (e) => { if (e.target.id !== "photoInput") setDirty(true); });
    if (silver) {
      $("#facForm").addEventListener("change", toggleSides);
      toggleSides();
    }
    if ($("#facVacancy")) Vacancy.editor($("#facVacancy"), { c: ctx.c, fac: { id: f.id, type: f.type, name: f.name, region: f.region }, fail: ctx.fail });
    window.scrollTo({ top: box.offsetTop - 80 });
  }

  // ---------- 실버타운 가격표: 사이트 상세 화면의 표와 같은 모양으로 입력 ----------
  // [이름, 화면 제목, 도움말, 1인/부부 따로 입력하는지, 예시]
  // 순서는 사이트 상세 화면 "이용 정보" 표와 같아요
  const PRICE_ROWS = [
    ["area", "면적", "공급면적 기준", true, "예: 49.60~99.20㎡ (3개 타입)"],
    ["contract", "계약 방식", "", false, "예: 임대보증금 방식 (최소 3년)"],
    ["deposit", "보증금", "", true, "예: 2억 3,000만~3억 9,000만 원"],
    ["meal", "의무 식사", "", true, "예: 월 90식 의무 72만 원"],
    ["living", "월 생활비 (예상)", "", true, "예: 1,559,630~2,552,380원"],
    ["services", "생활 서비스", "생활비에 포함된 서비스", false, "예: 주 2회 청소, 난방비 포함"],
    ["extra", "별도 비용", "", false, "예: 전기세·TV 수신료 별도"],
    ["refund", "위약금 제도", "", false, "예: 3년 이내 해지 시 보증금의 5%"],
  ];
  const COMPANY = "업체 제공";
  // 사이트에 실제로 보이는 항목만 뽑아요 (저장할 때 바뀌었는지 비교용)
  const visible = (P) => {
    const side = (m) => P?.[m] ? Object.fromEntries(["area", "contract", "deposit", "meal", "living", "extra", "refund"].map((k) => [k, P[m][k] || null])) : null;
    return { single: side("single"), couple: side("couple"),
      ...Object.fromEntries(["condition", "services", "note", "checkedAt", "source", "sourceName"].map((k) => [k, P?.[k] || null])) };
  };

  function priceForm(row, base) {
    const S = cur.priceShown || {}, s = S.single || {}, c = S.couple || {};
    const has = (m) => (cur.priceShown ? Boolean(S[m]) : true);
    const one = (k) => (S[k] ?? s[k] ?? c[k] ?? "");
    const company = S.sourceName === COMPANY || !cur.priceShown || isManager(); // 새로 입력할 때는 업체 제공이 기본, 담당자는 항상 업체 제공
    const input = (name, v, ph, big) => (big
      ? `<textarea name="${name}" rows="2" placeholder="${txt(ph)}">${txt(v)}</textarea>`
      : `<input name="${name}" value="${txt(v)}" placeholder="${txt(ph)}" />`);
    const tr = ([k, label, help, both, ph]) => `<tr><th>${label}${help ? `<small>${help}</small>` : ""}</th><td>${both
      ? `<div class="side-pair">
          <label class="side" data-side="single"><span>1인</span>${input(`single_${k}`, s[k], ph)}</label>
          <label class="side" data-side="couple"><span>부부</span>${input(`couple_${k}`, c[k], "")}</label>
        </div>`
      : input(`p_${k}`, one(k), ph, k !== "contract")}</td></tr>`;
    return `
        <fieldset>
          <legend>가격표</legend>
          <p class="muted small">${row?.prices ? "입력한 가격표예요." : base ? "지금 사이트에 나오는 공식 가격표를 그대로 불러왔어요." : "아직 가격표가 없어요."}
            사이트 상세 화면의 표와 같은 모양이에요. <b>적은 글자 그대로</b> 사이트에 나와요. 모르는 칸은 비워 두면 "시설 확인 필요"로 보여요.</p>
          <table class="info-table edit-table">
            <tr><th>입주 조건</th><td>${input("p_condition", S.condition, "예: 만 60세 이상, 혼자 생활 가능", true)}</td></tr>
            <tr><th>1인·부부 입주</th><td>
              <label class="check"><input type="checkbox" name="hasSingle"${has("single") ? " checked" : ""} /> 1인 입주 가능</label>
              <label class="check"><input type="checkbox" name="hasCouple"${has("couple") ? " checked" : ""} /> 부부 입주 가능</label>
            </td></tr>
            ${PRICE_ROWS.map(tr).join("")}
            <tr><th>확인일자</th><td><input type="date" name="p_checkedAt" value="${txt(S.checkedAt || new Date().toISOString().slice(0, 10))}" /></td></tr>
            <tr><th>출처</th><td>${isManager() ? `업체 제공<input type="hidden" name="p_sourceType" value="company" />` : `
              <select name="p_sourceType">
                <option value="company"${company ? " selected" : ""}>업체 제공</option>
                <option value="manual"${company ? "" : " selected"}>직접 입력 (공식 홈페이지 등)</option>
              </select>
              <div class="source-manual" id="sourceManual"${company ? " hidden" : ""}>
                <input name="p_sourceName" value="${txt(company ? "" : S.sourceName)}" placeholder="출처 이름 (예: 공식 홈페이지)" />
                <input name="p_source" value="${txt(company ? "" : S.source)}" placeholder="출처 주소 https:// (선택)" inputmode="url" />
              </div>`}
            </td></tr>
            <tr><th>참고사항</th><td>${input("p_note", S.note, "", true)}</td></tr>
          </table>
        </fieldset>`;
  }

  // 1인/부부 입주를 끄면 그 칸은 흐리게
  function toggleSides() {
    const f = $("#facForm");
    if ($("#sourceManual")) $("#sourceManual").hidden = f.p_sourceType.value === "company";
    for (const m of ["single", "couple"]) {
      const on = f[m === "single" ? "hasSingle" : "hasCouple"].checked;
      f.querySelectorAll(`[data-side="${m}"]`).forEach((el) => {
        el.classList.toggle("off", !on);
        el.querySelector("input,textarea").disabled = !on;
      });
    }
  }

  // 폼 → 가격표 (format: "display", data/silver-prices.js 의 display() 가 읽는 모양)
  function readPrices() {
    const fd = new FormData($("#facForm"));
    const side = (m, on) => {
      if (!on) return null;
      const o = {};
      for (const [k, , , both] of PRICE_ROWS) if (both) o[k] = clean(fd.get(`${m}_${k}`));
      return o;
    };
    const p = (k) => clean(fd.get(`p_${k}`));
    const company = fd.get("p_sourceType") === "company";
    return {
      format: "display",
      single: side("single", fd.get("hasSingle")),
      couple: side("couple", fd.get("hasCouple")),
      condition: p("condition"),
      contract: p("contract"),
      services: p("services"),
      extra: p("extra"),
      refund: p("refund"),
      checkedAt: p("checkedAt"),
      sourceName: company ? COMPANY : p("sourceName"),
      source: company ? null : p("source"),
      note: p("note"),
    };
  }

  // ---------- 시설 담당자 지정 (supabase/05-inquiries.sql) ----------
  async function loadManagers() {
    const el = $("#mgrList");
    const { data, error } = await ctx.c.rpc("admin_list_managers", { p_facility_id: cur.f.id });
    if (error) { el.innerHTML = `<p class="form-error">${esc(window.Inquiry ? Inquiry.fail(error, "불러오지 못했어요") : "불러오지 못했어요")} — <code>supabase/05-inquiries.sql</code> 실행 필요</p>`; return; }
    el.innerHTML = data.length
      ? data.map((m) => `<div class="mgr-row"><span><b>${esc(m.email || m.name || m.user_id)}</b>${m.name && m.email ? ` <span class="muted small">${esc(m.name)}</span>` : ""}</span>
          <button class="btn-link danger" type="button" data-mgr="${esc(m.user_id)}" data-on="0" data-label="${esc(m.email || m.name || "")}">해제</button></div>`).join("")
      : `<p class="muted small">아직 담당자가 없어요. 이 시설 문의는 관리자가 [문의] 탭에서 답변해요.</p>`;
  }

  async function findMembers(q) {
    const el = $("#mgrFound");
    if (!q) { el.innerHTML = ""; return; }
    const { data, error } = await ctx.c.rpc("admin_list_users", { q, lim: 10, off: 0 });
    if (error) { el.innerHTML = `<p class="form-error">${esc(ctx.fail(error, "찾지 못했어요"))}</p>`; return; }
    el.innerHTML = data.length
      ? data.map((u) => `<div class="mgr-row"><span><b>${esc(u.email || u.name || "이메일 없음")}</b>${u.name && u.email ? ` <span class="muted small">${esc(u.name)}</span>` : ""}</span>
          <button class="btn btn-outline" type="button" data-mgr="${esc(u.id)}" data-on="1" data-label="${esc(u.email || u.name || "")}">담당자로 지정</button></div>`).join("")
      : `<p class="muted small">찾는 회원이 없어요. 담당자에게 먼저 사이트에서 로그인해 달라고 해 주세요.</p>`;
  }

  async function setManager(userId, on, label) {
    if (!confirm(on ? `${label} 회원을 "${cur.f.name}" 담당자로 지정할까요?\n이 시설로 온 고객 문의를 볼 수 있게 돼요.` : `${label} 회원의 담당자 지정을 해제할까요?`)) return;
    const { error } = await ctx.c.rpc("admin_set_manager", {
      p_user_id: userId, p_facility_id: cur.f.id, p_facility_name: cur.f.name, p_facility_type: cur.f.type, p_region: cur.f.region || null, p_on: on,
    });
    if (error) return alert(ctx.fail(error, "처리하지 못했어요"));
    $("#mgrFound").innerHTML = "";
    loadManagers();
  }

  // ---------- 저장 · 삭제 ----------
  const baseRow = () => ({ facility_id: cur.f.id, facility_type: cur.f.type, facility_name: cur.f.name, region: cur.f.region || null });

  async function save() {
    const fd = new FormData($("#facForm"));
    const err = $("#facError");
    err.hidden = true;
    $("#facOk").hidden = true;
    const fix = (u) => (u && !/^https?:\/\//i.test(u) ? `https://${u}` : u);
    const row = {
      ...baseRow(),
      // 홈페이지·이메일은 받지 않아요 (고객 문의는 우리 플랫폼으로). 예전에 넣은 값도 저장할 때 지워요
      homepage: null,
      email: null,
      intro: clean(fd.get("intro")),
      photos: cur.photos,
    };
    if (cur.f.type === "silver") {
      const p = readPrices();
      if (p.source) p.source = fix(p.source);
      // 코드 파일의 공식 가격표를 고치지 않고 그대로 두었으면 저장하지 않아요 (공식 가격표가 계속 쓰여요)
      // 칸 순서와 상관없이 내용만 비교해요
      const norm = (d) => JSON.stringify(d, (k, v) => (v === undefined || v === "" ? null
        : v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((x) => [x, v[x]])) : v));
      const changed = Boolean(cur.row?.prices) || norm(visible(window.buildSilverPrice(p))) !== norm(visible(cur.priceShown || window.buildSilverPrice({ format: "display" })));
      // 가격 내용 칸이 모두 비어 있으면 가격표를 저장하지 않아요 (확인일·출처만 있는 경우 포함)
      const empty = ![p.single, p.couple].some((x) => x && Object.values(x).some(Boolean)) &&
        !["condition", "contract", "services", "extra", "refund", "note"].some((k) => p[k]);
      row.prices = changed && !empty ? p : null;
      row.extra = { ...(cur.row?.extra || {}) };
    } else {
      // 원래 extra 를 바탕으로 이 화면의 칸만 바꿔요 (식단표 사진 등 다른 값은 그대로)
      const extra = { ...(cur.row?.extra || {}) };
      for (const k of ["hours", "serviceArea", "visit", "programs", "nonbenefit"]) delete extra[k];
      for (const [k, v] of fd.entries()) if (k.startsWith("x_") && clean(v)) extra[k.slice(2)] = clean(v);
      row.extra = extra;
      row.prices = null;
    }
    Object.assign(row.extra, readHomeFields(fd));
    for (const k of Object.keys(row.extra)) if (row.extra[k] == null) delete row.extra[k];
    // 한 줄 제목·특징 태그는 extra 안에 함께 저장해요 (실버타운·노인돌봄 모두)
    row.extra = { ...row.extra };
    delete row.extra.headline; delete row.extra.tags;
    const headline = clean(fd.get("headline"));
    if (headline) row.extra.headline = headline.slice(0, 40);
    const tags = [...new Set(String(fd.get("tags") || "").split(/[,，\n]/).map((t) => t.trim().slice(0, 15)).filter(Boolean))].slice(0, 8);
    if (tags.length) row.extra.tags = tags;
    const btn = $("#facSave");
    btn.disabled = true; btn.textContent = "저장 중…";
    const { error } = await ctx.c.from("facility_info").upsert(row);
    btn.disabled = false; btn.textContent = "저장";
    if (error) {
      err.hidden = false;
      err.scrollIntoView({ block: "center" });
      err.textContent = ctx.fail(error, "저장하지 못했어요");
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
    // 시설 사진 + 식단표 사진까지 함께 지워요
    const menuImg = cur.row?.extra?.menu?.img;
    const paths = [...cur.photos, ...(menuImg ? [menuImg] : [])].map(pathOf).filter(Boolean);
    if (paths.length) await ctx.c.storage.from(BUCKET).remove(paths);
    const { error } = await ctx.c.from("facility_info").delete().eq("facility_id", cur.f.id);
    if (error) return alert(ctx.fail(error, "지우지 못했어요"));
    closeEditor();
  }

  // ---------- 시설 홈페이지용 칸: 비용 안내·식단표·주간 프로그램·공지사항 (js/fac-extra.js 가 화면에 그려요) ----------
  const MAX_NOTICES = 20;
  function homeFields(f, X) {
    const m = X.menu || {}, w = X.weekly || {};
    const meals = !["homecare", "welfare", "bath", "nurse"].includes(f.type); // 식단표는 시설에서 식사하는 곳만
    return `
        ${f.type === "silver" ? "" : `<fieldset>
          <legend>입소·이용 비용 안내</legend>
          <label>비용 안내 <span class="muted small">(등급별 본인부담, 식비·간식비·상급침실료 등. 시설 상세 "이용 정보" 표와 홈페이지 "비용"에 보여요)</span>
            <textarea name="costInfo" rows="4" maxlength="1500" placeholder="예) 식비 하루 9,000원 / 1인실 하루 20,000원 / 이미용비 월 10,000원">${txt(X.costInfo)}</textarea></label>
        </fieldset>`}
        ${meals ? `<fieldset>
          <legend>식단표</legend>
          <label>제목 <input name="menuTitle" maxlength="40" value="${txt(m.title)}" placeholder="예: 12월 둘째 주 식단" /></label>
          <div class="fx-menu-edit" id="menuImgBox"></div>
          <label class="btn btn-outline upload-btn">📷 식단표 사진 올리기<input type="file" id="menuInput" accept="image/*" hidden /></label>
          <label>또는 글로 적기 <span class="muted small">(선택)</span><textarea name="menuText" rows="4" maxlength="2000" placeholder="예) 월: 잡곡밥, 미역국, 고등어구이…">${txt(m.text)}</textarea></label>
          <p class="muted small" id="menuMsg">식단표 사진은 올리는 즉시 저장돼요. 매주 새 사진을 올리면 이전 사진은 지워져요.</p>
        </fieldset>
        <fieldset>
          <legend>주간 프로그램</legend>
          <div class="fx-week-edit">${FacX.DAYS.map(([k, d]) => `<label>${d}요일<textarea name="wk_${k}" rows="2" maxlength="300" placeholder="${k === "mon" ? "예) 10:00 건강 체조 / 14:00 미술 활동" : ""}">${txt(w[k])}</textarea></label>`).join("")}</div>
        </fieldset>` : ""}
        <fieldset>
          <legend>공지사항 <span class="muted small">(최대 ${MAX_NOTICES}개)</span></legend>
          <div id="noticeList"></div>
          <button class="btn btn-outline" type="button" id="addNotice">＋ 공지 추가</button>
        </fieldset>`;
  }
  const noticeRow = (n = {}) => `
    <div class="fx-notice-edit" data-notice data-date="${txt(n.date || "")}">
      <input name="n_title" maxlength="60" value="${txt(n.title)}" placeholder="제목 (예: 12월 면회 시간 안내)" />
      <textarea name="n_body" rows="3" maxlength="1000" placeholder="내용">${txt(n.body)}</textarea>
      <div class="fx-notice-tools"><label class="check"><input type="checkbox" name="n_pin" ${n.pin ? "checked" : ""} /> 맨 위에 고정</label>
        <button class="btn-link" type="button" data-del-notice>삭제</button></div>
    </div>`;
  function bindHomeFields(X) {
    const list = $("#noticeList");
    list.innerHTML = FacX.noticeList(X).map(noticeRow).join("") || `<p class="muted small" data-empty>아직 공지가 없어요.</p>`;
    $("#addNotice").onclick = () => {
      if (list.querySelectorAll("[data-notice]").length >= MAX_NOTICES) return alert(`공지는 ${MAX_NOTICES}개까지예요. 오래된 공지를 지워 주세요.`);
      list.querySelector("[data-empty]")?.remove();
      list.insertAdjacentHTML("afterbegin", noticeRow());
      list.querySelector("[data-notice] input").focus();
      setDirty(true);
    };
    list.onclick = (e) => {
      const d = e.target.closest("[data-del-notice]");
      if (d && confirm("이 공지를 지울까요? ([저장]을 눌러야 반영돼요)")) { d.closest("[data-notice]").remove(); setDirty(true); }
    };
    $("#copyHome")?.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText($("#homeUrl").textContent); $("#copyHome").textContent = "복사했어요"; }
      catch { $("#copyHome").textContent = "길게 눌러 복사"; }
    });
    if ($("#menuInput")) { paintMenuImg(); $("#menuInput").onchange = (e) => uploadMenu(e.target.files[0]); }
  }
  function readHomeFields(fd) {
    const out = { costInfo: clean(fd.get("costInfo")) ? clean(fd.get("costInfo")).slice(0, 1500) : null };
    if ($("#menuInput")) {
      const img = FacX.safeImg(cur.row?.extra?.menu?.img);
      const menu = { title: clean(fd.get("menuTitle"))?.slice(0, 40) || null, img: img || null, text: clean(fd.get("menuText"))?.slice(0, 2000) || null };
      out.menu = menu.title || menu.img || menu.text ? menu : null;
      const weekly = {};
      for (const [k] of FacX.DAYS) { const v = clean(fd.get(`wk_${k}`)); if (v) weekly[k] = v.slice(0, 300); }
      out.weekly = Object.keys(weekly).length ? weekly : null;
    }
    const today = new Date().toISOString().slice(0, 10);
    const notices = [...document.querySelectorAll("#noticeList [data-notice]")].map((el) => ({
      title: clean(el.querySelector("[name=n_title]").value)?.slice(0, 60),
      body: clean(el.querySelector("[name=n_body]").value)?.slice(0, 1000) || "",
      pin: el.querySelector("[name=n_pin]").checked,
      date: el.dataset.date || today,
    })).filter((n) => n.title).slice(0, MAX_NOTICES);
    out.notices = notices.length ? notices : null;
    return out;
  }
  function paintMenuImg() {
    const img = FacX.safeImg(cur.row?.extra?.menu?.img);
    $("#menuImgBox").innerHTML = img
      ? `<div class="photo-cell"><img src="${esc(img)}" alt="식단표" /><button class="btn-link" type="button" id="menuDel">사진 지우기</button></div>`
      : `<p class="muted small">식단표 사진이 없어요.</p>`;
    $("#menuDel")?.addEventListener("click", () => saveMenuImg(null));
  }
  // 식단표 사진은 바로 저장해요 (extra.menu.img 만 바꿔요)
  async function saveMenuImg(url) {
    const old = FacX.safeImg(cur.row?.extra?.menu?.img);
    const extra = { ...(cur.row?.extra || {}) };
    const menu = { ...(extra.menu || {}), img: url };
    if (!menu.img) delete menu.img;
    if (Object.values(menu).some(Boolean)) extra.menu = menu; else delete extra.menu;
    const { error } = await ctx.c.from("facility_info").upsert({ ...baseRow(), photos: cur.photos, extra });
    if (error) { $("#menuMsg").textContent = ctx.fail(error, "식단표를 저장하지 못했어요"); return false; }
    if (old && old !== url) { const p = pathOf(old); if (p) await ctx.c.storage.from(BUCKET).remove([p]); }
    cur.row = { ...(cur.row || {}), extra };
    paintMenuImg();
    $("#menuMsg").textContent = url ? "식단표 사진을 저장했어요." : "식단표 사진을 지웠어요.";
    return true;
  }
  async function uploadMenu(file) {
    if (!file || !file.type.startsWith("image/")) return;
    $("#menuMsg").textContent = "식단표 사진 올리는 중…";
    const blob = await shrink(file);
    const path = `${cur.f.id}/menu-${Date.now()}.${blob.type === "image/png" ? "png" : "jpg"}`;
    const { error } = await ctx.c.storage.from(BUCKET).upload(path, blob, { contentType: blob.type || "image/jpeg", cacheControl: "31536000" });
    if (error) { $("#menuMsg").textContent = "식단표 사진을 올리지 못했어요"; return; }
    await saveMenuImg(ctx.c.storage.from(BUCKET).getPublicUrl(path).data.publicUrl);
    $("#menuInput").value = "";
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
        if (error) throw new Error(/row-level|policy|Unauthorized/i.test(error.message) ? (isManager() ? "사진을 올릴 권한이 없어요 (09-manager-facility-edit.sql 실행 필요)" : "사진을 올릴 권한이 없어요 (관리자 지정·04-facility-info.sql 확인)") : /size|large/i.test(error.message) ? "사진이 너무 커요 (5MB까지)" : "사진을 올리지 못했어요");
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

  return { open, isDirty: () => dirty };
})();
