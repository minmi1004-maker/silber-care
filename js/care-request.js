// 간병 요청하기 (보호자): 장소·기간·형태·환자 상태·연락처 → care_request_create
// ?id=번호 로 열면 내 요청 고치기 (간병인을 찾는 중일 때만) → care_request_update
(async () => {
  const { $, esc } = SH;
  const { L, picks, picked } = Care;
  SH.renderChrome("caregiving");
  const main = $("#page");
  main.innerHTML = `<section class="page-head"><div class="container">
      <p class="crumb"><a href="index.html">홈</a> › <a href="caregiving.html">간호·간병</a> › 간병 요청하기</p>
      <p class="kick">간호·간병</p>
      <h1>간병 요청하기</h1>
      <p class="page-intro">간병 장소·기간·환자 상태를 적어 주시면, 관리자가 확인한 간병인들이 금액을 제시하며 지원해요.<br>지원한 간병인을 비교해 한 명을 고르면 서로 연락처가 보여요.</p>
    </div></section>
    <div class="container section cr-wrap"><div id="box"></div></div>`;
  const box = $("#box");
  if (!SH.authEnabled()) { box.innerHTML = `<p class="form-error">지금은 간병 요청을 할 수 없어요.</p>`; return; }
  const me = await SH.currentUser();
  SH.onAuthChange((u) => { if ((u?.id || null) !== (me?.id || null)) location.reload(); });
  if (!me) return Inquiry.loginBox(box, "<b>간병을 요청하려면 로그인해 주세요.</b>");

  // 고치기 모드
  const editId = Number(new URLSearchParams(location.search).get("id")) || null;
  let old = null;
  if (editId) {
    $("h1").textContent = "간병 요청 고치기";
    main.querySelector(".crumb").lastChild.textContent = " › 간병 요청 고치기";
    const { data, error } = await SH.sb().from("care_requests").select("*").eq("id", editId).eq("user_id", me.id).maybeSingle();
    if (error || !data || data.status !== "open") {
      box.innerHTML = `<div class="login-box"><p>${error ? esc(Care.fail(error, "불러오지 못했어요")) : "간병인을 찾는 중인 내 요청만 고칠 수 있어요."}</p>
        <a class="btn btn-primary" href="mypage.html#care">마이페이지로</a></div>`;
      return;
    }
    old = data;
  }

  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); // 한국 날짜
  const opts = (obj) => Object.entries(obj).map(([v, l]) => [v, l]);
  box.innerHTML = `
    <p class="note-box cr-note">환자 이름은 받지 않아요. 보호자 이름·연락처와 병원 이름은 <b>선택한 간병인에게만</b> 보여요.</p>
    <form class="fac-form care-form num-form" id="reqForm" novalidate>
      <fieldset>
        <legend>어디서 간병하나요?</legend>
        ${picks("place_type", opts(L.place), ["hospital"], "radio")}
        <div class="admin-search">
          <select name="region" required><option value="">시·도 선택</option>${Care.REGIONS.map((r) => `<option>${r}</option>`).join("")}</select>
          <input name="district" maxlength="30" placeholder="시·군·구 (예: 강남구)" />
        </div>
        <label>병원 이름 <span class="muted small">(선택 · 선택한 간병인에게만 보여요)</span><input name="place_name" maxlength="100" placeholder="예: ○○대학교병원 본관 7층" /></label>
      </fieldset>

      <fieldset>
        <legend>언제, 어떻게?</legend>
        ${picks("care_type", opts(L.care), ["24h"], "radio")}
        <label id="hoursRow" hidden>시간 <input name="hours" maxlength="60" placeholder="예: 평일 오전 9시 ~ 오후 6시" /></label>
        <div class="date-pair">
          <label>시작일<input type="date" name="start_date" required min="${today}" value="${today}" /></label>
          <label>종료일 <span class="muted small">(모르면 비워 두세요)</span><input type="date" name="end_date" min="${today}" /></label>
        </div>
      </fieldset>

      <fieldset>
        <legend>환자 상태</legend>
        <div class="admin-search">
          <select name="patient_gender" required><option value="">환자 성별</option><option value="여">여성</option><option value="남">남성</option></select>
          <input name="patient_age" type="number" inputmode="numeric" min="0" max="120" required placeholder="나이 (예: 82)" />
        </div>
        <p class="pick-label">거동</p>${picks("mobility", opts(L.mobility), ["walk"], "radio")}
        <p class="pick-label">치매</p>${picks("dementia", opts(L.dementia), ["none"], "radio")}
        <p class="pick-label">필요한 돌봄 <span class="muted small">(여러 개 고를 수 있어요)</span></p>${picks("needs", Care.NEEDS)}
        <label>진단명·상태 <span class="muted small">(선택)</span><textarea name="condition" rows="3" maxlength="500" placeholder="예: 고관절 수술 후 회복 중, 당뇨 있음"></textarea></label>
      </fieldset>

      <fieldset>
        <legend>원하는 간병인</legend>
        <p class="pick-label">간병인 성별</p>${picks("pref_gender", opts(L.pref), ["any"], "radio")}
        <label>희망 금액 <span class="muted small">(선택 · 24시간은 하루, 시간제는 시간당 · 원)</span><input name="budget" type="number" inputmode="numeric" min="0" step="1000" placeholder="예: 150000" /></label>
        <label>요청 사항 <span class="muted small">(선택)</span><textarea name="message" rows="3" maxlength="1000" placeholder="예: 식사 때 꼭 도와주세요. 교대 없이 일주일 가능한 분"></textarea></label>
      </fieldset>

      <fieldset>
        <legend>보호자 연락처</legend>
        <label>보호자 이름<input name="contact_name" required maxlength="20" autocomplete="name" value="${esc(SH.userLabel(me) === me.email ? "" : SH.userLabel(me))}" /></label>
        <label>연락처<input name="contact_phone" required maxlength="20" inputmode="tel" autocomplete="tel" placeholder="예: 010-1234-5678" /></label>
        <p class="muted small">간병인이 지원하면 로그인한 이메일(${esc(me.email || "없음")})로 알려 드려요.</p>
      </fieldset>

      <fieldset${old ? " hidden" : ""}>
        <legend>동의 (모두 필수)</legend>
        <label class="check"><input type="checkbox" name="agreeTerms" /><span><b>[필수] <a href="care-terms.html" target="_blank" rel="noopener">간병 서비스 이용약관</a> 동의</b><br>
          모쉼은 보호자와 간병인을 연결하는 곳이며, 간병 계약·금액 지급은 보호자와 간병인이 직접 한다는 내용을 포함합니다.</span></label>
        <label class="check"><input type="checkbox" name="agreeSensitive" /><span><b>[필수] 건강 정보(민감정보) 처리 동의</b><br>
          항목: 환자의 성별·나이·거동·치매 여부·필요한 돌봄·진단명·상태 / 목적: 간병인 연결 /
          제공: 승인된 간병인에게 공개(보호자 이름·연락처·병원 이름은 선택한 간병인에게만) / 보유: 요청 삭제 또는 회원 탈퇴 시까지.
          동의하지 않을 수 있지만, 이 경우 간병 요청을 할 수 없어요.</span></label>
      </fieldset>

      <p class="form-error" id="reqError" hidden></p>
      ${old ? `<p class="muted small">고친 내용은 이미 지원한 간병인에게도 바로 보여요. 금액·일정이 크게 바뀌면 지원한 간병인과 꼭 다시 확인해 주세요.</p>` : ""}
      <button class="btn btn-primary btn-lg" type="submit" id="reqBtn">${old ? "고친 내용 저장" : "간병 요청 올리기"}</button>
      ${old ? `<a class="btn btn-outline btn-lg" href="mypage.html#care">취소</a>` : ""}
    </form>`;

  const form = $("#reqForm");
  if (old) {
    for (const k of ["region", "district", "place_name", "hours", "start_date", "end_date", "patient_gender", "patient_age", "condition", "budget", "message", "contact_name", "contact_phone"]) {
      if (form[k]) form[k].value = old[k] ?? "";
    }
    form.start_date.min = ""; form.end_date.min = "";
    for (const k of ["place_type", "care_type", "mobility", "dementia", "pref_gender"]) form[k].value = old[k];
    form.querySelectorAll('[name="needs"]').forEach((x) => { x.checked = (old.needs || []).includes(x.value); });
  }
  const toggleHours = () => { $("#hoursRow").hidden = form.care_type.value !== "hourly"; };
  form.addEventListener("change", toggleHours);
  toggleHours();

  form.onsubmit = async (e) => {
    e.preventDefault();
    const err = $("#reqError"), btn = $("#reqBtn");
    const failMsg = (m) => { err.textContent = m; err.hidden = false; err.scrollIntoView({ block: "center" }); };
    err.hidden = true;
    const v = (k) => form[k].value.trim();
    if (!v("region")) return failMsg("시·도를 골라 주세요");
    if (!v("start_date")) return failMsg("시작일을 골라 주세요");
    if (v("end_date") && v("end_date") < v("start_date")) return failMsg("종료일이 시작일보다 빨라요");
    if (!v("patient_gender")) return failMsg("환자 성별을 골라 주세요");
    const age = Number(v("patient_age"));
    if (!v("patient_age") || !(age >= 0 && age <= 120)) return failMsg("환자 나이를 적어 주세요");
    if (!v("contact_name")) return failMsg("보호자 이름을 적어 주세요");
    if (!v("contact_phone")) return failMsg("연락처를 적어 주세요");
    if (!old && (!form.agreeTerms.checked || !form.agreeSensitive.checked)) return failMsg("필수 동의 2가지에 모두 체크해 주세요");

    const label = btn.textContent;
    btn.disabled = true; btn.textContent = old ? "저장하는 중…" : "올리는 중…";
    const args = {
      p_place_type: form.place_type.value, p_region: v("region"), p_district: v("district"), p_place_name: v("place_name"),
      p_care_type: form.care_type.value, p_hours: v("hours"), p_start_date: v("start_date"), p_end_date: v("end_date") || null,
      p_patient_gender: v("patient_gender"), p_patient_age: age, p_mobility: form.mobility.value, p_dementia: form.dementia.value,
      p_needs: picked(form, "needs"), p_condition: v("condition"), p_pref_gender: form.pref_gender.value,
      p_budget: v("budget") ? Number(v("budget")) : null, p_message: v("message"),
      p_contact_name: v("contact_name"), p_contact_phone: v("contact_phone"),
    };
    const { error } = old
      ? await SH.sb().rpc("care_request_update", { p_id: old.id, ...args })
      : await SH.sb().rpc("care_request_create", { ...args, p_terms_version: Care.TERMS_VERSION });
    if (error) { btn.disabled = false; btn.textContent = label; return failMsg(Care.fail(error, old ? "저장하지 못했어요" : "요청을 올리지 못했어요")); }
    if (old) { location.href = "mypage.html#care"; return; }
    box.innerHTML = `<div class="login-box"><p class="save-ok">✅ 간병 요청을 올렸어요.</p>
      <p>간병인이 지원하면 메일로 알려 드려요. 지원한 간병인은 <b>마이페이지 → 간병</b>에서 비교하고 선택할 수 있어요.</p>
      <a class="btn btn-primary" href="mypage.html#care">마이페이지에서 보기</a></div>`;
    window.scrollTo({ top: 0 });
  };
})();
