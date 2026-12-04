// 시설 담당자 신청: 시설 선택 → 신청자 정보 → 사업자등록증 첨부 → 약관·책임·개인정보 동의 → 관리자 심사
// (supabase/07-manager-applications.sql, 약관: partner-terms.html)
window.PartnerApply = (() => {
  const { $, esc, TYPES } = SH;
  const TERMS_VERSION = "2026-12-04";
  const BUCKET = "manager-docs";
  const MAX_MB = 10;
  const STATUS = {
    pending: `<span class="badge-warn">심사 중</span>`,
    approved: `<span class="badge-ok">승인</span>`,
    rejected: `<span class="badge-warn">반려</span>`,
  };
  const dt = (s) => (s ? new Date(s).toLocaleDateString("ko-KR") : "");

  async function myApplications(me) {
    const { data, error } = await SH.sb().from("manager_applications").select("*").eq("user_id", me.id).order("created_at", { ascending: false });
    if (error) return [];
    return data;
  }

  // 내 신청 내역
  function historyHtml(apps) {
    if (!apps.length) return "";
    return `<h2 class="section-title">내 신청 내역</h2>` + apps.map((a) => `
      <div class="review">
        <div class="review-head">${STATUS[a.status] || ""} <b>${esc(a.facility_name || a.facility_id)}</b> <span class="muted small">${dt(a.created_at)} 신청</span></div>
        ${a.status === "pending" ? `<p class="muted small">관리자가 서류를 확인하고 있어요. 결과는 ${esc(a.email)}(으)로 메일을 보내 드려요.</p>` : ""}
        ${a.status === "rejected" && a.admin_note ? `<p class="small">반려 사유: ${esc(a.admin_note)}</p>` : ""}
      </div>`).join("");
  }

  // 신청서. opts.title: 제목
  async function render(el, me, opts = {}) {
    el.innerHTML = `
      <form class="fac-form apply-form" id="applyForm" novalidate>
        <fieldset>
          <legend>${esc(opts.title || "시설 담당자 신청")}</legend>
          <p class="muted small">시설의 대표자 또는 대표자에게 권한을 받은 직원만 신청할 수 있어요. 관리자가 사업자등록증을 확인한 뒤 승인하면,
            시설 담당자 페이지에서 고객 문의를 확인하고 답변할 수 있어요.</p>
        </fieldset>

        <fieldset>
          <legend>1. 담당할 시설</legend>
          <div class="admin-search">
            <select id="apType">${Object.entries(TYPES).map(([k, t]) => `<option value="${k}">${t.label}</option>`).join("")}</select>
            <select id="apRegion"></select>
          </div>
          <div class="admin-search">
            <input id="apQ" placeholder="시설 이름으로 찾기" />
            <button class="btn btn-outline" type="button" id="apFind">찾기</button>
          </div>
          <div id="apResults"></div>
          <p class="apply-picked" id="apPicked" hidden></p>
        </fieldset>

        <fieldset>
          <legend>2. 신청자 정보</legend>
          <label>이름<input name="name" required maxlength="30" autocomplete="name" /></label>
          <label>직책<input name="position" required maxlength="30" placeholder="예: 원장, 사무국장, 상담 실장" /></label>
          <label>연락처<input name="phone" required maxlength="20" inputmode="tel" autocomplete="tel" placeholder="예: 010-1234-5678" /></label>
          <label>이메일 <span class="muted small">(심사 결과·고객 문의 알림을 받을 주소)</span><input name="email" type="email" required maxlength="200" autocomplete="email" value="${esc(me.email || "")}" /></label>
        </fieldset>

        <fieldset>
          <legend>3. 사업자 확인</legend>
          <label>사업자등록번호<input name="bizNo" required maxlength="12" inputmode="numeric" placeholder="예: 123-45-67890" /></label>
          <label>사업자등록증 첨부 <span class="muted small">(사진 또는 PDF, ${MAX_MB}MB까지 · 관리자만 볼 수 있어요)</span>
            <input name="doc" type="file" required accept="image/jpeg,image/png,image/webp,application/pdf" /></label>
          <label>남길 말 <span class="muted small">(선택: 직원이라면 대표자 위임 사실 등)</span><textarea name="message" rows="3" maxlength="1000"></textarea></label>
        </fieldset>

        <fieldset>
          <legend>4. 동의 (모두 필수)</legend>
          <label class="check"><input type="checkbox" name="agreeTruth" /><span><b>[필수] 사실 확인 및 책임</b><br>
            본인은 위 시설의 대표자 또는 대표자로부터 권한을 위임받은 사람이며, 신청서와 제출 서류가 모두 사실임을 확인합니다.
            허위 신청, 권한 없는 신청, 허위·과장 정보 제공으로 생기는 <b>모든 민사·형사상 책임은 본인에게 있으며</b>,
            이로 인해 브레인메디(시니어 케어)나 제3자에게 생긴 손해를 배상할 것에 동의합니다.</span></label>
          <label class="check"><input type="checkbox" name="agreeTerms" /><span><b>[필수] <a href="partner-terms.html" target="_blank" rel="noopener">시설 담당자 약관</a> 동의</b><br>
            고객 정보는 문의 답변 목적으로만 쓰고, 브레인메디는 담당자가 제공한 정보의 정확성을 보증하지 않으며 회사의 고의·중대한 과실이 없는 한 그로 인한 손해에 책임지지 않는다는 내용을 포함합니다.</span></label>
          <label class="check"><input type="checkbox" name="agreePrivacy" /><span><b>[필수] 개인정보 수집·이용 동의</b><br>
            항목: 이름, 직책, 연락처, 이메일, 사업자등록번호, 사업자등록증 사본, 남길 말 /
            목적: 본인·권한 확인, 담당자 지정·관리, 알림 메일, 분쟁 대응 /
            보유: 반려 후 1년, 승인된 경우 담당 해제 후 1년 (회원 탈퇴 시 바로 파기). 동의하지 않을 수 있지만, 이 경우 담당자 신청을 할 수 없어요.</span></label>
        </fieldset>

        <p class="form-error" id="applyError" hidden></p>
        <button class="btn btn-primary btn-lg" type="submit" id="applyBtn">신청하기</button>
        ${opts.onCancel ? `<button class="btn btn-ghost" type="button" id="applyCancel">취소</button>` : ""}
      </form>`;

    let picked = null;
    const fillRegions = async () => {
      const type = $("#apType").value;
      const regions = await SH.regionsFor(type);
      $("#apRegion").innerHTML = (type === "silver" ? `<option value="">전국</option>` : `<option value="">시·도 선택</option>`) +
        regions.map((r) => `<option>${esc(r)}</option>`).join("");
      $("#apResults").innerHTML = "";
    };
    const find = async () => {
      const type = $("#apType").value, region = $("#apRegion").value, q = $("#apQ").value.trim();
      const out = $("#apResults");
      if (type !== "silver" && !region) { out.innerHTML = `<p class="muted small">시·도를 먼저 골라 주세요.</p>`; return; }
      if (!q) { out.innerHTML = `<p class="muted small">시설 이름을 입력해 주세요.</p>`; return; }
      out.innerHTML = `<p class="muted small">찾는 중…</p>`;
      const list = (await SH.facilitiesFor(type, region)).filter((f) => f.name.includes(q) || (f.address || "").includes(q)).slice(0, 20);
      out.innerHTML = list.length
        ? `<div class="fac-list">${list.map((f, i) => `<button class="fac-item" type="button" data-ap="${i}"><b>${esc(f.name)}</b> <span class="muted small">${esc(f.address || `${f.region} ${f.district || ""}`)}</span></button>`).join("")}</div>`
        : `<p class="muted small">찾는 시설이 없어요. 이름을 다르게 입력해 보세요.</p>`;
      out.onclick = (e) => {
        const b = e.target.closest("[data-ap]");
        if (!b) return;
        picked = list[Number(b.dataset.ap)];
        out.innerHTML = "";
        const p = $("#apPicked");
        p.innerHTML = `✅ 선택한 시설: <b>${esc(picked.name)}</b> <span class="muted small">${esc(TYPES[picked.type].label)} · ${esc(picked.address || picked.region)}</span>`;
        p.hidden = false;
      };
    };
    $("#apType").onchange = fillRegions;
    $("#apFind").onclick = find;
    $("#apQ").onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); find(); } };
    if (opts.onCancel) $("#applyCancel").onclick = opts.onCancel;
    await fillRegions();

    $("#applyForm").onsubmit = async (e) => {
      e.preventDefault();
      const form = e.target, err = $("#applyError"), btn = $("#applyBtn");
      const fail = (msg) => { err.textContent = msg; err.hidden = false; err.scrollIntoView({ block: "center" }); };
      err.hidden = true;
      const file = form.doc.files[0];
      const biz = form.bizNo.value.replace(/[^0-9]/g, "");
      if (!picked) return fail("담당할 시설을 찾아서 골라 주세요");
      for (const [k, label] of [["name", "이름"], ["position", "직책"], ["phone", "연락처"], ["email", "이메일"]]) {
        if (!form[k].value.trim()) return fail(`${label}을(를) 적어 주세요`);
      }
      if (biz.length !== 10) return fail("사업자등록번호 10자리를 적어 주세요");
      if (!file) return fail("사업자등록증을 첨부해 주세요");
      if (!/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(file.type)) return fail("사업자등록증은 사진(JPG·PNG) 또는 PDF 파일만 올릴 수 있어요");
      if (file.size > MAX_MB * 1024 * 1024) return fail(`파일이 너무 커요 (${MAX_MB}MB까지)`);
      if (!form.agreeTruth.checked || !form.agreeTerms.checked || !form.agreePrivacy.checked) return fail("필수 동의 3가지에 모두 체크해 주세요");

      btn.disabled = true; btn.textContent = "올리는 중…";
      const c = SH.sb();
      const ext = file.type === "application/pdf" ? "pdf" : file.type.split("/")[1].replace("jpeg", "jpg");
      const path = `${me.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      try {
        const up = await c.storage.from(BUCKET).upload(path, file, { contentType: file.type });
        if (up.error) throw new Error(/bucket|not found/i.test(up.error.message) ? "신청 기능을 준비하고 있어요. 잠시 후 다시 시도해 주세요" : "사업자등록증을 올리지 못했어요. 다시 시도해 주세요");
        btn.textContent = "신청하는 중…";
        const { error } = await c.rpc("manager_apply", {
          p_facility_id: picked.id, p_facility_name: picked.name.slice(0, 100), p_facility_type: picked.type, p_region: (picked.region || "").slice(0, 10),
          p_name: form.name.value.trim(), p_position: form.position.value.trim(), p_phone: form.phone.value.trim(), p_email: form.email.value.trim(),
          p_biz_no: biz, p_doc_path: path, p_message: form.message.value.trim(), p_terms_version: TERMS_VERSION,
        });
        if (error) {
          await c.storage.from(BUCKET).remove([path]);
          throw new Error(Inquiry.fail(error, "신청하지 못했어요"));
        }
        el.innerHTML = `<div class="login-box"><p class="save-ok">✅ 신청했어요.</p>
          <p>관리자가 서류를 확인한 뒤 <b>${esc(form.email.value.trim())}</b>(으)로 결과를 알려 드려요. 승인되면 마이페이지에서 고객 문의에 답변하고 시설 정보를 고칠 수 있어요.</p>
          <a class="btn btn-outline" href="mypage.html#partner">확인</a></div>`;
        el.scrollIntoView({ block: "start" });
      } catch (ex) {
        fail(ex.message);
        btn.disabled = false; btn.textContent = "신청하기";
      }
    };
  }

  return { render, myApplications, historyHtml, TERMS_VERSION };
})();
