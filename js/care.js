// 간병 매칭 공통 (supabase/11-caregiving.sql): 선택지 이름, 요청·지원 카드, 선택 칸
window.Care = (() => {
  const { esc } = SH;
  const TERMS_VERSION = "2026-12-04";
  const REGIONS = ["서울", "경기", "인천", "강원", "대전", "세종", "충북", "충남", "전북", "경북", "대구", "전남", "광주", "경남", "부산", "울산", "제주"]; // SH.REGION_ORDER 와 같은 순서
  const L = {
    place: { hospital: "병원", nursing_hospital: "요양병원", home: "집 (재택)", etc: "기타" },
    care: { "24h": "24시간 상주", hourly: "시간제" },
    mobility: { walk: "혼자 거동 가능", assist: "부축 필요", bed: "누워 지냄 (와상)" },
    dementia: { none: "없음", mild: "가벼움", severe: "심함" },
    pref: { any: "상관없음", 여: "여성", 남: "남성" },
    proposal: { sent: "지원함", accepted: "선택됨", declined: "마감", withdrawn: "지원 취소" },
    request: { open: "간병인 찾는 중", matched: "간병인 선택됨", done: "간병 완료", cancelled: "요청 취소" },
  };
  const NEEDS = ["기저귀", "식사 보조", "석션", "콧줄(L-tube)", "욕창 관리", "산소 치료", "재활 운동", "투석", "감염 질환", "야간 보호"];
  const LICENSES = ["요양보호사", "간호조무사", "간병사", "사회복지사", "간호사", "기타 자격"];
  const SKILLS = ["치매", "석션", "욕창 관리", "콧줄(L-tube)", "재활", "중환자", "수술 후 회복", "호스피스", "외국어"];
  const WORK = { "24h": "24시간 상주", hourly: "시간제" };

  const won = (n) => (n == null ? "" : `${Number(n).toLocaleString("ko-KR")}원`);
  const rateLabel = (careType) => (careType === "hourly" ? "시간당" : "하루");
  const date = (d) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString("ko-KR", { month: "long", day: "numeric", weekday: "short" }) : "");
  const period = (r) => `${date(r.start_date)} ~ ${r.end_date ? date(r.end_date) : "기간 미정"}`;
  const tags = (arr) => (arr?.length ? `<div class="tags">${arr.map((x) => `<span class="tag">${esc(x)}</span>`).join("")}</div>` : "");

  // 체크 칩 묶음: name, 선택지 [[값, 이름]] 또는 [값], 선택된 값들
  const picks = (name, options, selected = [], type = "checkbox") => `<div class="picks">${options.map((o) => {
    const [v, label] = Array.isArray(o) ? o : [o, o];
    return `<label class="pick"><input type="${type}" name="${name}" value="${esc(v)}"${selected.includes(v) ? " checked" : ""} /><span>${esc(label)}</span></label>`;
  }).join("")}</div>`;
  const picked = (form, name) => [...form.querySelectorAll(`[name="${name}"]:checked`)].map((x) => x.value);

  // 간병 요청 요약 표 (보호자·간병인 공통). r: care_requests 행 또는 care_jobs 행
  function requestTable(r, { contact = null } = {}) {
    return `<table class="info-table care-table">
      <tr><th>장소</th><td>${esc(L.place[r.place_type] || "")} · ${esc(r.region)} ${esc(r.district || "")}${r.place_name ? ` · <b>${esc(r.place_name)}</b>` : ""}</td></tr>
      <tr><th>기간</th><td>${period(r)}</td></tr>
      <tr><th>형태</th><td>${esc(L.care[r.care_type] || "")}${r.hours ? ` (${esc(r.hours)})` : ""}</td></tr>
      <tr><th>환자</th><td>${r.patient_gender === "여" ? "여성" : "남성"} · ${esc(r.patient_age)}세 · ${esc(L.mobility[r.mobility] || "")} · 치매 ${esc(L.dementia[r.dementia] || "")}</td></tr>
      ${r.needs?.length ? `<tr><th>필요한 돌봄</th><td>${tags(r.needs)}</td></tr>` : ""}
      ${r.condition ? `<tr><th>상태</th><td>${esc(r.condition).replace(/\n/g, "<br>")}</td></tr>` : ""}
      <tr><th>희망 간병인</th><td>${esc(L.pref[r.pref_gender] || "상관없음")}${r.budget ? ` · 희망 금액 ${rateLabel(r.care_type)} ${won(r.budget)}` : ""}</td></tr>
      ${r.message ? `<tr><th>요청 사항</th><td>${esc(r.message).replace(/\n/g, "<br>")}</td></tr>` : ""}
      ${contact ? `<tr><th>보호자 연락처</th><td><b>${esc(contact.name)}</b> · <a href="tel:${esc(contact.phone)}">📞 ${esc(contact.phone)}</a></td></tr>` : ""}
    </table>`;
  }

  const stars = (n) => { const k = Math.round(Number(n) || 0); return `<span class="stars">${"★".repeat(k)}${"☆".repeat(5 - k)}</span>`; };

  // 간병 후기 목록
  const reviewList = (rows) => rows.length ? rows.map((v) => `
      <div class="care-review"><div>${stars(v.rating)} <span class="muted small">${esc(new Date(v.created_at).toLocaleDateString("ko-KR"))}</span>${v.hidden ? ` <span class="badge-warn">숨김</span>` : ""}</div>
        <p class="small">${esc(v.body).replace(/\n/g, "<br>")}</p></div>`).join("") : `<p class="muted small">아직 후기가 없어요.</p>`;

  // 간병인 소개 (보호자가 보는 지원 카드)
  function caregiverInfo(p) {
    return `<p><b>${esc(p.caregiver_name)}</b> <span class="muted small">${esc(p.gender === "여" ? "여성" : "남성")} · ${esc(p.age_band)} · 경력 ${esc(p.career_years)}년</span></p>
      ${p.rating_count ? `<p class="small">${stars(p.rating_avg)} <b>${esc(p.rating_avg)}</b> <span class="muted">후기 ${esc(p.rating_count)}개</span>
        ${p.proposal_id ? `<button class="btn-link" type="button" data-reviews="${p.proposal_id}">후기 보기</button>` : ""}</p><div class="care-reviews" hidden></div>`
        : `<p class="small muted">아직 간병 후기가 없어요</p>`}
      ${p.licenses?.length ? `<p class="small">자격: ${p.licenses.map(esc).join(", ")}</p>` : ""}
      ${tags(p.skills)}
      ${p.intro ? `<p class="small">${esc(p.intro).replace(/\n/g, "<br>")}</p>` : ""}`;
  }

  const fail = (e, fallback) => {
    if (e?.code === "P0001") return e.message;
    if (/care_|caregiver|function .* does not exist|schema cache/i.test(e?.message || "")) return "간병 기능을 준비하고 있어요. 잠시 후 다시 시도해 주세요";
    return SH.friendlyError(e, fallback);
  };

  return { TERMS_VERSION, REGIONS, L, NEEDS, LICENSES, SKILLS, WORK, won, rateLabel, date, period, tags, picks, picked, requestTable, caregiverInfo, stars, reviewList, fail };
})();
