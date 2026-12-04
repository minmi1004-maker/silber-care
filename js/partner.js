// 시설 담당자 페이지: 내가 맡은 시설로 온 문의를 확인하고 답변
// 담당자가 아니면 신청 양식(js/partner-apply.js)을 보여주고, 관리자가 심사·승인하면 담당자로 지정돼요.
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
  const apps = await PartnerApply.myApplications(me);
  if (!facs.length) {
    const pending = apps.some((a) => a.status === "pending");
    box.innerHTML = `
      <p class="muted small">${esc(SH.userLabel(me))}님 · <button class="btn-link" id="logoutBtn" type="button">로그아웃</button></p>
      ${pending ? "" : `<div class="login-box"><p><b>아직 시설 담당자로 등록되지 않았어요.</b><br>
        <span class="small">시설 담당자가 되면 우리 시설로 온 고객 문의를 확인하고 답변할 수 있어요. 아래 양식으로 신청해 주세요.</span></p></div>`}
      ${PartnerApply.historyHtml(apps)}
      <div id="applyBox"></div>`;
    $("#logoutBtn").onclick = () => SH.logout();
    const showForm = () => PartnerApply.render($("#applyBox"), me, { title: pending ? "다른 시설 신청" : "시설 담당자 신청" });
    if (pending) {
      $("#applyBox").innerHTML = `<button class="btn btn-outline" id="openApply" type="button">＋ 다른 시설 담당자 신청</button>`;
      $("#openApply").onclick = showForm;
    } else showForm();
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

  // 다른 시설 추가 신청 · 신청 내역
  box.insertAdjacentHTML("beforeend", `
    <div class="partner-more">
      ${PartnerApply.historyHtml(apps.filter((a) => a.status !== "approved"))}
      <div id="applyBox"><button class="btn btn-outline" id="openApply" type="button">＋ 다른 시설 담당자 신청</button></div>
      <p class="muted small"><a href="partner-terms.html">시설 담당자 약관</a> · 담당 해제를 원하시면 brainmedi1@gmail.com으로 알려 주세요.</p>
    </div>`);
  $("#openApply").onclick = () => PartnerApply.render($("#applyBox"), me, { title: "다른 시설 담당자 신청", onCancel: () => location.reload() });
})();
