// Ads layer. One API for the game, three back-ends:
//  1) Android app with AdMob: the APK exposes window.HaramAds (showInterstitial(), showRewarded(tag)) and
//     calls window.onAdResult(tag, ok) when a rewarded ad ends.
//  2) Web: Google AdSense "H5 Games Ads" (Ad Placement API) when AD_CLIENT is set below.
//  3) Nothing set yet: DEMO mode, a fake 3-second "ad" so every flow can be tested.
// To go live on the web: put your AdSense publisher id ("ca-pub-1234567890123456") in AD_CLIENT,
// set AD_TEST to false after Google approves the site, and add /ads.txt at the domain root.
(function () {
  const AD_CLIENT = "";       // e.g. "ca-pub-1234567890123456"
  const AD_TEST = true;       // true = Google test ads (no money, safe while developing)
  const native = window.HaramAds || null;
  const mode = native ? "app" : AD_CLIENT ? "web" : "demo";

  window.adsbygoogle = window.adsbygoogle || [];
  const adBreak = window.adBreak = function (o) { window.adsbygoogle.push(o); };
  const adConfig = window.adConfig = function (o) { window.adsbygoogle.push(o); };

  if (mode === "web") {
    const s = document.createElement("script");
    s.async = true;
    s.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + AD_CLIENT;
    s.crossOrigin = "anonymous";
    s.setAttribute("data-ad-frequency-hint", "45s");
    if (AD_TEST) s.setAttribute("data-adbreak-test", "on");
    document.head.appendChild(s);
    adConfig({ preloadAdBreaks: "on", sound: "on" });
  }

  let pause = () => {}, resume = () => {};
  const pending = {};
  window.onAdResult = function (tag, ok) { const f = pending[tag]; delete pending[tag]; resume(); f && f(!!ok); };

  function demo(label, done) {
    const d = document.createElement("div");
    d.className = "demo-ad";
    d.innerHTML = '<div><b>إعلان تجريبي</b><small>' + label + '</small><i>3</i><em>الإعلانات الحقيقية هتظهر هنا بعد ما تربط حساب جوجل</em></div>';
    document.body.appendChild(d);
    let n = 3;
    const t = setInterval(() => {
      n--; d.querySelector("i").textContent = n;
      if (n <= 0) { clearInterval(t); d.remove(); resume(); done(); }
    }, 1000);
  }

  window.Ads = {
    mode,
    hooks(p, r) { pause = p; resume = r; },
    // Between games. Google decides how often (frequency hint); in demo we skip it to keep testing fast.
    interstitial(name, done) {
      if (mode === "app") { try { native.showInterstitial(); } catch (e) {} done(); return; }
      if (mode === "web") {
        adBreak({ type: "next", name, beforeAd: () => pause(), afterAd: () => resume(), adBreakDone: () => done() });
        return;
      }
      done();
    },
    // Rewarded: cb(true) only when the player watched the whole ad.
    rewarded(name, cb) {
      if (mode === "app") { pending[name] = cb; pause(); try { native.showRewarded(name); } catch (e) { window.onAdResult(name, false); } return; }
      if (mode === "web") {
        let given = false, shown = false;
        adBreak({
          type: "reward", name,
          beforeAd: () => pause(), afterAd: () => resume(),
          beforeReward: (showAdFn) => { shown = true; showAdFn(); },
          adDismissed: () => {}, adViewed: () => { given = true; },
          adBreakDone: () => { if (!shown) toast("مفيش إعلان متاح دلوقتي، جرّب كمان شوية"); cb(given); }
        });
        return;
      }
      pause(); demo(name === "continue" ? "شوف الإعلان وكمّل من مكانك" : "شوف الإعلان وخد مكافأة", () => cb(true));
    }
  };
  function toast(t) { window.toast ? window.toast(t) : alert(t); }
})();
