// 마이페이지 > 받은 문의 (시설 담당자): 내가 맡은 시설로 온 문의를 확인하고 답변
// 담당자가 아니면 신청 양식(js/partner-apply.js)을 보여주고, 관리자가 심사·승인하면 담당자로 지정돼요.
window.Partner = (() => {
  const { $, esc } = SH;

  // 내가 맡은 시설 목록
  async function myFacilities(me) {
    const { data, error } = await SH.sb().from("facility_managers").select("*").eq("user_id", me.id).order("created_at");
    if (error) throw new Error(Inquiry.fail(error, "불러오지 못했어요"));
    return data;
  }

  // 담당자가 아닐 때: 신청 내역 + 신청 양식
  async function renderApply(box, me) {
    const apps = await PartnerApply.myApplications(me);
    const pending = apps.some((a) => a.status === "pending");
    box.innerHTML = `
      ${pending ? "" : `<div class="login-box"><p><b>아직 시설 담당자로 등록되지 않았어요.</b><br>
        <span class="small">시설 담당자가 되면 우리 시설로 온 고객 문의에 답변하고, 시설 소개·사진·가격 정보를 직접 고칠 수 있어요. 아래 양식으로 신청해 주세요.</span></p></div>`}
      ${PartnerApply.historyHtml(apps)}
      <div id="applyBox"></div>`;
    const showForm = () => PartnerApply.render($("#applyBox"), me, { title: pending ? "다른 시설 신청" : "시설 담당자 신청" });
    if (pending) {
      $("#applyBox").innerHTML = `<button class="btn btn-outline" id="openApply" type="button">＋ 다른 시설 담당자 신청</button>`;
      $("#openApply").onclick = showForm;
    } else showForm();
  }

  // 담당자일 때: 받은 문의 목록 + 답변
  async function renderInbox(box, me, facs) {
    let filter = "open";
    box.innerHTML = `
      <p class="muted small">담당 시설: ${facs.map((x) => esc(x.facility_name || x.facility_id)).join(", ")}</p>
      <p class="muted small">고객 문의에는 이 화면에서 답변해 주세요. 고객이 남긴 연락처는 답변 목적으로만 써 주세요.</p>
      <div class="tabs subtabs" role="tablist">
        <button class="tab active" data-filter="open" type="button">답변 필요</button>
        <button class="tab" data-filter="" type="button">전체 문의</button>
      </div>
      <div id="list"></div>`;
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
    box.querySelector(".subtabs").onclick = (e) => {
      const b = e.target.closest("[data-filter]");
      if (!b) return;
      filter = b.dataset.filter;
      box.querySelectorAll("[data-filter]").forEach((x) => x.classList.toggle("active", x === b));
      load();
    };
    Inquiry.bindReplies(box, load);
    load();

    // 다른 시설 추가 신청 · 신청 내역
    const apps = await PartnerApply.myApplications(me);
    box.insertAdjacentHTML("beforeend", `
      <div class="partner-more">
        ${PartnerApply.historyHtml(apps.filter((a) => a.status !== "approved"))}
        <div id="applyBox"><button class="btn btn-outline" id="openApply" type="button">＋ 다른 시설 담당자 신청</button></div>
        <p class="muted small"><a href="partner-terms.html">시설 담당자 약관</a> · 담당 해제를 원하시면 brainmedi1@gmail.com으로 알려 주세요.</p>
      </div>`);
    $("#openApply").onclick = () => PartnerApply.render($("#applyBox"), me, { title: "다른 시설 담당자 신청", onCancel: () => location.reload() });
  }

  return { myFacilities, renderApply, renderInbox };
})();
