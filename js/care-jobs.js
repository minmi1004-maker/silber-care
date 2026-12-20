// 간병인으로 일하기: 간병인 등록 신청(자격증 첨부·관리자 심사) → 승인되면 간병 일감 보기·지원, 내 지원, 내 정보
// 주소 뒤 #jobs / #mine / #profile 로 바로 그 탭을 열 수 있어요.
(async () => {
  const { $, esc } = SH;
  const { L, picks, picked, won, rateLabel } = Care;
  SH.renderChrome("caregiving");
  const main = $("#page");
  main.innerHTML = `<section class="page-head"><div class="container">
      <p class="crumb"><a href="index.html">홈</a> › <a href="caregiving.html">간호·간병</a> › 간병인으로 일하기</p>
      <p class="kick">간호·간병</p>
      <h1>간병인으로 일하기</h1>
      <p class="page-intro">간병인으로 등록하면 보호자가 올린 간병 요청을 보고 <b>금액을 제시하며 지원</b>할 수 있어요.<br>관리자가 자격증·서류를 확인한 뒤 승인해요.</p>
      <div class="cta-row" id="cjCta"><a class="btn btn-primary" href="#apply">간병인 등록 신청 →</a></div>
    </div></section>
    <div class="container section guide-layout info-layout">
      <nav class="ptoc" id="cjToc"><b>이 페이지에서</b><a href="#steps">이용 순서</a><a href="#apply">간병인 등록 신청</a><a href="#guardian">보호자이신가요?</a></nav>
      <div class="pmain mypage">
        <div id="cjGuide">
          <h2 class="section-title" id="steps">이용 순서</h2>
          <p class="sec-sub">등록 신청 → 관리자 확인 → 간병 일감 보기·지원 순서예요.</p>
          <ol class="plain-list">
            <li><b>등록 신청</b> 기본 정보, 일할 수 있는 지역·근무 형태, 경력과 자격을 적고 자격증 또는 신분 확인 서류를 올려요. 로그인이 필요하고, 처음 로그인하면 자동으로 가입돼요.</li>
            <li><b>관리자 확인</b> 관리자가 자격증·서류를 확인한 뒤 이메일로 결과를 알려 드려요.</li>
            <li><b>간병 일감 보기·지원</b> 승인되면 이 페이지에서 간병 일감을 보고 지원할 수 있어요. 제시 금액(하루 또는 시간당)과 보호자에게 남길 말을 적어요.</li>
            <li><b>보호자가 선택하면 연락</b> 보호자가 선택하면 메일로 알려 드려요. 먼저 연락해서 일정·금액·지급 방법을 확인해 주세요.</li>
          </ol>
          <div class="info-box warn"><b>알아 두세요.</b> 간병 계약과 금액 지급은 보호자와 직접 하며, 보호자 정보는 간병 목적으로만 써요. 내 연락처는 보호자가 선택했을 때만 보이고, 보호자에게 이름은 일부만(예: 김○○) 보여요. 자세한 내용은 <a href="care-terms.html">간병 서비스 이용약관</a>을 확인해 주세요.</div>
        </div>
        <h2 class="section-title" id="apply">간병인 등록 신청</h2>
        <div id="box"></div>
        <div class="side-band" id="guardian"><div><b>보호자이신가요?</b><span>관리자가 확인한 간병인들이 금액을 제시하며 지원해요.</span></div><a class="btn btn-outline" href="caregiving.html">간병 요청하기 →</a></div>
      </div>
    </div>`;
  const box = $("#box");
  if (!SH.authEnabled()) { box.innerHTML = `<p class="form-error">지금은 이용할 수 없어요.</p>`; return; }
  const me = await SH.currentUser();
  SH.onAuthChange((u) => { if ((u?.id || null) !== (me?.id || null)) location.reload(); });
  if (!me) return Inquiry.loginBox(box, "<b>간병인으로 등록하려면 로그인해 주세요.</b><br><span class=\"small\">등록 신청 → 관리자 확인 → 간병 일감 보기·지원 순서예요.</span>");

  const c = SH.sb();
  const { data: cg, error } = await c.from("caregivers").select("*").eq("user_id", me.id).maybeSingle();
  if (error) { box.innerHTML = `<p class="form-error">${esc(Care.fail(error, "불러오지 못했어요"))}</p>`; return; }

  if (!cg || cg.status === "rejected") return renderApply(cg);
  if (cg.status === "pending") {
    box.innerHTML = `<div class="login-box"><p><span class="badge-warn">심사 중</span> <b>간병인 등록 신청을 확인하고 있어요.</b></p>
      <p class="small">관리자가 자격증·서류를 확인한 뒤 ${esc(cg.email)}(으)로 결과를 알려 드려요. 승인되면 이 페이지에서 간병 일감을 보고 지원할 수 있어요.</p></div>`;
    return;
  }
  if (cg.status === "suspended") {
    box.innerHTML = `<div class="login-box"><p><b>간병인 활동이 정지됐어요.</b></p>${cg.admin_note ? `<p class="small">사유: ${esc(cg.admin_note)}</p>` : ""}
      <p class="small">문의: <a href="mailto:brainmedi1@gmail.com">brainmedi1@gmail.com</a></p></div>`;
    return;
  }
  let jobRegion = null; // 간병 일감 지역 필터 (처음엔 내 첫 지역)
  // 승인된 간병인은 안내 대신 일감 화면만
  $("#cjGuide").hidden = true; $("#cjToc").hidden = true; $("#cjCta").hidden = true;
  $("#apply").textContent = "간병 일감";
  renderApproved();

  // ---------- 등록 신청 ----------
  function renderApply(prev) {
    const BUCKET = "caregiver-docs", MAX_MB = 10;
    const p = prev || {};
    const thisYear = new Date().getFullYear();
    box.innerHTML = `
      ${prev?.status === "rejected" ? `<div class="login-box"><p><b>지난 신청이 승인되지 않았어요.</b></p>${prev.admin_note ? `<p class="small">사유: ${esc(prev.admin_note)}</p>` : ""}<p class="small">내용을 고쳐 다시 신청해 주세요.</p></div>` : `
      <p class="muted">간병인으로 등록하면 보호자가 올린 간병 요청을 보고 금액을 제시하며 지원할 수 있어요. 관리자가 자격증·서류를 확인한 뒤 승인해요.</p>`}
      <form class="fac-form care-form" id="cgForm" novalidate>
        <fieldset>
          <legend>1. 기본 정보</legend>
          <label>이름<input name="name" required maxlength="20" autocomplete="name" value="${esc(p.name || "")}" /></label>
          <p class="pick-label">성별</p>${picks("gender", [["여", "여성"], ["남", "남성"]], [p.gender || ""], "radio")}
          <label>태어난 해<input name="birth_year" type="number" inputmode="numeric" min="1930" max="${thisYear - 18}" required placeholder="예: 1968" value="${esc(p.birth_year || "")}" /></label>
          <label>연락처 <span class="muted small">(보호자가 선택했을 때만 보여요)</span><input name="phone" required maxlength="20" inputmode="tel" autocomplete="tel" placeholder="예: 010-1234-5678" value="${esc(p.phone || "")}" /></label>
          <label>이메일 <span class="muted small">(심사 결과·선택 알림)</span><input name="email" type="email" required maxlength="200" value="${esc(p.email || me.email || "")}" /></label>
        </fieldset>
        ${profileFields(p)}
        <fieldset>
          <legend>4. 자격 확인</legend>
          <p class="pick-label">가진 자격증</p>${picks("licenses", Care.LICENSES, p.licenses || [])}
          <label>자격증 또는 신분 확인 서류 <span class="muted small">(사진·PDF, ${MAX_MB}MB까지 · 관리자만 볼 수 있어요)</span>
            <input name="doc" type="file" required accept="image/jpeg,image/png,image/webp,application/pdf" /></label>
          <p class="muted small">자격증이 없으면 신분증 사본(주민등록번호 뒷자리는 가려 주세요)과 경력을 확인할 수 있는 서류를 올려 주세요.</p>
        </fieldset>
        <fieldset>
          <legend>5. 동의 (모두 필수)</legend>
          <label class="check"><input type="checkbox" name="agreeTruth" /><span><b>[필수] 사실 확인 및 책임</b><br>
            신청서와 제출 서류가 모두 사실임을 확인합니다. 허위 정보·서류로 생기는 민사·형사상 책임은 본인에게 있으며, 이로 인해 브레인메디(모쉼)나 보호자 등 제3자에게 생긴 손해를 배상할 것에 동의합니다.</span></label>
          <label class="check"><input type="checkbox" name="agreeTerms" /><span><b>[필수] <a href="care-terms.html" target="_blank" rel="noopener">간병 서비스 이용약관</a> 동의</b><br>
            간병 계약과 금액 지급은 보호자와 직접 하며, 보호자 정보는 간병 목적으로만 쓴다는 내용을 포함합니다.</span></label>
          <label class="check"><input type="checkbox" name="agreePrivacy" /><span><b>[필수] 개인정보 수집·이용 동의</b><br>
            항목: 이름, 성별, 태어난 해, 연락처, 이메일, 지역, 경력, 자격, 소개, 자격증·신분 확인 서류 /
            목적: 간병인 확인·등록, 보호자 연결, 알림 메일(새 간병 일감 포함), 분쟁 대응 / 공개: 지원한 요청의 보호자에게 이름 일부·성별·나이대·경력·자격·소개·받은 후기 (연락처는 선택한 보호자에게만) /
            보유: 회원 탈퇴 시까지 (반려된 신청은 반려 후 1년). 동의하지 않을 수 있지만, 이 경우 간병인 등록을 할 수 없어요.</span></label>
        </fieldset>
        <p class="form-error" id="cgError" hidden></p>
        <button class="btn btn-primary btn-lg" type="submit" id="cgBtn">간병인 등록 신청</button>
      </form>`;

    $("#cgForm").onsubmit = async (e) => {
      e.preventDefault();
      const form = e.target, err = $("#cgError"), btn = $("#cgBtn");
      const failMsg = (m) => { err.textContent = m; err.hidden = false; err.scrollIntoView({ block: "center" }); };
      err.hidden = true;
      const v = (k) => form[k].value.trim();
      const file = form.doc.files[0];
      if (!v("name")) return failMsg("이름을 적어 주세요");
      if (!form.gender.value) return failMsg("성별을 골라 주세요");
      const by = Number(v("birth_year"));
      if (!(by >= 1930 && by <= thisYear - 18)) return failMsg("태어난 해를 4자리로 적어 주세요 (예: 1968)");
      if (!v("phone")) return failMsg("연락처를 적어 주세요");
      if (!v("email")) return failMsg("이메일을 적어 주세요");
      const regions = picked(form, "regions"), work = picked(form, "work_types");
      if (!regions.length) return failMsg("일할 수 있는 지역을 골라 주세요");
      if (!work.length) return failMsg("가능한 근무 형태를 골라 주세요");
      if (!file) return failMsg("자격증 또는 신분 확인 서류를 첨부해 주세요");
      if (!/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(file.type)) return failMsg("사진(JPG·PNG) 또는 PDF 파일만 올릴 수 있어요");
      if (file.size > MAX_MB * 1024 * 1024) return failMsg(`파일이 너무 커요 (${MAX_MB}MB까지)`);
      if (!form.agreeTruth.checked || !form.agreeTerms.checked || !form.agreePrivacy.checked) return failMsg("필수 동의 3가지에 모두 체크해 주세요");

      btn.disabled = true; btn.textContent = "올리는 중…";
      const ext = file.type === "application/pdf" ? "pdf" : file.type.split("/")[1].replace("jpeg", "jpg");
      const path = `${me.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      try {
        const up = await c.storage.from(BUCKET).upload(path, file, { contentType: file.type });
        if (up.error) throw new Error(/bucket|not found/i.test(up.error.message) ? "간병인 등록을 준비하고 있어요. 잠시 후 다시 시도해 주세요" : "서류를 올리지 못했어요. 다시 시도해 주세요");
        btn.textContent = "신청하는 중…";
        const { error } = await c.rpc("caregiver_apply", {
          p_name: v("name"), p_gender: form.gender.value, p_birth_year: by, p_phone: v("phone"), p_email: v("email"),
          p_regions: regions, p_career_years: Number(v("career_years")) || 0, p_licenses: picked(form, "licenses"),
          p_skills: picked(form, "skills"), p_work_types: work, p_intro: v("intro"), p_doc_path: path, p_terms_version: Care.TERMS_VERSION,
        });
        if (error) { await c.storage.from(BUCKET).remove([path]); throw new Error(Care.fail(error, "신청하지 못했어요")); }
        if (prev?.doc_path && prev.doc_path !== path) await c.storage.from(BUCKET).remove([prev.doc_path]); // 예전 서류는 지워요
        box.innerHTML = `<div class="login-box"><p class="save-ok">✅ 간병인 등록을 신청했어요.</p>
          <p>관리자가 서류를 확인한 뒤 <b>${esc(v("email"))}</b>(으)로 결과를 알려 드려요.</p></div>`;
        window.scrollTo({ top: 0 });
      } catch (ex) {
        failMsg(ex.message);
        btn.disabled = false; btn.textContent = "간병인 등록 신청";
      }
    };
  }

  // 지역·근무 형태·경력·잘하는 돌봄·소개 (신청·내 정보 수정 공통)
  function profileFields(p) {
    return `
        <fieldset>
          <legend>2. 일할 수 있는 곳</legend>
          <p class="pick-label">지역 <span class="muted small">(여러 개 고를 수 있어요)</span></p>${picks("regions", Care.REGIONS, p.regions || [])}
          <p class="pick-label">근무 형태</p>${picks("work_types", Object.entries(Care.WORK), p.work_types || [])}
        </fieldset>
        <fieldset>
          <legend>3. 경력과 소개</legend>
          <label>간병 경력 (년)<input name="career_years" type="number" inputmode="numeric" min="0" max="60" value="${esc(p.career_years ?? 0)}" /></label>
          <p class="pick-label">잘하는 돌봄 <span class="muted small">(선택)</span></p>${picks("skills", Care.SKILLS, p.skills || [])}
          <label>자기소개 <span class="muted small">(선택 · 보호자에게 보여요. 연락처는 적지 마세요)</span><textarea name="intro" rows="4" maxlength="1000" placeholder="예: 대학병원 간병 8년, 치매 어르신 돌봄 경험 많아요">${esc(p.intro || "")}</textarea></label>
        </fieldset>`;
  }

  // ---------- 승인된 간병인 ----------
  function renderApproved() {
    const tabs = [["jobs", "간병 일감"], ["mine", "내 지원"], ["profile", "내 정보"]];
    box.innerHTML = `
      <div class="my-head"><span><b>${esc(cg.name)}</b>님 <span class="badge-ok">간병인</span></span></div>
      <div class="tabs my-tabs" role="tablist">${tabs.map(([k, l]) => `<button class="tab" type="button" data-tab="${k}">${l}</button>`).join("")}</div>
      ${tabs.map(([k]) => `<section class="my-panel" id="panel-${k}" hidden></section>`).join("")}`;
    const loaders = { jobs: loadJobs, mine: loadMine, profile: loadProfile };
    const show = (key) => {
      if (!loaders[key]) key = "jobs";
      box.querySelectorAll("[data-tab]").forEach((b) => b.classList.toggle("active", b.dataset.tab === key));
      box.querySelectorAll(".my-panel").forEach((p) => { p.hidden = p.id !== `panel-${key}`; });
      history.replaceState(null, "", `#${key}`);
      loaders[key]($(`#panel-${key}`));
    };
    box.querySelector(".my-tabs").onclick = (e) => { const b = e.target.closest("[data-tab]"); if (b) show(b.dataset.tab); };
    show(location.hash.slice(1));
  }

  async function loadJobs(el) {
    if (jobRegion == null) jobRegion = cg.regions[0] || "";
    el.innerHTML = `
      <div class="admin-search">
        <select id="jobRegion"><option value="">전체 지역</option>${Care.REGIONS.map((r) => `<option${r === jobRegion ? " selected" : ""}>${r}</option>`).join("")}</select>
      </div>
      <div id="jobList"><p class="muted">불러오는 중…</p></div>`;
    $("#jobRegion").onchange = (e) => { jobRegion = e.target.value; loadJobs(el); };
    const { data, error } = await c.rpc("care_jobs", { p_region: jobRegion || null });
    const list = $("#jobList");
    if (error) { list.innerHTML = `<p class="form-error">${esc(Care.fail(error, "불러오지 못했어요"))}</p>`; return; }
    list.innerHTML = data.length ? data.map((r) => `
      <div class="review care-card">
        <div class="review-head"><b>${esc(r.region)} ${esc(r.district || "")}</b> · ${esc(L.care[r.care_type])}
          ${r.my_status ? `<span class="badge-ok">${esc(L.proposal[r.my_status] || "")}</span>` : ""}
          <span class="muted small">지원 ${r.proposals}명</span></div>
        ${Care.requestTable(r)}
        ${r.my_status === "accepted" ? "" : `
        <form class="reply-form" data-propose="${r.id}">
          <label>제시 금액 (${rateLabel(r.care_type)}, 원)<input name="rate" type="number" inputmode="numeric" min="1000" step="1000" required placeholder="${r.budget ? `희망 ${r.budget}` : "예: 150000"}" /></label>
          <textarea name="message" rows="2" maxlength="500" placeholder="보호자에게 남길 말 (경험, 가능한 일정 등 · 연락처는 적지 마세요)"></textarea>
          <p class="form-error" hidden></p>
          <button class="btn btn-primary" type="submit">${r.my_status === "sent" ? "금액·메시지 고치기" : "지원하기"}</button>
        </form>`}
      </div>`).join("") : `<div class="empty-box"><p>${jobRegion ? `${esc(jobRegion)}에 ` : ""}지금 지원할 수 있는 간병 요청이 없어요.</p></div>`;
    list.onsubmit = async (e) => {
      const f = e.target.closest("[data-propose]");
      if (!f) return;
      e.preventDefault();
      const er = f.querySelector(".form-error"), btn = f.querySelector("button");
      const rate = Number(f.rate.value);
      if (!(rate >= 1000)) { er.textContent = "금액을 적어 주세요"; er.hidden = false; return; }
      btn.disabled = true;
      const { error } = await c.rpc("care_propose", { p_request_id: Number(f.dataset.propose), p_rate: rate, p_message: f.message.value.trim() });
      if (error) { er.textContent = Care.fail(error, "지원하지 못했어요"); er.hidden = false; btn.disabled = false; return; }
      f.outerHTML = `<p class="save-ok">✅ 지원했어요. 보호자가 선택하면 메일로 알려 드려요.</p>`;
    };
  }

  async function loadMine(el) {
    el.innerHTML = `<p class="muted">불러오는 중…</p>`;
    const { data, error } = await c.rpc("care_my_proposals");
    if (error) { el.innerHTML = `<p class="form-error">${esc(Care.fail(error, "불러오지 못했어요"))}</p>`; return; }
    el.innerHTML = data.length ? data.map((x) => {
      const r = { ...x, status: x.request_status };
      const contact = x.proposal_status === "accepted" ? { name: x.contact_name, phone: x.contact_phone } : null;
      return `
      <div class="review care-card">
        <div class="review-head"><span class="${x.proposal_status === "accepted" ? "badge-ok" : "badge-warn"}">${esc(L.proposal[x.proposal_status])}</span>
          <b>${esc(x.region)} ${esc(x.district || "")}</b> · ${esc(L.care[x.care_type])}
          <span class="muted small">제시 ${rateLabel(x.care_type)} ${won(x.rate)}</span></div>
        ${x.proposal_status === "accepted" ? `<p class="save-ok small">보호자가 선택했어요. 먼저 연락해서 일정·금액·지급 방법을 확인해 주세요.</p>` : ""}
        ${Care.requestTable(r, { contact })}
        ${x.proposal_status === "sent" ? `<button class="btn-link danger" type="button" data-withdraw="${x.proposal_id}">지원 취소</button>` : ""}
      </div>`;
    }).join("") : `<div class="empty-box"><p>아직 지원한 간병이 없어요. [간병 일감]에서 지원해 보세요.</p></div>`;
    el.onclick = async (e) => {
      const b = e.target.closest("[data-withdraw]");
      if (!b || !confirm("이 지원을 취소할까요?")) return;
      const { error } = await c.rpc("care_withdraw", { p_proposal_id: Number(b.dataset.withdraw) });
      if (error) return alert(Care.fail(error, "취소하지 못했어요"));
      loadMine(el);
    };
  }

  function loadProfile(el) {
    el.innerHTML = `
      <table class="info-table">
        <tr><th>이름</th><td>${esc(cg.name)} <span class="muted small">(보호자에게는 ${esc(cg.name.slice(0, 1))}○○ 로 보여요)</span></td></tr>
        <tr><th>성별·나이</th><td>${cg.gender === "여" ? "여성" : "남성"} · ${esc(cg.birth_year)}년생</td></tr>
        <tr><th>자격</th><td>${cg.licenses.length ? cg.licenses.map(esc).join(", ") : "없음"}</td></tr>
      </table>
      <p class="muted small">이름·성별·나이·자격을 바꾸려면 brainmedi1@gmail.com으로 알려 주세요.</p>
      <form class="fac-form care-form" id="profForm" novalidate>
        <fieldset>
          <legend>1. 연락처</legend>
          <label>연락처<input name="phone" required maxlength="20" inputmode="tel" value="${esc(cg.phone)}" /></label>
          <label>이메일<input name="email" type="email" required maxlength="200" value="${esc(cg.email)}" /></label>
          <label class="check"><input type="checkbox" name="notify_jobs"${cg.notify_jobs === false ? "" : " checked"} /><span><b>새 간병 일감 메일 받기</b><br>
            <span class="muted small">내 지역·근무 형태에 맞는 간병 요청이 올라오면 이 이메일로 알려 드려요.</span></span></label>
        </fieldset>
        ${profileFields(cg)}
        <p class="form-error" id="profError" hidden></p>
        <p class="save-ok" id="profOk" hidden></p>
        <button class="btn btn-primary btn-lg" type="submit">저장</button>
      </form>
      <h2 class="care-sub">받은 간병 후기</h2>
      <p class="muted small">간병을 마친 보호자가 남긴 후기예요. 내가 지원한 요청의 보호자에게 평점과 함께 보여요.</p>
      <div id="myReviews"><p class="muted">불러오는 중…</p></div>`;
    c.from("care_reviews").select("rating, body, created_at, hidden").eq("caregiver_id", me.id).order("created_at", { ascending: false }).then(({ data, error }) => {
      $("#myReviews").innerHTML = error ? `<p class="muted small">후기를 불러오지 못했어요.</p>` : Care.reviewList(data || []);
    });
    $("#profForm").onsubmit = async (e) => {
      e.preventDefault();
      const f = e.target, er = $("#profError");
      er.hidden = true; $("#profOk").hidden = true;
      const { error } = await c.rpc("caregiver_update", {
        p_phone: f.phone.value.trim(), p_email: f.email.value.trim(), p_regions: picked(f, "regions"),
        p_career_years: Number(f.career_years.value) || 0, p_skills: picked(f, "skills"), p_work_types: picked(f, "work_types"), p_intro: f.intro.value.trim(),
        p_notify_jobs: f.notify_jobs.checked,
      });
      if (error) { er.textContent = Care.fail(error, "저장하지 못했어요"); er.hidden = false; return; }
      Object.assign(cg, { phone: f.phone.value.trim(), email: f.email.value.trim(), regions: picked(f, "regions"), skills: picked(f, "skills"),
        work_types: picked(f, "work_types"), career_years: Number(f.career_years.value) || 0, intro: f.intro.value.trim(), notify_jobs: f.notify_jobs.checked });
      $("#profOk").textContent = "✅ 저장했어요."; $("#profOk").hidden = false;
    };
  }
})();
