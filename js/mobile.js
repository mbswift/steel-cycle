'use strict';
// ===== v6：移动端适配——方向、横屏触控布局、防缩放、小地图位置 =====
(function () {
  const body = document.body;
  const isPhone = () => matchMedia('(pointer:coarse)').matches && !matchMedia('(hover:hover)').matches;
  function orient() {
    const land = innerWidth > innerHeight;
    body.classList.toggle('is-phone', isPhone());
    body.classList.toggle('land', land); body.classList.toggle('port', !land);
    body.classList.toggle('short', land && innerHeight <= 500);
    // 极小横屏（高度不足以容纳战场）时提示旋转
    const tiny = body.classList.contains('is-touch') && land && innerHeight < 300;
    let o = $('#rotate-tip');
    if (tiny && !o) { o = el('div', '', '<div class="rt-ic">📱</div><b>屏幕高度不足</b><span>请将手机旋转为竖屏，或退出分屏后继续</span>'); o.id = 'rotate-tip'; document.body.appendChild(o); }
    if (o) o.classList.toggle('on', tiny);
  }
  let rt = 0;
  const relayout = () => { orient(); clearTimeout(rt); rt = setTimeout(() => { orient(); if (UI.cur === 'battle') UI.fitCanvas(); }, 180); };
  addEventListener('resize', relayout); addEventListener('orientationchange', relayout);
  if (window.visualViewport) visualViewport.addEventListener('resize', relayout);
  orient();
  // 防止 iOS 双指缩放 / 双击缩放 / 页面回弹
  ['gesturestart', 'gesturechange'].forEach(t => document.addEventListener(t, e => e.preventDefault(), { passive: false }));
  let lastT = 0;
  document.addEventListener('touchend', e => { const n = Date.now(); if (n - lastT < 300 && !e.target.closest('input,select,textarea')) e.preventDefault(); lastT = n; }, { passive: false });
  document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); else if (!e.target.closest('.select-body,.map-scroll,.build,.modal-box,.lobby-body,.title-content,#scr-title,.cx-body')) e.preventDefault(); }, { passive: false });
  document.addEventListener('contextmenu', e => { if (body.classList.contains('is-touch')) e.preventDefault(); });

  // 横屏触控：小地图移到棋盘左上（摇杆上方），不与右侧按钮重叠
  const _pm = UI.placeMinimap;
  UI.placeMinimap = function () {
    _pm.apply(this, arguments);
    if (!body.classList.contains('is-touch') || innerWidth <= innerHeight) return;
    const mm = $('#minimap'), st = $('#stage'), bd = $('#board'); const sr = st.getBoundingClientRect(), br = bd.getBoundingClientRect();
    const sideW = br.left - sr.left; if (sideW < 70) { Battle.miniMode = 'canvas'; mm.style.display = 'none'; mm._on = false; return; }
    const size = Math.floor(Math.min(96, sideW - 20, sr.height - 150)); if (size < 50) { Battle.miniMode = 'canvas'; mm.style.display = 'none'; mm._on = false; return; }
    Battle.miniMode = 'dom'; mm.className = 'top'; const dpr = Math.min(2, window.devicePixelRatio || 1); mm._css = size; mm.width = mm.height = Math.round(size * dpr);
    mm.style.width = mm.style.height = size + 'px'; mm.style.left = Math.max(8, br.left - sr.left - size - 10) + 'px'; mm.style.top = '6px'; mm._on = null;
  };
})();
