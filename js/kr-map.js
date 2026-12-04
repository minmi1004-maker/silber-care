// 시·도 지도 선택 (검색 화면): 마우스를 올리면 색이 바뀌고 지역 이름·시설 수가 보이며, 누르면 그 시·도를 골라요.
// 지도 모양: js/kr-map-data.js (MapSVG, CC BY 4.0)
// 사용: const map = KrMap.mount(상자, { counts: Map(시·도 → 시설 수), onPick: (시·도 또는 "") => {} })
//       map.setSelected("서울") / map.setPicked(["경기", "서울"])
window.KrMap = (() => {
  const NS = "http://www.w3.org/2000/svg";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  function mount(box, { counts = new Map(), onPick = () => {} } = {}) {
    const data = window.KR_MAP;
    if (!data) return null;
    const [, , vw, vh] = data.viewBox.split(" ").map(Number);
    box.classList.add("kr-map");
    box.innerHTML = `
      <p class="kr-map-hint">지도에서 시·도를 눌러 고르세요</p>
      <svg viewBox="${data.viewBox}" role="group" aria-label="지도에서 시·도 고르기">
        <g class="kr-regions">${data.regions.map((r, i) => {
          const n = counts.get(r.key) || 0;
          return `<path id="kr-${i}" class="kr-region${n ? "" : " off"}" d="${r.d}" data-key="${esc(r.key)}"
            ${n ? `tabindex="0" role="button" aria-label="${esc(r.name)}, 시설 ${n}곳"` : `aria-hidden="true"`}></path>`;
        }).join("")}</g>
        <use class="kr-hover-line" href="" />
      </svg>
      <div class="kr-tip" hidden></div>
      <p class="kr-map-credit">지도: <a href="https://mapsvg.com/maps/south-korea" target="_blank" rel="noopener">MapSVG</a> (CC BY 4.0)</p>`;

    const svg = box.querySelector("svg"), tip = box.querySelector(".kr-tip"), line = box.querySelector(".kr-hover-line");
    const byKey = new Map(data.regions.map((r, i) => [r.key, { ...r, el: box.querySelector(`#kr-${i}`) }]));
    let selected = "", hovered = "";

    // 지역 이름표: 그 지역 가운데 위에 띄워요
    function showTip(key) {
      const r = byKey.get(key);
      if (!r) { tip.hidden = true; return; }
      const b = r.el.getBBox();
      const n = counts.get(key) || 0;
      tip.innerHTML = `<b>${esc(r.name)}</b><span>${n ? `시설 ${n.toLocaleString("ko-KR")}곳` : "시설 없음"}</span>`;
      tip.style.left = `${((b.x + b.width / 2) / vw) * 100}%`;
      tip.style.top = `${(b.y / vh) * 100}%`;
      tip.classList.toggle("below", b.y / vh < 0.12);
      tip.hidden = false;
    }
    function hover(key) {
      hovered = key;
      box.querySelectorAll(".kr-region.hover").forEach((el) => el.classList.remove("hover"));
      const r = byKey.get(key);
      if (r) {
        r.el.classList.add("hover");
        line.setAttribute("href", `#${r.el.id}`);
      } else line.setAttribute("href", "");
      showTip(key || selected);
    }
    function pick(key) {
      if (!key || !counts.get(key)) return;
      onPick(key === selected ? "" : key); // 같은 지역을 다시 누르면 선택 해제
    }

    svg.addEventListener("pointerover", (e) => {
      const el = e.target.closest(".kr-region");
      if (el) hover(el.dataset.key);
    });
    svg.addEventListener("pointerleave", () => hover(""));
    svg.addEventListener("click", (e) => {
      const el = e.target.closest(".kr-region");
      if (el) pick(el.dataset.key);
    });
    svg.addEventListener("focusin", (e) => { if (e.target.dataset.key) hover(e.target.dataset.key); });
    svg.addEventListener("focusout", () => hover(""));
    svg.addEventListener("keydown", (e) => {
      if ((e.key === "Enter" || e.key === " ") && e.target.dataset.key) { e.preventDefault(); pick(e.target.dataset.key); }
    });

    return {
      setSelected(key) {
        selected = byKey.has(key) ? key : "";
        byKey.forEach((r, k) => {
          r.el.classList.toggle("on", k === selected);
          if (r.el.hasAttribute("role")) r.el.setAttribute("aria-pressed", String(k === selected));
        });
        if (!hovered) showTip(selected);
      },
      setPicked(keys) {
        const set = new Set(keys);
        byKey.forEach((r, k) => r.el.classList.toggle("picked", set.has(k)));
      },
    };
  }

  return { mount };
})();
