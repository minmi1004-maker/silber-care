// 시설 담당자 페이지: 내가 맡은 시설로 온 문의를 확인하고 답변
// 담당자 지정은 관리자가 합니다 (관리자 > 시설 정보 > 시설 담당자).
(async () => {
  const { $, esc } = SH;
  SH.renderChrome();
  const main = $("#page");
  if (!SH.authEnabled()) { main.innerHTML = `<p class="form-error">지금은 담당자 페이지를 쓸 수 없어요.</p>`; return; }
  let me = await SH.currentUser();
  SH.onAuthChange((u) => { if ((u?.id || null) !== (me?.id || null)) location.reload(); });
  main.innerHTML = `<h1>시설 담당자</h1><div id="box"></div>`;
  const box = $("#box");
  if (!me) return Inquiry.loginBox(box, "<b>시설 담당자 계정으로 로그인해 주세요.</b> 고객 문의를 확인하고 답변할 수 있어요.");

  const { data: facs, error } = await SH.sb().from("facility_managers").select("*").eq("user_id", me.id).order("created_at");
  if (error) { box.innerHTML = `<p class="form-error">${esc(Inquiry.fail(error, "불러오지 못했어요"))}</p>`; return; }
  if (!facs.length) {
    box.innerHTML = `
      <div class="login-box">
        <p><b>${esc(SH.userLabel(me))}</b> 계정은 아직 시설 담당자로 등록되지 않았어요.</p>
        <p>등록하려면 아래 내용을 <a href="mailto:brainmedi1@gmail.com">brainmedi1@gmail.com</a>으로 보내 주세요.
          확인 후 담당자로 등록해 드려요.</p>
        <ul class="small"><li>시설 이름과 주소</li><li>담당자 이름·연락처</li><li>로그인한 계정: ${esc(me.email || SH.userLabel(me))}</li><li>회원 번호: <code>${esc(me.id)}</code></li></ul>
        <button class="btn-link" id="logoutBtn" type="button">로그아웃</button>
      </div>`;
    $("#logoutBtn").onclick = () => SH.logout();
    return;
  }
  let filter = "open";
  box.innerHTML = `
    <p class="muted small">${esc(SH.userLabel(me))} · 담당 시설: ${facs.map((x) => esc(x.facility_name || x.facility_id)).join(", ")}
      · <button class="btn-link" id="logoutBtn" type="button">로그아웃</button></p>
    <p class="muted small">고객 문의에는 이 화면에서 답변해 주세요. 고객의 이메일 등 개인정보는 보이지 않아요. 고객이 남긴 연락처는 답변 목적으로만 써 주세요.</p>
    <div class="tabs" role="tablist">
      <button class="tab active" data-filter="open" type="button">답변 필요</button>
      <button class="tab" data-filter="" type="button">전체 문의</button>
    </div>
    <div id="list"></div>`;
  $("#logoutBtn").onclick = () => SH.logout();
  const ids = facs.map((x) => x.facility_id);
  async function load(openId) {
    const el = $("#list");
    try {
      const list = await Inquiry.list({ facilityIds: ids, status: filter || undefined, limit: 100 });
      const sent = openId && !list.some((i) => i.id === openId) ? `<p class="save-ok">✅ 답변을 보냈어요. [전체 문의]에서 다시 볼 수 있어요.</p>` : "";
      el.innerHTML = sent + (list.length
        ? list.map((i) => Inquiry.card(i, "facility", { showFacility: ids.length > 1, open: i.id === openId })).join("")
        : `<p class="muted">${filter ? "답변할 문의가 없어요." : "아직 받은 문의가 없어요."}</p>`);
    } catch (e) { el.innerHTML = `<p class="form-error">${esc(e.message)}</p>`; }
  }
  box.querySelector(".tabs").onclick = (e) => {
    const b = e.target.closest("[data-filter]");
    if (!b) return;
    filter = b.dataset.filter;
    box.querySelectorAll("[data-filter]").forEach((x) => x.classList.toggle("active", x === b));
    load();
  };
  Inquiry.bindReplies(box, load);
  load();
})();
