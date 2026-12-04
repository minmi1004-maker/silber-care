// 내 문의함: 내가 시설에 남긴 문의와 답변
(async () => {
  const { $, esc } = SH;
  SH.renderChrome("inquiries");
  const main = $("#page");
  if (!SH.authEnabled()) { main.innerHTML = `<p class="form-error">지금은 문의 기능을 쓸 수 없어요.</p>`; return; }
  let me = await SH.currentUser();
  SH.onAuthChange((u) => { if ((u?.id || null) !== (me?.id || null)) location.reload(); });
  main.innerHTML = `<p class="crumb"><a href="index.html">홈</a> › 내 문의함</p><h1>내 문의함</h1><div id="box"></div>`;
  const box = $("#box");
  if (!me) return Inquiry.loginBox(box, "<b>내 문의를 보려면 로그인해 주세요.</b>");
  async function load(openId) {
    try {
      const list = await Inquiry.list({ userId: me.id, limit: 100 });
      box.innerHTML = `
        <p class="muted small">${esc(SH.userLabel(me))}님 · <button class="btn-link" id="logoutBtn" type="button">로그아웃</button></p>
        ${list.length
          ? list.map((i) => Inquiry.card(i, "customer", { open: i.id === openId })).join("")
          : `<p class="muted">아직 남긴 문의가 없어요. 시설 화면의 <b>💬 문의하기</b> 버튼으로 문의할 수 있어요.</p>`}`;
      $("#logoutBtn").onclick = () => SH.logout();
    } catch (e) {
      box.innerHTML = `<p class="form-error">${esc(e.message)}</p>`;
    }
  }
  Inquiry.bindReplies(box, load);
  load();
})();
