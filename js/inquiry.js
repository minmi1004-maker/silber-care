// 문의하기 공통: 문의 남기기 · 목록 · 대화 화면 · 답변 (supabase/05-inquiries.sql)
// 시설 상세(문의 탭), 내 문의함(inquiries.html), 시설 담당자(partner.html), 관리자(문의 탭)에서 함께 써요.
window.Inquiry = (() => {
  const { esc } = SH;
  const c = () => SH.sb();
  const ROLE_LABEL = { customer: "고객", facility: "시설 담당자", admin: "시니어 케어" };
  const dt = (s) => (s ? new Date(s).toLocaleString("ko-KR", { dateStyle: "short", timeStyle: "short" }) : "");
  const fail = (e, fallback) => {
    if (e?.code === "P0001") return e.message;
    if (/inquir|facility_managers|function .* does not exist|schema cache/i.test(e?.message || "")) return "문의 기능을 준비하고 있어요. 잠시 후 다시 시도해 주세요";
    return SH.friendlyError(e, fallback);
  };

  // v: { author, phone, email, body }
  async function create(f, v) {
    const { data, error } = await c().rpc("inquiry_create", {
      p_facility_id: f.id, p_facility_name: f.name?.slice(0, 100) || null, p_facility_type: f.type,
      p_region: f.region?.slice(0, 10) || null, p_author: v.author, p_phone: v.phone, p_email: v.email || null, p_body: v.body,
    });
    if (error) throw new Error(fail(error, "문의를 보내지 못했어요"));
    return data;
  }

  async function reply(id, body) {
    const { error } = await c().rpc("inquiry_reply", { p_inquiry_id: id, p_body: body });
    if (error) throw new Error(fail(error, "보내지 못했어요"));
  }

  // opts: { userId, facilityId, facilityIds, status, limit }
  async function list(opts = {}) {
    let q = c().from("inquiries").select("*, inquiry_messages(*)").order("updated_at", { ascending: false }).limit(opts.limit || 50);
    if (opts.userId) q = q.eq("user_id", opts.userId);
    if (opts.facilityId) q = q.eq("facility_id", opts.facilityId);
    if (opts.facilityIds) q = q.in("facility_id", opts.facilityIds);
    if (opts.status) q = q.eq("status", opts.status);
    const { data, error } = await q;
    if (error) throw new Error(fail(error, "문의를 불러오지 못했어요"));
    for (const i of data) i.inquiry_messages.sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id - b.id);
    return data;
  }

  async function hasManager(facilityId) {
    const { data, error } = await c().rpc("facility_has_manager", { p_facility_id: facilityId });
    return error ? null : Boolean(data);
  }

  const facilityUrl = (i) => `facility.html?id=${encodeURIComponent(i.facility_id)}${i.region ? `&r=${encodeURIComponent(i.region)}` : ""}`;

  // 문의 한 건 (대화 + 답장 칸). viewer: customer | facility | admin
  function card(i, viewer, { showFacility = true, open = false } = {}) {
    const waiting = i.status === "open";
    const badge = viewer === "customer"
      ? (waiting ? `<span class="badge-warn">답변 기다리는 중</span>` : `<span class="badge-ok">답변 완료</span>`)
      : (waiting ? `<span class="badge-warn">답변 필요</span>` : `<span class="badge-ok">답변함</span>`);
    const first = i.inquiry_messages[0];
    const msgs = i.inquiry_messages.map((m) => {
      const who = m.role === "customer" ? `${esc(i.author)} (고객)` : ROLE_LABEL[m.role];
      return `<div class="msg msg-${m.role}"><div class="msg-head"><b>${who}</b> <span class="muted small">${dt(m.created_at)}</span></div><p>${esc(m.body).replace(/\n/g, "<br>")}</p></div>`;
    }).join("");
    const replyLabel = viewer === "customer" ? "추가로 물어보기" : "답변 보내기";
    return `
      <details class="inquiry" data-inquiry="${i.id}"${open ? " open" : ""}>
        <summary>
          <span class="inq-top">${badge}${showFacility ? ` <b>${esc(i.facility_name || i.facility_id)}</b>` : ""}</span>
          <span class="inq-preview">${esc((first?.body || "").slice(0, 60))}${(first?.body || "").length > 60 ? "…" : ""}</span>
          <span class="muted small">${esc(i.author)} · ${dt(i.created_at)}${i.inquiry_messages.length > 1 ? ` · 글 ${i.inquiry_messages.length}개` : ""}</span>
        </summary>
        ${showFacility ? `<p class="small"><a href="${facilityUrl(i)}" target="_blank" rel="noopener">시설 화면 보기 ›</a></p>` : ""}
        ${i.contact_phone || i.contact_email ? `<p class="inq-contact small">${viewer === "customer" ? "내가 남긴 연락처" : "고객 연락처"}:
          ${i.contact_phone ? `📞 ${esc(i.contact_phone)}` : ""}${i.contact_phone && i.contact_email ? " · " : ""}${i.contact_email ? `✉️ ${esc(i.contact_email)}` : ""}</p>` : ""}
        <div class="msgs">${msgs}</div>
        <form class="reply-form" data-reply="${i.id}">
          <textarea name="body" rows="3" maxlength="2000" required placeholder="${replyLabel}"></textarea>
          <p class="form-error" hidden></p>
          <button class="btn btn-primary" type="submit">${replyLabel}</button>
        </form>
      </details>`;
  }

  // 답장 보내기 연결. 보낸 뒤 reload() 로 목록을 다시 그려요
  function bindReplies(box, reload) {
    box.addEventListener("submit", async (e) => {
      const form = e.target.closest("[data-reply]");
      if (!form) return;
      e.preventDefault();
      const btn = form.querySelector("button"), err = form.querySelector(".form-error");
      const label = btn.textContent;
      btn.disabled = true; btn.textContent = "보내는 중…"; err.hidden = true;
      try {
        await reply(Number(form.dataset.reply), form.body.value);
        await reload(Number(form.dataset.reply));
      } catch (ex) {
        err.textContent = ex.message; err.hidden = false;
        btn.disabled = false; btn.textContent = label;
      }
    });
  }

  // 로그인 버튼 (카카오·구글)
  function loginBox(el, message) {
    el.innerHTML = `
      <div class="login-box">
        <p>${message}<br><span class="muted small">처음 로그인하면 자동으로 가입돼요.</span></p>
        ${SH.kakaoEnabled() ? `<button class="btn btn-kakao btn-lg" data-oauth="kakao" type="button">카카오로 로그인</button>` : ""}
        ${SH.googleEnabled() ? `<button class="btn btn-google btn-lg" data-oauth="google" type="button">구글로 로그인</button>` : ""}
        <p class="form-error" hidden></p>
      </div>`;
    el.querySelectorAll("[data-oauth]").forEach((b) => {
      b.onclick = async () => {
        b.disabled = true;
        try { await SH.oauthLogin(b.dataset.oauth); }
        catch (e) { const er = el.querySelector(".form-error"); er.textContent = e.message; er.hidden = false; b.disabled = false; }
      };
    });
  }

  return { create, reply, list, hasManager, card, bindReplies, loginBox, fail, ROLE_LABEL, dt };
})();
