// 관리자 페이지: 현황 · 신고 후기 처리 · 전체 후기 · 회원 관리
// 권한 검사는 데이터베이스(supabase/03-admin.sql)가 합니다. 이 화면은 보여주기만 해요.
(async () => {
  const { $, esc } = SH;
  SH.renderChrome();
  const main = $("#admin");
  const c = SH.sb();
  if (!c) {
    main.innerHTML = `<p class="form-error">데이터베이스 설정(config.js)이 없어 관리자 페이지를 열 수 없어요.</p>`;
    return;
  }
  const dt = (s) => (s ? new Date(s).toLocaleString("ko-KR", { dateStyle: "short", timeStyle: "short" }) : "-");
  const facilityLink = (r) => {
    const name = esc(r.facility_name || r.facility_id);
    const url = `facility.html?id=${encodeURIComponent(r.facility_id)}${r.facility_region ? `&r=${encodeURIComponent(r.facility_region)}` : ""}#reviews`;
    return `<a href="${url}" target="_blank" rel="noopener">${name}</a>`;
  };
  const fail = (e, fallback) => SH.friendlyError(e, e?.message || fallback);

  // ---------- 로그인 · 권한 ----------
  let me = await SH.currentUser();
  SH.onAuthChange((u) => { if ((u?.id || null) !== (me?.id || null)) location.reload(); });

  if (!me) {
    main.innerHTML = `
      <h1>관리자 로그인</h1>
      <div class="login-box">
        <p>관리자로 지정된 계정으로 로그인해 주세요.</p>
        ${SH.kakaoEnabled() ? `<button class="btn btn-kakao btn-lg" data-oauth="kakao" type="button">카카오로 로그인</button>` : ""}
        ${SH.googleEnabled() ? `<button class="btn btn-google btn-lg" data-oauth="google" type="button">구글로 로그인</button>` : ""}
        <p class="form-error" id="authError" hidden></p>
      </div>`;
    main.querySelectorAll("[data-oauth]").forEach((b) => {
      b.onclick = async () => {
        b.disabled = true;
        try { await SH.oauthLogin(b.dataset.oauth); }
        catch (e) { $("#authError").textContent = e.message; $("#authError").hidden = false; b.disabled = false; }
      };
    });
    return;
  }

  const { data: isAdmin, error: adminErr } = await c.rpc("is_admin");
  if (adminErr || !isAdmin) {
    main.innerHTML = `
      <h1>관리자 권한이 없어요</h1>
      <div class="login-box">
        <p><b>${esc(SH.userLabel(me))}</b> 계정으로 로그인했어요.</p>
        ${adminErr ? `<p class="form-error">관리자 기능이 아직 설치되지 않았어요. Supabase에서 <code>supabase/03-admin.sql</code>을 먼저 실행해 주세요.</p>` : ""}
        <p>이 계정을 관리자로 지정하려면 Supabase SQL Editor에서 아래 한 줄을 실행하세요.</p>
        <pre class="code-box" id="adminSql">insert into public.admins (user_id) values ('${esc(me.id)}') on conflict do nothing;</pre>
        <button class="btn btn-outline" id="copySql" type="button">복사하기</button>
        <p class="muted small">내 회원 번호: ${esc(me.id)}</p>
        <button class="btn-link" id="logoutBtn" type="button">로그아웃</button>
      </div>`;
    $("#copySql").onclick = async () => {
      try { await navigator.clipboard.writeText($("#adminSql").textContent); $("#copySql").textContent = "복사했어요"; }
      catch { $("#copySql").textContent = "길게 눌러 직접 복사해 주세요"; }
    };
    $("#logoutBtn").onclick = () => SH.logout();
    return;
  }

  // ---------- 관리자 화면 ----------
  main.innerHTML = `
    <div class="admin-head">
      <h1>관리자</h1>
      <p class="muted small">${esc(SH.userLabel(me))} · <button class="btn-link" id="logoutBtn" type="button">로그아웃</button></p>
    </div>
    <div class="stat-row" id="stats"></div>
    <p class="save-ok small" id="purgeNote" hidden></p>
    <div class="tabs" role="tablist">
      <button class="tab active" role="tab" data-tab="inquiries">문의</button>
      <button class="tab" role="tab" data-tab="applications">담당자 신청</button>
      <button class="tab" role="tab" data-tab="care">간병</button>
      <button class="tab" role="tab" data-tab="reports">신고 후기</button>
      <button class="tab" role="tab" data-tab="reviews">전체 후기</button>
      <button class="tab" role="tab" data-tab="users">회원</button>
      <button class="tab" role="tab" data-tab="facility">시설 정보</button>
      <button class="tab" role="tab" data-tab="contacts">시설 모으기</button>
    </div>
    <section data-panel="inquiries"></section>
    <section data-panel="applications" hidden></section>
    <section data-panel="care" hidden></section>
    <section data-panel="reports" hidden></section>
    <section data-panel="reviews" hidden></section>
    <section data-panel="users" hidden></section>
    <section data-panel="facility" hidden></section>
    <section data-panel="contacts" hidden></section>`;
  $("#logoutBtn").onclick = () => SH.logout();

  const panel = (name) => main.querySelector(`[data-panel="${name}"]`);
  const loaders = {};
  const showTab = (name) => {
    main.querySelectorAll("[data-tab]").forEach((b) => b.classList.toggle("active", b.dataset.tab === name));
    main.querySelectorAll("[data-panel]").forEach((s) => (s.hidden = s.dataset.panel !== name));
    loaders[name]();
  };
  main.querySelector(".tabs").addEventListener("click", (e) => {
    const b = e.target.closest("[data-tab]");
    if (b) showTab(b.dataset.tab);
  });

  // 현황
  // ---------- 담당자 신청 서류 보관 기간 관리 (supabase/10-application-retention.sql) ----------
  // 보관 기간이 지난 신청서·사업자등록증, 탈퇴 회원 등으로 주인 없이 남은 파일을 관리자 페이지를 열 때 자동으로 파기해요.
  const DOCS = "manager-docs";
  async function removeDocs(paths, bucket = DOCS) {
    for (let i = 0; i < paths.length; i += 100) {
      const { error } = await c.storage.from(bucket).remove(paths.slice(i, i + 100));
      if (error) return false;
    }
    return true;
  }
  async function purgeExpired() {
    const msgs = [await purgeApplications(), await purgeCaregivers()].filter(Boolean);
    if (!msgs.length) return;
    const note = $("#purgeNote");
    note.textContent = `🗑 ${msgs.join(" / ")} (개인정보처리방침 보유 기간).`;
    note.hidden = false;
    loadStats();
  }
  async function purgeApplications() {
    const { data, error } = await c.rpc("admin_retention_targets");
    if (error || !data?.length) return ""; // 10번 SQL을 아직 실행하지 않았거나 지울 것이 없음
    const expired = data.filter((x) => x.kind === "expired");
    const orphans = data.filter((x) => x.kind === "orphan");
    let apps = 0, files = 0;
    if (expired.length && await removeDocs(expired.map((x) => x.doc_path))) {
      const { data: n } = await c.rpc("admin_purge_applications", { p_ids: expired.map((x) => x.application_id) });
      apps = n || 0;
      files += expired.length;
    }
    if (orphans.length && await removeDocs(orphans.map((x) => x.doc_path))) files += orphans.length;
    if (!apps && !files) return "";
    return `보관 기간이 지난 담당자 신청서 ${apps}건, 사업자등록증 파일 ${files}개를 파기했어요`;
  }
  // 간병인 서류 (supabase/12-caregiving-2.sql): 반려 후 1년 지난 간병인 신청 + 주인 없는 서류 파일
  async function purgeCaregivers() {
    const { data, error } = await c.rpc("admin_caregiver_retention_targets");
    if (error || !data?.length) return "";
    const expired = data.filter((x) => x.kind === "expired");
    const orphans = data.filter((x) => x.kind === "orphan");
    let rows = 0, files = 0;
    if (expired.length) {
      const paths = expired.map((x) => x.doc_path).filter(Boolean);
      if (!paths.length || await removeDocs(paths, "caregiver-docs")) {
        const { data: n } = await c.rpc("admin_purge_caregivers", { p_ids: expired.map((x) => x.user_id) });
        rows = n || 0;
        files += paths.length;
      }
    }
    if (orphans.length && await removeDocs(orphans.map((x) => x.doc_path), "caregiver-docs")) files += orphans.length;
    if (!rows && !files) return "";
    return `반려 후 1년 지난 간병인 신청 ${rows}건, 간병인 서류 파일 ${files}개를 파기했어요`;
  }

  // 탈퇴 처리하는 회원의 사업자등록증 파일 지우기 (신청서는 계정과 함께 지워져요)
  async function removeUserDocs(userId) {
    const { data } = await c.storage.from(DOCS).list(userId, { limit: 1000 });
    if (data?.length) await removeDocs(data.map((f) => `${userId}/${f.name}`));
    // 간병인 서류도 (supabase/11-caregiving.sql)
    const cg = await c.storage.from("caregiver-docs").list(userId, { limit: 1000 });
    if (cg.data?.length) await removeDocs(cg.data.map((f) => `${userId}/${f.name}`), "caregiver-docs");
  }

  async function loadStats() {
    const { data, error } = await c.rpc("admin_stats");
    if (error) { $("#stats").innerHTML = `<p class="form-error">${esc(fail(error, "현황을 불러오지 못했어요"))}</p>`; return; }
    const tile = (label, n, sub = "") => `<div class="stat"><span>${label}</span><b>${n.toLocaleString("ko-KR")}</b>${sub ? `<small>${sub}</small>` : ""}</div>`;
    $("#stats").innerHTML =
      (data.inquiries_open != null ? tile("답변 필요 문의", data.inquiries_open, `전체 ${data.inquiries}건`) : "") +
      (data.applications_pending != null ? tile("담당자 신청 심사", data.applications_pending) : "") +
      (data.caregivers_pending != null ? tile("간병인 심사", data.caregivers_pending, `간병 요청 진행 ${data.care_open}건`) : "") +
      tile("신고된 후기", data.reported, data.hidden ? `숨김 ${data.hidden}개` : "") +
      tile("전체 후기", data.reviews, `오늘 +${data.reviews_today}`) +
      tile("회원", data.users, `오늘 +${data.users_today}`);
  }

  // 후기 한 건 카드
  const reviewCard = (r, reports = []) => `
    <div class="review admin-review${r.hidden ? " is-hidden" : ""}" data-id="${r.id}">
      <div class="review-head">
        <b>${facilityLink(r)}</b>
        ${r.hidden ? `<span class="badge-warn">숨김</span>` : ""}
        ${r.report_count ? `<span class="badge-warn">신고 ${r.report_count}건</span>` : ""}
      </div>
      <div class="muted small">${"★".repeat(r.rating)} · ${esc(r.author)} (${esc(r.relation)}) · ${dt(r.created_at)}${r.user_id ? "" : " · 예전 익명 후기"}</div>
      <p>${esc(r.body)}</p>
      ${reports.length ? `<ul class="report-list">${reports.map((x) => `<li>🚩 <b>${esc(x.reason)}</b>${x.detail ? ` — ${esc(x.detail)}` : ""} <span class="muted">(${dt(x.created_at)})</span></li>`).join("")}</ul>` : ""}
      <div class="admin-actions">
        ${r.report_count ? `<button class="btn btn-outline" data-act="keep" type="button">문제없음 (다시 보이기)</button>` : ""}
        ${r.hidden
          ? (r.report_count ? "" : `<button class="btn btn-outline" data-act="show" type="button">다시 보이기</button>`)
          : `<button class="btn btn-outline" data-act="hide" type="button">숨기기</button>`}
        <button class="btn btn-danger" data-act="delete" type="button">삭제</button>
      </div>
    </div>`;

  // 후기 처리 버튼 (두 탭 공용)
  const ACT_CONFIRM = {
    keep: "신고 기록을 지우고 후기를 다시 보이게 할까요?",
    hide: "이 후기를 숨길까요? (작성자에게만 보여요)",
    show: "이 후기를 다시 보이게 할까요?",
    delete: "이 후기를 삭제할까요? 되돌릴 수 없어요.",
  };
  main.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    const card = b.closest("[data-id]");
    if (!confirm(ACT_CONFIRM[b.dataset.act])) return;
    b.disabled = true;
    const { error } = await c.rpc("admin_review_action", { p_review_id: Number(card.dataset.id), p_action: b.dataset.act });
    if (error) { alert(fail(error, "처리하지 못했어요")); b.disabled = false; return; }
    loadStats();
    const tab = main.querySelector("[data-tab].active").dataset.tab;
    loaders[tab](true);
  });

  // 신고 후기
  loaders.reports = async () => {
    const box = panel("reports");
    box.innerHTML = `<p class="muted">불러오는 중…</p>`;
    const { data: reviews, error } = await c.from("reviews").select("*").gt("report_count", 0).order("report_count", { ascending: false }).limit(100);
    if (error) { box.innerHTML = `<p class="form-error">${esc(fail(error, "불러오지 못했어요"))}</p>`; return; }
    if (!reviews.length) { box.innerHTML = `<div class="empty-box"><p>처리할 신고가 없어요. 👍</p></div>`; return; }
    const { data: reports } = await c.from("review_reports").select("*").in("review_id", reviews.map((r) => r.id)).order("created_at");
    box.innerHTML = `<p class="muted small">신고가 3건 쌓이면 자동으로 숨겨져요. 확인 후 "문제없음"을 누르면 신고 기록이 지워지고 다시 보여요.</p>` +
      reviews.map((r) => reviewCard(r, (reports || []).filter((x) => x.review_id === r.id))).join("");
  };

  // 전체 후기 (검색 · 더 보기)
  const PAGE = 30;
  let reviewQuery = "", reviewShown = PAGE;
  loaders.reviews = async (refresh) => {
    const box = panel("reviews");
    if (!box.dataset.ready) {
      box.dataset.ready = "1";
      box.innerHTML = `
        <form class="admin-search" id="reviewSearch">
          <input name="q" placeholder="시설 이름·닉네임·후기 내용 검색" />
          <button class="btn btn-primary" type="submit">검색</button>
        </form>
        <div id="reviewRows"></div>`;
      $("#reviewSearch").onsubmit = (e) => { e.preventDefault(); reviewQuery = e.target.q.value.trim(); reviewShown = PAGE; loaders.reviews(true); };
    } else if (!refresh) return;
    const rows = $("#reviewRows");
    rows.innerHTML = `<p class="muted">불러오는 중…</p>`;
    let q = c.from("reviews").select("*").order("created_at", { ascending: false }).limit(reviewShown + 1);
    if (reviewQuery) {
      const v = reviewQuery.replace(/[%,()*]/g, " ");
      q = q.or(`facility_name.ilike.*${v}*,author.ilike.*${v}*,body.ilike.*${v}*,facility_id.eq.${v}`);
    }
    const { data, error } = await q;
    if (error) { rows.innerHTML = `<p class="form-error">${esc(fail(error, "불러오지 못했어요"))}</p>`; return; }
    if (!data.length) { rows.innerHTML = `<div class="empty-box"><p>후기가 없어요.</p></div>`; return; }
    rows.innerHTML = data.slice(0, reviewShown).map((r) => reviewCard(r)).join("") +
      (data.length > reviewShown ? `<button class="btn btn-outline btn-lg more-btn" id="moreReviews" type="button">더 보기</button>` : "");
    const more = $("#moreReviews");
    if (more) more.onclick = () => { reviewShown += PAGE; loaders.reviews(true); };
  };

  // 회원
  let userQuery = "", userShown = PAGE;
  loaders.users = async (refresh) => {
    const box = panel("users");
    if (!box.dataset.ready) {
      box.dataset.ready = "1";
      box.innerHTML = `
        <form class="admin-search" id="userSearch">
          <input name="q" placeholder="이메일·이름 검색 (탈퇴 요청 메일의 주소로 찾기)" />
          <button class="btn btn-primary" type="submit">검색</button>
        </form>
        <p class="muted small">탈퇴 처리를 하면 그 회원의 후기·신고·문의·간병 요청·간병인 정보와 계정이 모두 삭제돼요. 되돌릴 수 없어요.</p>
        <div id="userRows"></div>`;
      $("#userSearch").onsubmit = (e) => { e.preventDefault(); userQuery = e.target.q.value.trim(); userShown = PAGE; loaders.users(true); };
      box.addEventListener("click", async (e) => {
        const b = e.target.closest("[data-del-user]");
        if (!b) return;
        if (!confirm(`${b.dataset.label} 회원을 탈퇴 처리할까요?\n후기·신고·문의·간병 정보·계정이 모두 삭제되고 되돌릴 수 없어요.`)) return;
        b.disabled = true;
        await removeUserDocs(b.dataset.delUser).catch(() => {}); // 못 지운 파일은 다음에 관리자 페이지를 열 때 정리돼요
        const { error } = await c.rpc("admin_delete_user", { p_user_id: b.dataset.delUser });
        if (error) { alert(fail(error, "탈퇴 처리하지 못했어요")); b.disabled = false; return; }
        loadStats();
        loaders.users(true);
      });
    } else if (!refresh) return;
    const rows = $("#userRows");
    rows.innerHTML = `<p class="muted">불러오는 중…</p>`;
    const { data, error } = await c.rpc("admin_list_users", { q: userQuery, lim: userShown + 1, off: 0 });
    if (error) { rows.innerHTML = `<p class="form-error">${esc(fail(error, "불러오지 못했어요"))}</p>`; return; }
    if (!data.length) { rows.innerHTML = `<div class="empty-box"><p>회원이 없어요.</p></div>`; return; }
    const PROV = { kakao: "카카오", google: "구글", email: "이메일" };
    rows.innerHTML = data.slice(0, userShown).map((u) => {
      const label = u.email || u.name || "이메일 없음";
      return `
      <div class="review admin-user">
        <div class="review-head"><b>${esc(label)}</b>${u.is_admin ? ` <span class="badge-mine">관리자</span>` : ""}</div>
        <div class="muted small">
          ${u.name && u.email ? `${esc(u.name)} · ` : ""}${esc((u.providers || "").split(", ").map((p) => PROV[p] || p).join(", "))}
          · 가입 ${dt(u.created_at)} · 최근 로그인 ${dt(u.last_sign_in_at)} · 후기 ${u.review_count}개
        </div>
        ${u.is_admin ? "" : `<div class="admin-actions"><button class="btn btn-danger" data-del-user="${esc(u.id)}" data-label="${esc(label)}" type="button">탈퇴 처리</button></div>`}
      </div>`;
    }).join("") + (data.length > userShown ? `<button class="btn btn-outline btn-lg more-btn" id="moreUsers" type="button">더 보기</button>` : "");
    const more = $("#moreUsers");
    if (more) more.onclick = () => { userShown += PAGE; loaders.users(true); };
  };

  // 문의 (js/inquiry.js) — 담당자가 없는 시설의 문의는 관리자가 답변해요
  let inqFilter = "open";
  loaders.inquiries = async (refresh, openId) => {
    const box = panel("inquiries");
    if (!box.dataset.ready) {
      box.dataset.ready = "1";
      box.innerHTML = `
        <p class="muted small">고객이 시설 화면에서 남긴 문의예요. 시설 담당자가 지정된 시설은 담당자가 마이페이지에서 답변해요.
          관리자가 답변하면 "시니어 케어" 이름으로 보여요. 담당자 지정: [시설 정보] 탭에서 시설을 고른 뒤 맨 아래 "시설 담당자".</p>
        <div class="seg" role="radiogroup">
          <button type="button" class="active" data-inq-filter="open">답변 필요</button>
          <button type="button" data-inq-filter="">전체</button>
        </div>
        <div id="inqRows"></div>`;
      box.querySelector(".seg").onclick = (e) => {
        const b = e.target.closest("[data-inq-filter]");
        if (!b) return;
        inqFilter = b.dataset.inqFilter;
        box.querySelectorAll("[data-inq-filter]").forEach((x) => x.classList.toggle("active", x === b));
        loaders.inquiries(true);
      };
      Inquiry.bindReplies(box, (id) => { loadStats(); return loaders.inquiries(true, id); });
    } else if (!refresh) return;
    const rows = $("#inqRows");
    try {
      const list = await Inquiry.list({ status: inqFilter || undefined, limit: 100 });
      const sent = openId && !list.some((i) => i.id === openId) ? `<p class="save-ok">✅ 답변을 보냈어요. [전체]에서 다시 볼 수 있어요.</p>` : "";
      rows.innerHTML = sent + (list.length
        ? list.map((i) => Inquiry.card(i, "admin", { open: i.id === openId })).join("")
        : `<div class="empty-box"><p>${inqFilter ? "답변할 문의가 없어요. 👍" : "아직 문의가 없어요."}</p></div>`);
    } catch (e) {
      rows.innerHTML = `<p class="form-error">${esc(e.message)}${/준비/.test(e.message) ? " — Supabase에서 <code>supabase/05-inquiries.sql</code>을 먼저 실행해 주세요." : ""}</p>`;
    }
  };

  // 시설 담당자 신청 심사 (supabase/07-manager-applications.sql)
  let appFilter = "pending";
  const APP_STATUS = { pending: `<span class="badge-warn">심사 중</span>`, approved: `<span class="badge-ok">승인</span>`, rejected: `<span class="badge-warn">반려</span>` };
  const TYPE_LABEL = (t) => SH.TYPES[t]?.label || "";
  // 자동 파기 예정일: 반려 후 1년 / 담당 해제 후 1년
  const purgeDate = (a) => {
    const from = a.status === "rejected" ? a.decided_at : a.status === "approved" ? a.ended_at : null;
    if (!from) return "";
    const d = new Date(from); d.setFullYear(d.getFullYear() + 1);
    return d.toLocaleDateString("ko-KR");
  };
  loaders.applications = async (refresh) => {
    const box = panel("applications");
    if (!box.dataset.ready) {
      box.dataset.ready = "1";
      box.innerHTML = `
        <p class="muted small">사업자등록증의 상호·대표자·주소가 신청한 시설과 맞는지 확인하고 승인해 주세요. 직원이 신청했다면 필요 시 전화로 확인하세요.
          승인하면 바로 그 시설의 담당자로 지정되고, 신청자에게 결과 메일이 가요.</p>
        <div class="seg" role="radiogroup">
          <button type="button" class="active" data-app-filter="pending">심사 중</button>
          <button type="button" data-app-filter="">전체</button>
        </div>
        <div id="appRows"></div>`;
      box.querySelector(".seg").onclick = (e) => {
        const b = e.target.closest("[data-app-filter]");
        if (!b) return;
        appFilter = b.dataset.appFilter;
        box.querySelectorAll("[data-app-filter]").forEach((x) => x.classList.toggle("active", x === b));
        loaders.applications(true);
      };
      box.addEventListener("click", async (e) => {
        const doc = e.target.closest("[data-doc]");
        if (doc) {
          const win = window.open("", "_blank");
          const { data, error } = await c.storage.from("manager-docs").createSignedUrl(doc.dataset.doc, 300);
          if (error || !data?.signedUrl) { win?.close(); alert("서류를 열지 못했어요"); return; }
          if (win) win.location = data.signedUrl;
          else doc.insertAdjacentHTML("afterend", ` <a href="${esc(data.signedUrl)}" target="_blank" rel="noopener">서류 열기</a>`);
          return;
        }
        const dec = e.target.closest("[data-decide]");
        if (!dec) return;
        const approve = dec.dataset.decide === "approve";
        let note = null;
        if (approve) {
          if (!confirm(`${dec.dataset.label} 신청을 승인할까요?\n바로 그 시설의 담당자로 지정돼요.`)) return;
        } else {
          note = prompt("반려 사유를 적어 주세요. 신청자에게 메일로 보내져요.\n(예: 사업자등록증의 상호가 신청한 시설과 달라요)");
          if (note == null) return;
          if (!note.trim()) return alert("반려 사유를 적어 주세요");
        }
        dec.disabled = true;
        const { error } = await c.rpc("admin_decide_application", { p_id: Number(dec.dataset.id), p_approve: approve, p_note: note });
        if (error) { alert(fail(error, "처리하지 못했어요")); dec.disabled = false; return; }
        loadStats();
        loaders.applications(true);
      });
    } else if (!refresh) return;
    const rows = $("#appRows");
    rows.innerHTML = `<p class="muted">불러오는 중…</p>`;
    let q = c.from("manager_applications").select("*").order("created_at", { ascending: false }).limit(100);
    if (appFilter) q = q.eq("status", appFilter);
    const { data, error } = await q;
    if (error) { rows.innerHTML = `<p class="form-error">${esc(fail(error, "불러오지 못했어요"))} — Supabase에서 <code>supabase/07-manager-applications.sql</code>을 먼저 실행해 주세요.</p>`; return; }
    rows.innerHTML = data.length ? data.map((a) => {
      const label = `${a.applicant_name} (${a.facility_name || a.facility_id})`;
      const url = `facility.html?id=${encodeURIComponent(a.facility_id)}${a.region ? `&r=${encodeURIComponent(a.region)}` : ""}`;
      return `
      <div class="review">
        <div class="review-head">${APP_STATUS[a.status] || ""} <b><a href="${url}" target="_blank" rel="noopener">${esc(a.facility_name || a.facility_id)}</a></b>
          <span class="muted small">${esc(TYPE_LABEL(a.facility_type))} · ${esc(a.region || "")}</span></div>
        <table class="info-table app-table">
          <tr><th>신청자</th><td>${esc(a.applicant_name)} · ${esc(a.position)}</td></tr>
          <tr><th>연락처</th><td><a href="tel:${esc(a.phone)}">${esc(a.phone)}</a> · ${esc(a.email)}</td></tr>
          <tr><th>사업자등록번호</th><td>${esc(a.biz_no)}</td></tr>
          <tr><th>사업자등록증</th><td><button class="btn-link" type="button" data-doc="${esc(a.doc_path)}">서류 보기 (새 창)</button></td></tr>
          ${a.message ? `<tr><th>남긴 말</th><td>${esc(a.message).replace(/\n/g, "<br>")}</td></tr>` : ""}
          <tr><th>신청·동의</th><td>${dt(a.created_at)} · 약관 ${esc(a.terms_version)} 동의</td></tr>
          ${a.status !== "pending" ? `<tr><th>심사</th><td>${dt(a.decided_at)}${a.admin_note ? ` · ${esc(a.admin_note)}` : ""}</td></tr>` : ""}
          ${purgeDate(a) ? `<tr><th>보관</th><td>${a.status === "approved" ? `담당 해제 ${new Date(a.ended_at).toLocaleDateString("ko-KR")} · ` : ""}${purgeDate(a)}에 자동 파기</td></tr>` : ""}
        </table>
        <div class="admin-actions">
          ${a.status !== "approved" ? `<button class="btn btn-primary" type="button" data-decide="approve" data-id="${a.id}" data-label="${esc(label)}">승인</button>` : ""}
          ${a.status !== "rejected" ? `<button class="btn btn-danger" type="button" data-decide="reject" data-id="${a.id}" data-label="${esc(label)}">${a.status === "approved" ? "승인 취소(담당 해제)" : "반려"}</button>` : ""}
        </div>
      </div>`;
    }).join("") : `<div class="empty-box"><p>${appFilter ? "심사할 신청이 없어요. 👍" : "아직 신청이 없어요."}</p></div>`;
  };

  // 시설 정보 (js/admin-facility.js)
  loaders.contacts = () => window.AdminContacts.open(panel("contacts"), { c, fail, dt });
  loaders.facility = (refresh) => window.AdminFacility.open(panel("facility"), { c, fail, dt, refresh });

  // ---------- 간병 (supabase/11-caregiving.sql): 간병인 심사 · 간병 요청 ----------
  let careView = "pending";
  const CG_STATUS = { pending: `<span class="badge-warn">심사 중</span>`, approved: `<span class="badge-ok">승인</span>`,
    rejected: `<span class="badge-warn">반려</span>`, suspended: `<span class="badge-warn">활동 정지</span>` };
  loaders.care = async (refresh) => {
    const box = panel("care");
    if (!box.dataset.ready) {
      box.dataset.ready = "1";
      box.innerHTML = `
        <p class="muted small">간병인은 자격증·신분 확인 서류를 보고 승인해 주세요. 승인하면 간병 요청을 보고 지원할 수 있고, 결과 메일이 가요.</p>
        <div class="seg" role="radiogroup">
          <button type="button" class="active" data-care-view="pending">간병인 심사</button>
          <button type="button" data-care-view="caregivers">전체 간병인</button>
          <button type="button" data-care-view="requests">간병 요청</button>
          <button type="button" data-care-view="reviews">간병 후기</button>
        </div>
        <div id="careRows"></div>`;
      box.querySelector(".seg").onclick = (e) => {
        const b = e.target.closest("[data-care-view]");
        if (!b) return;
        careView = b.dataset.careView;
        box.querySelectorAll("[data-care-view]").forEach((x) => x.classList.toggle("active", x === b));
        loaders.care(true);
      };
      box.addEventListener("click", async (e) => {
        const doc = e.target.closest("[data-cg-doc]");
        if (doc) {
          const win = window.open("", "_blank");
          const { data, error } = await c.storage.from("caregiver-docs").createSignedUrl(doc.dataset.cgDoc, 300);
          if (error || !data?.signedUrl) { win?.close(); alert("서류를 열지 못했어요"); return; }
          if (win) win.location = data.signedUrl;
          else doc.insertAdjacentHTML("afterend", ` <a href="${esc(data.signedUrl)}" target="_blank" rel="noopener">서류 열기</a>`);
          return;
        }
        const dec = e.target.closest("[data-cg-decide]");
        if (dec) {
          const st = dec.dataset.cgDecide;
          let note = null;
          if (st === "approved") {
            if (!confirm(`${dec.dataset.label} 간병인을 승인할까요?`)) return;
          } else {
            note = prompt(st === "rejected" ? "반려 사유를 적어 주세요. 간병인에게 메일로 보내져요." : "활동 정지 사유를 적어 주세요. 간병인에게 메일로 보내져요.");
            if (note == null) return;
            if (!note.trim()) return alert("사유를 적어 주세요");
          }
          dec.disabled = true;
          const { error } = await c.rpc("admin_decide_caregiver", { p_user_id: dec.dataset.id, p_status: st, p_note: note });
          if (error) { alert(fail(error, "처리하지 못했어요")); dec.disabled = false; return; }
          loadStats();
          return loaders.care(true);
        }
        const rv = e.target.closest("[data-care-review]");
        if (rv) {
          const act = rv.dataset.crAct;
          if (act === "delete" && !confirm("이 간병 후기를 지울까요? 되돌릴 수 없어요.")) return;
          const { error } = await c.rpc("admin_care_review_action", { p_id: Number(rv.dataset.careReview), p_action: act });
          if (error) return alert(fail(error, "처리하지 못했어요"));
          return loaders.care(true);
        }
        const cancel = e.target.closest("[data-care-cancel]");
        if (cancel) {
          if (!confirm("이 간병 요청을 취소(내리기)할까요?")) return;
          const { error } = await c.rpc("care_request_set_status", { p_id: Number(cancel.dataset.careCancel), p_status: "cancelled" });
          if (error) return alert(fail(error, "처리하지 못했어요"));
          loadStats();
          loaders.care(true);
        }
      });
    } else if (!refresh) return;
    const rows = $("#careRows");
    rows.innerHTML = `<p class="muted">불러오는 중…</p>`;
    if (careView === "reviews") {
      const { data, error } = await c.from("care_reviews").select("*, caregivers(name)").order("created_at", { ascending: false }).limit(100);
      if (error) { rows.innerHTML = `<p class="form-error">${esc(fail(error, "불러오지 못했어요"))} — Supabase에서 <code>supabase/12-caregiving-2.sql</code>을 먼저 실행해 주세요.</p>`; return; }
      rows.innerHTML = data.length ? data.map((v) => `
        <div class="review${v.hidden ? " is-hidden" : ""}">
          <div class="review-head">${Care.stars(v.rating)} <b>간병인 ${esc(v.caregivers?.name || "")}</b> <span class="muted small">${dt(v.created_at)} · 요청 ${v.request_id}번</span>
            ${v.hidden ? `<span class="badge-warn">숨김</span>` : ""}</div>
          <p>${esc(v.body).replace(/\n/g, "<br>")}</p>
          <div class="admin-actions">
            <button class="btn btn-outline" type="button" data-care-review="${v.id}" data-cr-act="${v.hidden ? "show" : "hide"}">${v.hidden ? "다시 보이기" : "숨기기"}</button>
            <button class="btn-link danger" type="button" data-care-review="${v.id}" data-cr-act="delete">삭제</button>
          </div>
        </div>`).join("") : `<div class="empty-box"><p>아직 간병 후기가 없어요.</p></div>`;
      return;
    }
    if (careView === "requests") {
      const { data, error } = await c.from("care_requests").select("*").order("created_at", { ascending: false }).limit(100);
      if (error) { rows.innerHTML = `<p class="form-error">${esc(fail(error, "불러오지 못했어요"))} — Supabase에서 <code>supabase/11-caregiving.sql</code>을 먼저 실행해 주세요.</p>`; return; }
      rows.innerHTML = data.length ? data.map((r) => `
        <div class="review care-card">
          <div class="review-head"><span class="${r.status === "open" ? "badge-warn" : "badge-ok"}">${esc(Care.L.request[r.status])}</span>
            <b>${esc(r.region)} ${esc(r.district || "")}</b> · ${esc(Care.L.care[r.care_type])} <span class="muted small">${dt(r.created_at)} 등록</span></div>
          <details><summary class="small">요청 내용 보기</summary>${Care.requestTable(r, { contact: { name: r.contact_name, phone: r.contact_phone } })}</details>
          ${r.status === "open" || r.status === "matched" ? `<div class="admin-actions"><button class="btn-link danger" type="button" data-care-cancel="${r.id}">요청 내리기</button></div>` : ""}
        </div>`).join("") : `<div class="empty-box"><p>아직 간병 요청이 없어요.</p></div>`;
      return;
    }
    let q = c.from("caregivers").select("*").order("created_at", { ascending: false }).limit(100);
    if (careView === "pending") q = q.eq("status", "pending");
    const { data, error } = await q;
    if (error) { rows.innerHTML = `<p class="form-error">${esc(fail(error, "불러오지 못했어요"))} — Supabase에서 <code>supabase/11-caregiving.sql</code>을 먼저 실행해 주세요.</p>`; return; }
    rows.innerHTML = data.length ? data.map((g) => `
      <div class="review">
        <div class="review-head">${CG_STATUS[g.status] || ""} <b>${esc(g.name)}</b>
          <span class="muted small">${g.gender === "여" ? "여성" : "남성"} · ${esc(g.birth_year)}년생 · 경력 ${esc(g.career_years)}년</span></div>
        <table class="info-table app-table">
          <tr><th>연락처</th><td><a href="tel:${esc(g.phone)}">${esc(g.phone)}</a> · ${esc(g.email)}</td></tr>
          <tr><th>지역</th><td>${g.regions.map(esc).join(", ")} · ${g.work_types.map((w) => esc(Care.WORK[w] || w)).join(", ")}</td></tr>
          <tr><th>자격</th><td>${g.licenses.length ? g.licenses.map(esc).join(", ") : "없음"}</td></tr>
          ${g.skills.length ? `<tr><th>잘하는 돌봄</th><td>${g.skills.map(esc).join(", ")}</td></tr>` : ""}
          ${g.intro ? `<tr><th>소개</th><td>${esc(g.intro).replace(/\n/g, "<br>")}</td></tr>` : ""}
          <tr><th>서류</th><td>${g.doc_path ? `<button class="btn-link" type="button" data-cg-doc="${esc(g.doc_path)}">서류 보기 (새 창)</button>` : "없음"}</td></tr>
          <tr><th>신청</th><td>${dt(g.updated_at)} · 약관 ${esc(g.terms_version)} 동의${g.decided_at ? ` · 처리 ${dt(g.decided_at)}` : ""}${g.admin_note ? ` · ${esc(g.admin_note)}` : ""}</td></tr>
        </table>
        <div class="admin-actions">
          ${g.status !== "approved" ? `<button class="btn btn-primary" type="button" data-cg-decide="approved" data-id="${esc(g.user_id)}" data-label="${esc(g.name)}">승인</button>` : ""}
          ${g.status === "pending" ? `<button class="btn btn-danger" type="button" data-cg-decide="rejected" data-id="${esc(g.user_id)}" data-label="${esc(g.name)}">반려</button>` : ""}
          ${g.status === "approved" ? `<button class="btn btn-danger" type="button" data-cg-decide="suspended" data-id="${esc(g.user_id)}" data-label="${esc(g.name)}">활동 정지</button>` : ""}
        </div>
      </div>`).join("") : `<div class="empty-box"><p>${careView === "pending" ? "심사할 간병인이 없어요. 👍" : "아직 등록한 간병인이 없어요."}</p></div>`;
  };

  loadStats();
  purgeExpired().catch(() => {});
  showTab("inquiries");
})();
