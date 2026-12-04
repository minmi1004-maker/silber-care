// 마이페이지: 로그인·로그아웃, 내 문의, (시설 담당자) 받은 문의·시설 정보 수정, 담당자 신청, 내 정보
// 주소 뒤 #inquiries / #partner / #facility / #account 로 바로 그 탭을 열 수 있어요.
(async () => {
  const { $, esc } = SH;
  SH.renderChrome("mypage");
  const main = $("#page");
  if (!SH.authEnabled()) { main.innerHTML = `<p class="form-error">지금은 로그인 기능을 쓸 수 없어요.</p>`; return; }
  const TAB_KEY = "sh-mypage-tab";
  let me = await SH.currentUser();
  SH.onAuthChange((u) => { if ((u?.id || null) !== (me?.id || null)) location.reload(); });
  main.innerHTML = `<p class="crumb"><a href="index.html">홈</a> › 마이페이지</p><h1>마이페이지</h1><div id="box"></div>`;
  const box = $("#box");

  // ---------- 로그인 전 ----------
  if (!me) {
    // 로그인하고 돌아오면 주소의 #탭 이 사라져서, 잠깐 기억해 둬요
    if (location.hash) sessionStorage.setItem(TAB_KEY, location.hash.slice(1));
    return Inquiry.loginBox(box, `<b>로그인해 주세요.</b><br>
      <span class="small">내가 남긴 문의와 답변을 볼 수 있어요. 시설 담당자는 받은 문의에 답변하고 시설 정보를 고칠 수 있어요.</span>`);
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
    ...(isManager ? [["partner", "받은 문의"], ["facility", "시설 정보"]] : [["partner", "시설 담당자 신청"]]),
    ["account", "내 정보"],
  ];
  box.innerHTML = `
    <div class="my-head">
      <span><b>${esc(SH.userLabel(me))}</b>님${isManager ? ` <span class="badge-ok">시설 담당자</span>` : ""}${isAdmin ? ` <span class="badge-ok">관리자</span>` : ""}</span>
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
    partner: (el) => (isManager ? Partner.renderInbox(el, me, facs) : Partner.renderApply(el, me)),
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
      <p class="muted small">회원 탈퇴를 원하시면 <a href="mailto:brainmedi1@gmail.com">brainmedi1@gmail.com</a>으로 로그인한 이메일과 함께 알려 주세요.
        탈퇴하면 남긴 후기·문의가 모두 지워져요. · <a href="privacy.html">개인정보처리방침</a>${isManager ? ` · <a href="partner-terms.html">시설 담당자 약관</a>` : ""}</p>`;
    $("#logoutBtn2").onclick = () => $("#logoutBtn").click();
  }

  const saved = sessionStorage.getItem(TAB_KEY);
  sessionStorage.removeItem(TAB_KEY);
  show(location.hash.slice(1) || saved || "");
})();
