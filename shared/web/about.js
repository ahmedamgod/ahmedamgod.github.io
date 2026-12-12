/* «عن المطوّر» — the same "who made this app + contact" card in every web app (ONE copy: /shared/web/about.js).
 * Same look and buttons as the Android one (shared/android/.../About.java). Name/phone/texts come from gate.json "dev"
 * (cached in localStorage), with the defaults below until it is read.
 *
 *   <script src="https://ahmedamgod.github.io/shared/web/about.js"></script>   (apps that bundle their files get a copy from CI)
 *   el.appendChild(AhmedAbout.card("خفيف", { dark: true, version: "1.4" }));     // card at the end of a screen
 *   AhmedAbout.open("ابني الهرم", { dark: false });                               // the card in a bottom sheet (for an ⓘ button)
 *   AhmedAbout.button("رحلة", { dark: false })                                    // a small «👨‍💻 عن المطوّر» link that opens the sheet
 */
(function () {
  if (window.AhmedAbout) return;
  var GATE = "https://ahmedamgod.github.io/gate.json";
  var DEF = {
    name: "أحمد أمجد", role: "صاحب ومطوّر التطبيقات", phone: "+201098924433", phoneText: "0109 892 4433", whatsapp: "201098924433",
    msg: "لو قابلتك أي مشكلة، أو عندك فكرة ميزة جديدة عايزها تتضاف، كلّمني على طول وأنا هرد عليك 💬"
  };
  var KEY = "ahmed_dev_v1";
  var OLD = /Android [1-6]\./.test(navigator.userAgent); // old Android: no 👨‍💻 (ZWJ emoji)
  var dev = DEF;
  try { var c = JSON.parse(localStorage.getItem(KEY) || "null"); if (c) dev = merge(c); } catch (e) {}

  function merge(o) { var r = {}; for (var k in DEF) r[k] = (o && o[k]) || DEF[k]; return r; }

  var CSS = ".ahd{direction:rtl;text-align:right;margin:16px 0 8px;padding:16px;border-radius:18px;border:1px solid rgba(255,176,32,.35);font-family:inherit;line-height:1.5;box-sizing:border-box}" +
    ".ahd *{box-sizing:border-box}.ahd.d{background:rgba(255,255,255,.08);color:#f3f4f6}.ahd.l{background:#fff;color:#1f2937;box-shadow:0 2px 12px rgba(0,0,0,.06)}" +
    ".ahd-h{display:flex;align-items:center}.ahd-ic{font-size:34px;line-height:1;margin-left:12px}.ahd-h small{display:block;font-size:12px;opacity:.7}" +
    ".ahd-h b{display:block;font-size:20px;color:#ffb020}.ahd p{margin:10px 0;font-size:14px;line-height:1.7}" +
    ".ahd-r{display:flex;margin:8px 0}.ahd-r a+a{margin-right:8px}.ahd-r a{flex:1;display:flex;align-items:center;justify-content:center;min-height:46px;border-radius:12px;" +
    "font-weight:700;font-size:15px;text-decoration:none;cursor:pointer;-webkit-tap-highlight-color:transparent}" +
    ".ahd.d .ahd-r a{background:rgba(255,255,255,.15);color:#f3f4f6}.ahd.l .ahd-r a{background:#eef0f3;color:#1f2937}" +
    ".ahd .ahd-r a.wa{background:#25d366;color:#fff}.ahd-n{text-align:center;opacity:.7;font-size:14px;letter-spacing:1px;margin-top:10px;direction:ltr}" +
    ".ahd-bg{position:fixed;top:0;left:0;right:0;bottom:0;z-index:2147483000;background:rgba(0,0,0,.5);display:flex;align-items:flex-end;justify-content:center;animation:ahdf .2s}" +
    ".ahd-sh{width:100%;max-width:520px;max-height:90vh;overflow:auto;padding:6px 14px 18px;border-radius:22px 22px 0 0;animation:ahdu .25s}" +
    ".ahd-sh.d{background:#151b2b}.ahd-sh.l{background:#f6f7f9}.ahd-sh .ahd{margin-top:8px}" +
    ".ahd-x{display:block;margin:8px auto 0;width:44px;height:5px;border-radius:3px;background:rgba(128,128,128,.5)}" +
    ".ahd-ok{display:block;width:100%;margin-top:6px;min-height:44px;border:0;border-radius:12px;font:inherit;font-weight:700;font-size:15px;cursor:pointer}" +
    ".ahd-sh.d .ahd-ok{background:rgba(255,255,255,.12);color:#fff}.ahd-sh.l .ahd-ok{background:#e5e7eb;color:#111}" +
    ".ahd-btn{display:inline-block;padding:8px 14px;border-radius:999px;font:inherit;font-size:14px;font-weight:700;cursor:pointer;border:1px solid rgba(255,176,32,.5);background:transparent;color:inherit}" +
    "@keyframes ahdf{from{opacity:0}}@keyframes ahdu{from{transform:translateY(40px);opacity:.5}}";

  function style() {
    if (document.getElementById("ahd-css")) return;
    var s = document.createElement("style"); s.id = "ahd-css"; s.textContent = CSS;
    (document.head || document.documentElement).appendChild(s);
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function wa(text) { return "https://wa.me/" + dev.whatsapp + "?text=" + encodeURIComponent(text); }
  function info(o) {
    var ua = navigator.userAgent, m = ua.match(/Android [\d.]+/), dvc = ua.match(/;\s*([^;)]+?)\s+Build\//);
    return [o.version ? "نسخة " + o.version : "", dvc ? dvc[1] : "", m ? m[0] : (/iPhone|iPad/.test(ua) ? "iPhone" : "")].filter(Boolean).join("، ");
  }

  function html(app, o) {
    var inf = info(o);
    return '<div class="ahd-h"><span class="ahd-ic">' + (OLD ? "💻" : "👨‍💻") + '</span><div><small>عمل التطبيق</small><b>' + esc(dev.name) + '</b><small>' + esc(dev.role) + '</small></div></div>' +
      '<p>' + esc(dev.msg) + '</p>' +
      '<div class="ahd-r"><a class="wa" target="_blank" rel="noopener" href="' + esc(wa("أهلًا أحمد، بكلمك بخصوص تطبيق " + app + ": ")) + '">💬 واتساب</a>' +
      '<a href="tel:' + esc(dev.phone) + '">📞 اتصال</a></div>' +
      '<div class="ahd-r"><a target="_blank" rel="noopener" href="' + esc(wa("أهلًا أحمد، عندي فكرة ميزة لتطبيق " + app + ": ")) + '">💡 اقترح ميزة</a>' +
      '<a target="_blank" rel="noopener" href="' + esc(wa("أهلًا أحمد، عندي مشكلة في تطبيق " + app + (inf ? " (" + inf + ")" : "") + ":\n")) + '">⚠️ بلّغ عن مشكلة</a></div>' +
      '<div class="ahd-n">' + esc(dev.phoneText) + '</div>';
  }

  var cards = [];
  function card(app, o) {
    o = o || {}; style();
    var el = document.createElement("div");
    el.className = "ahd " + (o.dark ? "d" : "l");
    el.innerHTML = html(app, o);
    cards.push({ el: el, app: app, o: o });
    return el;
  }

  function open(app, o) {
    o = o || {}; style();
    var bg = document.createElement("div"); bg.className = "ahd-bg";
    var sh = document.createElement("div"); sh.className = "ahd-sh " + (o.dark ? "d" : "l");
    sh.innerHTML = '<span class="ahd-x"></span>';
    sh.appendChild(card(app, o));
    var ok = document.createElement("button"); ok.className = "ahd-ok"; ok.type = "button"; ok.textContent = "تمام";
    sh.appendChild(ok);
    bg.appendChild(sh);
    function close() { if (bg.parentNode) bg.parentNode.removeChild(bg); }
    ok.onclick = close;
    bg.onclick = function (e) { if (e.target === bg) close(); };
    document.body.appendChild(bg);
    return close;
  }

  function button(app, o) {
    style();
    var b = document.createElement("button"); b.type = "button"; b.className = "ahd-btn";
    b.textContent = (OLD ? "💻" : "👨‍💻") + " عن المطوّر";
    b.onclick = function (e) { e.preventDefault(); e.stopPropagation(); open(app, o); };
    return b;
  }

  // newest name/phone from gate.json (one place for every app). XHR also works on old Android WebViews (no fetch there).
  function got(j) {
    if (!j || !j.dev) return;
    dev = merge(j.dev);
    try { localStorage.setItem(KEY, JSON.stringify(dev)); } catch (e) {}
    var keep = [];
    for (var i = 0; i < cards.length; i++) {
      var c = cards[i];
      if (c.el.isConnected === false) continue;
      c.el.innerHTML = html(c.app, c.o); keep.push(c);
    }
    cards = keep;
  }
  try {
    var x = new XMLHttpRequest();
    x.open("GET", GATE + "?t=" + Math.floor(Date.now() / 6e5), true);
    x.onreadystatechange = function () {
      if (x.readyState === 4 && x.status === 200) { try { got(JSON.parse(x.responseText)); } catch (e) {} }
    };
    x.send();
  } catch (e) {}

  window.AhmedAbout = { card: card, open: open, button: button, dev: function () { return dev; } };
})();
