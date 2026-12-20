// 마이페이지: 로그인·로그아웃, 내 문의, 간병 요청, (시설 담당자) 받은 문의·시설 정보 수정, 담당자 신청, 내 정보
// 주소 뒤 #inquiries / #care / #alerts / #partner / #vacancy / #facility / #account 로 바로 그 탭을 열 수 있어요.
(async () => {
  const { $, esc } = SH;
  SH.renderChrome("mypage");
  const main = $("#page");
  if (!SH.authEnabled()) { main.innerHTML = `<p class="form-error">지금은 로그인 기능을 쓸 수 없어요.</p>`; return; }
  const TAB_KEY = "sh-mypage-tab";
  let me = await SH.currentUser();
  SH.onAuthChange((u) => { if ((u?.id || null) !== (me?.id || null)) location.reload(); });
  main.innerHTML = `<section class="page-head"><div class="container">
      <p class="crumb"><a href="index.html">홈</a> › 마이페이지</p><h1>마이페이지</h1>
      <p class="page-intro">내가 남긴 문의와 답변을 볼 수 있어요. 시설 담당자는 받은 문의에 답변하고 시설 정보를 고칠 수 있어요.</p>
    </div></section>
    <div class="container section mypage"><div id="box"></div></div>`;
  const box = $("#box");

  // ---------- 로그인 전 ----------
  if (!me) {
    // 로그인하고 돌아오면 주소의 #탭 이 사라져서, 잠깐 기억해 둬요
    if (location.hash) sessionStorage.setItem(TAB_KEY, location.hash.slice(1));
    return Inquiry.loginBox(box, `<b>로그인해 주세요.</b><br>
      <span class="small">카카오나 구글 계정으로 바로 로그인할 수 있어요.</span>`);
  }

  // ---------- 로그인 후 ----------
  const c = SH.sb();
  const [facs, adminRes] = await Promise.all([
    Partner.myFacilities(me).catch(() => []),
    c.rpc("is_admin").then((r) => r, () => ({ data: false })),
  ]);
  const isManager = facs.length > 0;
  const isAdmin = Boolean(adminRes?.data);

  const tabs = [
    ["inquiries", "내 문의"],
    ["care", "간병"],
    ["alerts", "빈자리 알림"],
    ...(isManager ? [["partner", "받은 문의"], ["vacancy", "빈자리"], ["facility", "시설 정보"]] : [["partner", "시설 담당자 신청"]]),
    ["account", "내 정보"],
  ];
  box.innerHTML = `
    <div class="my-head">
      <span class="my-av" aria-hidden="true">${esc((SH.userLabel(me) || "?").trim().charAt(0))}</span>
      <span class="my-who"><b>${esc(SH.userLabel(me))}</b>님${isManager ? ` <span class="badge-ok">시설 담당자</span>` : ""}${isAdmin ? ` <span class="badge-ok">관리자</span>` : ""}</span>
      <button class="btn btn-outline btn-sm" id="logoutBtn" type="button">로그아웃</button>
    </div>
    <div class="tabs my-tabs" role="tablist">
      ${tabs.map(([k, label]) => `<button class="tab" type="button" role="tab" data-tab="${k}">${label}</button>`).join("")}
    </div>
    ${tabs.map(([k]) => `<section class="my-panel" id="panel-${k}" hidden></section>`).join("")}`;
  $("#logoutBtn").onclick = async () => {
    if (window.AdminFacility?.isDirty() && !confirm("저장하지 않은 시설 정보가 있어요. 그래도 로그아웃할까요?")) return;
    await SH.logout();
  };

  const loaded = new Set();
  const loaders = {
    inquiries: loadMyInquiries,
    care: loadCare,
    partner: (el) => (isManager ? Partner.renderInbox(el, me, facs) : Partner.renderApply(el, me)),
    vacancy: loadVacancy,
    alerts: (el) => Vacancy.myAlerts(el),
    facility: (el) => AdminFacility.open(el, { c, facilities: facs, fail: (e, f) => Inquiry.fail(e, f), dt: Inquiry.dt }),
    account: loadAccount,
  };

  async function show(key, push = true) {
    if (!tabs.some(([k]) => k === key)) key = isManager ? "partner" : "inquiries";
    const leaving = box.querySelector(".tab.active")?.dataset.tab;
    if (leaving === "facility" && key !== "facility" && AdminFacility.isDirty()
      && !confirm("저장하지 않은 시설 정보가 있어요. 저장하지 않고 다른 탭으로 갈까요?")) return;
    box.querySelectorAll("[data-tab]").forEach((b) => {
      b.classList.toggle("active", b.dataset.tab === key);
      b.setAttribute("aria-selected", b.dataset.tab === key);
    });
    box.querySelectorAll(".my-panel").forEach((p) => { p.hidden = p.id !== `panel-${key}`; });
    if (push && location.hash !== `#${key}`) history.replaceState(null, "", `#${key}`);
    if (loaded.has(key)) return;
    loaded.add(key);
    const el = $(`#panel-${key}`);
    el.innerHTML = `<p class="muted">불러오는 중…</p>`;
    try { await loaders[key](el); }
    catch (e) { el.innerHTML = `<p class="form-error">${esc(e.message || "불러오지 못했어요")}</p>`; }
  }
  box.querySelector(".my-tabs").onclick = (e) => {
    const b = e.target.closest("[data-tab]");
    if (b) show(b.dataset.tab);
  };
  window.addEventListener("hashchange", () => show(location.hash.slice(1), false));

  // ---------- 빈자리 (시설 담당자, js/vacancy.js) ----------
  async function loadVacancy(el) {
    el.innerHTML = `
      <p class="muted small">입소 가능 여부와 대기 현황을 알려 주세요. 저장하면 시설 상세 화면과 검색 결과에 바로 보여요.
        바뀐 게 없으면 <b>[변동 없음]</b>만 눌러도 확인 날짜가 오늘로 바뀌어요.</p>
      ${"notify_vacancy" in (facs[0] || {}) ? `<label class="check small vac-remind"><input type="checkbox" id="vacRemind" ${facs.every((m) => m.notify_vacancy !== false) ? "checked" : ""} />
        <span>7일 넘게 확인하지 않으면 매주 월요일에 "빈자리 그대로인가요?" 메일 받기</span></label>` : ""}
      ${facs.map((m, i) => `<section class="vac-fac">
        <h2 class="section-title">${esc(m.facility_name || m.facility_id)} <span class="muted small">${esc(SH.TYPES[m.facility_type]?.label || "")}</span></h2>
        <div data-vac-ed="${i}"></div></section>`).join("")}`;
    el.querySelector("#vacRemind")?.addEventListener("change", async (e) => {
      const { error } = await c.rpc("manager_set_notify_vacancy", { p_on: e.target.checked });
      if (error) { alert(Inquiry.fail(error, "바꾸지 못했어요")); e.target.checked = !e.target.checked; return; }
      facs.forEach((m) => { m.notify_vacancy = e.target.checked; });
    });
    await Promise.all(facs.map((m, i) => Vacancy.editor(el.querySelector(`[data-vac-ed="${i}"]`), {
      c, fac: { id: m.facility_id, type: m.facility_type, name: m.facility_name, region: m.region }, fail: (e, f) => Inquiry.fail(e, f),
    })));
  }

  // ---------- 내 문의 ----------
  async function loadMyInquiries(el) {
    async function load(openId) {
      try {
        const list = await Inquiry.list({ userId: me.id, limit: 100 });
        el.innerHTML = list.length
          ? list.map((i) => Inquiry.card(i, "customer", { open: i.id === openId })).join("")
          : `<p class="muted">아직 남긴 문의가 없어요. 시설 화면의 <b>💬 문의하기</b> 버튼으로 문의할 수 있어요.</p>`;
      } catch (e) {
        el.innerHTML = `<p class="form-error">${esc(e.message)}</p>`;
      }
    }
    Inquiry.bindReplies(el, load);
    await load();
  }

  // ---------- 간병 (보호자: 내 간병 요청과 지원한 간병인) ----------
  async function loadCare(el) {
    const { L, won, rateLabel } = Care;
    const { data: cgRow } = await c.from("caregivers").select("status").eq("user_id", me.id).maybeSingle();
    const { data: reqs, error } = await c.from("care_requests").select("*").eq("user_id", me.id).order("created_at", { ascending: false }).limit(50);
    if (error) { el.innerHTML = `<p class="form-error">${esc(Care.fail(error, "불러오지 못했어요"))}</p>`; return; }
    const props = {};
    await Promise.all(reqs.filter((r) => r.status !== "cancelled").map(async (r) => {
      const { data } = await c.rpc("care_request_proposals", { p_request_id: r.id });
      props[r.id] = (data || []).filter((p) => r.status === "open" || p.status === "accepted");
    }));
    // 내가 남긴 간병 후기 (간병 완료된 요청)
    const reviews = {};
    if (reqs.some((r) => r.status === "done")) {
      const { data } = await c.from("care_reviews").select("request_id, rating, body, created_at, hidden").eq("user_id", me.id);
      (data || []).forEach((v) => { reviews[v.request_id] = v; });
    }
    const reviewForm = (r) => `
      <form class="reply-form" data-review="${r.id}">
        <p class="pick-label">이 간병인은 어땠나요?</p>
        ${Care.picks("rating", [[5, "★★★★★ 아주 좋아요"], [4, "★★★★ 좋아요"], [3, "★★★ 보통"], [2, "★★ 아쉬워요"], [1, "★ 별로예요"]], [], "radio")}
        <textarea name="body" rows="3" maxlength="500" placeholder="다른 보호자에게 도움이 되도록 간병 경험을 적어 주세요 (5자 이상 · 연락처는 적지 마세요)"></textarea>
        <p class="muted small">후기는 이 간병인이 다른 간병 요청에 지원할 때 그 보호자에게 보여요. 보호자 이름은 보이지 않아요. 한 번 남기면 고칠 수 없어요.</p>
        <p class="form-error" hidden></p>
        <button class="btn btn-primary" type="submit">후기 남기기</button>
      </form>`;
    const badge = (st) => `<span class="${st === "open" ? "badge-warn" : "badge-ok"}">${esc(L.request[st])}</span>`;
    el.innerHTML = `
      <div class="my-actions">
        <a class="btn btn-primary" href="care-request.html">＋ 새 간병 요청</a>
        <a class="btn btn-outline" href="care-jobs.html">${cgRow ? "간병인 페이지" : "간병인으로 일하기"}</a>
      </div>
      ${reqs.length ? reqs.map((r) => {
        const list = props[r.id] || [];
        const mine = { name: r.contact_name, phone: r.contact_phone };
        return `
        <div class="review care-card" data-req="${r.id}">
          <div class="review-head">${badge(r.status)} <b>${esc(r.region)} ${esc(r.district || "")}</b> · ${esc(L.care[r.care_type])}
            <span class="muted small">${Care.date(r.start_date)} 시작</span></div>
          <details${r.status === "open" && !list.length ? " open" : ""}><summary class="small">내가 올린 요청 내용</summary>${Care.requestTable(r, { contact: mine })}</details>
          ${r.status === "open" ? `<p><a class="btn-link" href="care-request.html?id=${r.id}">✏️ 요청 내용 고치기</a></p>` : ""}
          ${r.status === "done" && list.length ? `
            <h3 class="care-sub">간병한 분: ${esc(list[0].caregiver_name)}</h3>
            ${reviews[r.id]
              ? `<div class="care-review"><b>내가 남긴 후기</b> ${Care.stars(reviews[r.id].rating)}${reviews[r.id].hidden ? ` <span class="badge-warn">관리자가 숨김</span>` : ""}
                  <p class="small">${esc(reviews[r.id].body).replace(/\n/g, "<br>")}</p></div>`
              : reviewForm(r)}` : ""}
          ${r.status === "open" || r.status === "matched" ? `
            <h3 class="care-sub">${r.status === "open" ? `지원한 간병인 ${list.length}명` : "선택한 간병인"}</h3>
            ${list.length ? list.map((p) => `
              <div class="care-proposal${p.status === "accepted" ? " picked" : ""}">
                ${Care.caregiverInfo(p)}
                <p><b>${rateLabel(r.care_type)} ${won(p.rate)}</b>${p.message ? ` <span class="small">· ${esc(p.message)}</span>` : ""}</p>
                ${p.status === "accepted"
                  ? `<p class="save-ok">연락처: <a href="tel:${esc(p.phone)}">📞 ${esc(p.phone)}</a> <span class="muted small">일정·금액·지급 방법을 직접 확인해 주세요</span></p>`
                  : r.status === "open" ? `<button class="btn btn-primary" type="button" data-accept="${p.proposal_id}" data-label="${esc(p.caregiver_name)}">이 간병인 선택</button>` : ""}
              </div>`).join("") : `<p class="muted small">아직 지원한 간병인이 없어요. 지원이 오면 메일로 알려 드려요.</p>`}
            <div class="admin-actions">
              ${r.status === "matched" ? `<button class="btn btn-outline" type="button" data-status="done" data-id="${r.id}">간병 완료</button>` : ""}
              <button class="btn-link danger" type="button" data-status="cancelled" data-id="${r.id}">요청 취소</button>
            </div>` : ""}
        </div>`;
      }).join("") : `<div class="empty-box"><p>아직 올린 간병 요청이 없어요.</p></div>`}`;
    el.onsubmit = async (e) => {
      const f = e.target.closest("[data-review]");
      if (!f) return;
      e.preventDefault();
      const er = f.querySelector(".form-error"), btn = f.querySelector("button[type=submit]");
      const rating = Number(f.querySelector("[name=rating]:checked")?.value);
      const body = f.body.value.trim();
      const bad = !rating ? "별점을 골라 주세요" : body.length < 5 ? "후기를 5자 이상 적어 주세요" : "";
      if (bad) { er.textContent = bad; er.hidden = false; return; }
      btn.disabled = true;
      const { error } = await c.rpc("care_review_create", { p_request_id: Number(f.dataset.review), p_rating: rating, p_body: body });
      if (error) { er.textContent = Care.fail(error, "후기를 남기지 못했어요"); er.hidden = false; btn.disabled = false; return; }
      loadCare(el);
    };
    el.onclick = async (e) => {
      const rv = e.target.closest("[data-reviews]");
      if (rv) {
        const box = rv.closest("p").nextElementSibling;
        if (!box.hidden) { box.hidden = true; return; }
        box.hidden = false; box.innerHTML = `<p class="muted small">불러오는 중…</p>`;
        const { data, error } = await c.rpc("care_caregiver_reviews", { p_proposal_id: Number(rv.dataset.reviews) });
        box.innerHTML = error ? `<p class="form-error">${esc(Care.fail(error, "후기를 불러오지 못했어요"))}</p>` : Care.reviewList(data || []);
        return;
      }
      const acc = e.target.closest("[data-accept]");
      if (acc) {
        if (!confirm(`${acc.dataset.label} 간병인을 선택할까요?\n선택하면 서로의 연락처가 보이고, 다른 지원은 마감돼요.`)) return;
        acc.disabled = true;
        const { error } = await c.rpc("care_accept", { p_proposal_id: Number(acc.dataset.accept) });
        if (error) { alert(Care.fail(error, "선택하지 못했어요")); acc.disabled = false; return; }
        return loadCare(el);
      }
      const st = e.target.closest("[data-status]");
      if (st) {
        if (!confirm(st.dataset.status === "done" ? "간병이 끝났나요? 이 요청을 완료로 바꿔요." : "이 간병 요청을 취소할까요?\n간병인들이 더 이상 볼 수 없게 돼요.")) return;
        const { error } = await c.rpc("care_request_set_status", { p_id: Number(st.dataset.id), p_status: st.dataset.status });
        if (error) return alert(Care.fail(error, "처리하지 못했어요"));
        loadCare(el);
      }
    };
  }

  // ---------- 내 정보 ----------
  async function loadAccount(el) {
    const PROVIDERS = { kakao: "카카오", google: "구글", email: "이메일" };
    const providers = (me.app_metadata?.providers || [me.app_metadata?.provider]).filter(Boolean).map((p) => PROVIDERS[p] || p);
    const dt = (s) => (s ? new Date(s).toLocaleDateString("ko-KR") : "-");
    el.innerHTML = `
      <table class="info-table">
        <tr><th>이름</th><td>${esc(SH.userLabel(me))}</td></tr>
        <tr><th>이메일</th><td>${esc(me.email || "-")}</td></tr>
        <tr><th>로그인 방법</th><td>${esc(providers.join(", ") || "-")}</td></tr>
        <tr><th>가입일</th><td>${dt(me.created_at)}</td></tr>
        <tr><th>시설 담당자</th><td>${isManager
          ? facs.map((x) => esc(x.facility_name || x.facility_id)).join(", ")
          : `아니에요 · <a href="#partner">시설 담당자 신청</a>`}</td></tr>
      </table>
      <div class="my-actions">
        ${isAdmin ? `<a class="btn btn-primary" href="admin.html">관리자 페이지 열기</a>` : ""}
        <button class="btn btn-outline" id="logoutBtn2" type="button">로그아웃</button>
      </div>
      <p class="muted small"><a href="privacy.html">개인정보처리방침</a>${isManager ? ` · <a href="partner-terms.html">시설 담당자 약관</a>` : ""}</p>
      <details class="leave-box">
        <summary>회원 탈퇴</summary>
        <div class="leave-in">
          <p><b>탈퇴하면 아래 정보가 바로 지워지고 되돌릴 수 없어요.</b></p>
          <ul>
            <li>로그인 계정과 내 정보</li>
            <li>남긴 후기·신고, 문의·견학 신청과 답변</li>
            <li>빈자리 알림, 간병 요청·간병 후기${isManager ? ", 시설 담당자 지정·신청 서류" : ", 시설 담당자 신청 서류"}</li>
            <li>간병인으로 등록했다면 간병인 정보·서류·지원 내역</li>
          </ul>
          <p class="muted small">진행 중인 간병이 있으면 상대방에게 먼저 알려 주세요. 같은 카카오·구글 계정으로 다시 로그인하면 새 회원으로 시작해요.</p>
          ${isAdmin
            ? `<p class="form-error">관리자 계정은 여기서 탈퇴할 수 없어요. 다른 관리자에게 요청해 주세요.</p>`
            : `<label class="leave-label" for="leaveConfirm">확인을 위해 <b>탈퇴</b> 라고 적어 주세요</label>
          <div class="leave-row">
            <input id="leaveConfirm" autocomplete="off" placeholder="탈퇴" />
            <button class="btn btn-danger" id="leaveBtn" type="button" disabled>탈퇴하기</button>
          </div>
          <p class="form-error" id="leaveErr" hidden></p>`}
        </div>
      </details>`;
    $("#logoutBtn2").onclick = () => $("#logoutBtn").click();
    const inp = $("#leaveConfirm"), btn = $("#leaveBtn"), err = $("#leaveErr");
    if (inp && btn) {
      inp.oninput = () => { btn.disabled = inp.value.trim() !== "탈퇴"; };
      btn.onclick = async () => {
        if (!confirm("정말 탈퇴할까요? 지운 정보는 되돌릴 수 없어요.")) return;
        btn.disabled = true; btn.textContent = "탈퇴하는 중…"; err.hidden = true;
        // 서류 파일 먼저 (본인 폴더만 지울 수 있어요. 못 지운 파일은 관리자 화면이 나중에 정리해요)
        for (const bucket of ["manager-docs", "caregiver-docs"]) {
          try {
            const { data } = await c.storage.from(bucket).list(me.id, { limit: 1000 });
            if (data?.length) await c.storage.from(bucket).remove(data.map((f) => `${me.id}/${f.name}`));
          } catch {}
        }
        const { error } = await c.rpc("delete_my_account", { p_confirm: inp.value.trim() });
        if (error) {
          const missing = error.code === "PGRST202" || /could not find the function/i.test(error.message || "");
          err.textContent = missing
            ? "지금은 탈퇴 기능을 준비 중이에요. brainmedi1@gmail.com 으로 로그인한 이메일과 함께 알려 주시면 바로 처리해 드릴게요."
            : (error.message || "탈퇴하지 못했어요. 잠시 뒤 다시 해 주세요.");
          err.hidden = false; btn.disabled = false; btn.textContent = "탈퇴하기";
          return;
        }
        try { await c.auth.signOut(); } catch {}
        document.querySelector("#page").innerHTML = `
          <section class="page-head"><div class="container"><h1>탈퇴가 끝났어요</h1>
          <p class="page-intro">그동안 모쉼을 이용해 주셔서 고마워요. 계정과 남긴 정보를 모두 지웠어요.</p>
          <p><a class="btn btn-primary" href="index.html">첫 화면으로</a></p></div></section>`;
        window.scrollTo(0, 0);
      };
    }
  }

  const saved = sessionStorage.getItem(TAB_KEY);
  sessionStorage.removeItem(TAB_KEY);
  show(location.hash.slice(1) || saved || "");
})();
