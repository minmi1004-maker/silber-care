// 내 주변에서 찾기 공통 (Near) — 2026-12-23
// 지금 위치(휴대폰 GPS, PC는 와이파이·IP라 덜 정확)로 반경 안의 시설을 가까운 순으로.
// 위치는 화면 안에서만 쓰고 서버·주소창 어디에도 저장하지 않아요 (주소에는 반경 ?near=3 만).
// 장기요양기관 좌표(xy)는 scripts/add-geo.mjs 가 미리 넣어 둠. 시·도 범위(bbox)로 가까운 시·도 파일만 받아요.
// 쓰는 곳: js/search.js(시설 찾기 5곳), js/service.js(서비스로 신청), js/welfare-apply.js(복지용구 신청), js/match.js(맞춤 찾기)
window.Near = (() => {
  const RADII = [1, 3, 5, 10, 20];
  const HINT = "지금 계신 위치로 가까운 곳부터 보여 드려요. 위치는 저장하지 않아요.";
  const toRad = (d) => (d * Math.PI) / 180;
  function distKm(a, b) {
    const dLat = toRad(b[0] - a[0]), dLng = toRad(b[1] - a[1]);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLng / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(h));
  }
  const kmText = (d) => (d < 1 ? `${Math.max(10, Math.round(d * 100) * 10)}m` : `${d.toFixed(1)}km`);

  let lastPos = null; // 한 화면 안에서 반경만 바꿀 때 다시 묻지 않게
  const getPos = () => new Promise((res, rej) => {
    if (!navigator.geolocation) return rej(new Error("이 브라우저는 위치 찾기를 지원하지 않아요. 지역을 골라 찾아 주세요."));
    navigator.geolocation.getCurrentPosition((p) => res((lastPos = [p.coords.latitude, p.coords.longitude])), (e) => rej(new Error(
      e.code === 1 ? "위치 사용이 꺼져 있어요. 브라우저·기기 설정에서 이 사이트의 위치를 허용하거나, 지역을 골라 찾아 주세요."
        : "지금 위치를 찾지 못했어요. 잠시 후 다시 눌러 주시거나, 지역을 골라 찾아 주세요.")), { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 });
  });

  // 좌표 자료가 있는지 (없으면 버튼을 숨겨요)
  async function ready() {
    try { return Object.values((await SH.ltcIndex()).regions).some((r) => r.bbox); } catch { return false; }
  }
  // 반경 안에 걸치는 시·도 이름 (types 중 하나라도 있는 시·도만)
  async function regionsNear(pos, r, types) {
    const idx = await SH.ltcIndex();
    const dLat = r / 111, dLng = r / (111 * Math.cos(toRad(pos[0])));
    return Object.entries(idx.regions).filter(([, m]) => m.bbox && types.some((t) => m[t] > 0) &&
      pos[0] + dLat >= m.bbox[0] && pos[0] - dLat <= m.bbox[2] && pos[1] + dLng >= m.bbox[1] && pos[1] - dLng <= m.bbox[3]).map(([k]) => k);
  }
  // 시설 목록에 거리(dist)를 붙이고 반경 안만 남겨요 (xy 가 없는 시설은 빠짐)
  const within = (list, pos, r, xyOf = (f) => f.xy) => list.filter((f) => {
    const xy = xyOf(f);
    if (!xy) return false;
    f.dist = distKm(pos, xy);
    return f.dist <= r;
  });

  // 버튼 줄 그리기: where 앞에 넣어요. onFind({pos, r}) 는 찾기를 마친 뒤 돌려줄 문구(없으면 기본)를 돌려줘도 돼요
  function mount(where, { onFind, radius = 3 } = {}) {
    where.insertAdjacentHTML("beforebegin", `
      <div class="near-row">
        <button type="button" class="btn btn-outline near-btn">📍 내 주변에서 찾기</button>
        <label class="near-r">반경 <select>${RADII.map((x) => `<option value="${x}" ${x === radius ? "selected" : ""}>${x}km</option>`).join("")}</select></label>
        <p class="near-msg muted small" aria-live="polite">${HINT}</p>
      </div>`);
    const row = where.previousElementSibling;
    const btn = row.querySelector("button"), sel = row.querySelector("select"), msg = row.querySelector(".near-msg");
    let on = false;
    async function run(fresh) {
      const r = Number(sel.value) || 3;
      btn.disabled = true;
      msg.textContent = "위치를 찾는 중…";
      try {
        const pos = !fresh && lastPos ? lastPos : await getPos();
        msg.textContent = "가까운 시설을 찾는 중…";
        await onFind({ pos, r });
        on = true;
        msg.textContent = `내 위치에서 ${r}km 안을 가까운 순으로 보여 드려요. 반경을 바꾸면 다시 찾아요.`;
      } catch (e) {
        console.error(e);
        msg.textContent = e.message || "가까운 시설을 찾지 못했어요. 지역을 골라 찾아 주세요.";
      } finally { btn.disabled = false; }
    }
    btn.addEventListener("click", () => run(true));
    sel.addEventListener("change", () => { if (on) run(false); });
    return {
      row, run,
      get radius() { return Number(sel.value) || 3; },
      set radius(v) { if (RADII.includes(Number(v))) sel.value = String(v); },
      // 지역으로 찾으면 '내 주변' 끄기
      reset() { on = false; msg.textContent = HINT; },
    };
  }
  // ?near=3 으로 들어왔고 위치를 이미 허락했으면 바로 찾아요 (허락 전이면 버튼을 눌러야 물어봄)
  async function autoStart(ui) {
    const r = Number(SH.params().get("near"));
    if (!r) return false;
    ui.radius = r;
    const perm = await navigator.permissions?.query({ name: "geolocation" }).catch(() => null);
    if (perm?.state !== "granted") return false;
    await ui.run(true);
    return true;
  }

  return { RADII, HINT, distKm, kmText, getPos, ready, regionsNear, within, mount, autoStart };
})();
