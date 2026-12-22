// Drawings (SVG strings) for Safety Hero. Everything is vector, no image files.
'use strict';

// ---------- small worker figure (feet at x,y) ----------
function W(x, y, o = {}) {
  const s = o.s || 1, skin = o.skin || '#e3a77c', shirt = o.shirt || '#3b6ea8', pants = o.pants || '#2d3a4f';
  const hc = o.helmet === undefined ? '#ffc21a' : o.helmet;
  const L = 'stroke="#1a1410" stroke-width="1.4" paint-order="stroke"';
  const eye = e => `<ellipse cx="${e}" cy="-65.6" rx="2.7" ry="3.4" fill="#fff"/><ellipse cx="${e}" cy="-65.2" rx="2.1" ry="2.8" fill="#3b2414"/><circle cx="${e + .8}" cy="-66.6" r=".85" fill="#fff"/>
    <path d="M${e - 2.9} -68 Q${e} -70.2 ${e + 3} -68.3" stroke="#120d0b" stroke-width="1" fill="none" stroke-linecap="round"/>`;
  const head = `<circle cx="0" cy="-67" r="11.2" fill="${skin}" ${L}/>
    <ellipse cx="-6.4" cy="-62.4" rx="1.7" ry="1" fill="#ff7a8a" opacity=".45"/><ellipse cx="6.4" cy="-62.4" rx="1.7" ry="1" fill="#ff7a8a" opacity=".45"/>
    ${eye(-4.1)}${eye(4.1)}<path d="M-1.6 -60.8 Q0 -59.8 1.6 -60.8" stroke="#6b2a1e" stroke-width=".8" fill="none" stroke-linecap="round"/>
    ${hc ? `<path d="M-12.2 -71 A12.2 12.2 0 0 1 12.2 -71 Z" fill="${hc}" ${L}/><rect x="-14.8" y="-73" width="29.6" height="3.8" rx="1.9" fill="${hc}" ${L}/><rect x="-1.5" y="-82" width="3" height="9" fill="#000" opacity=".12"/>`
      : `<path d="M-11.6 -66 Q-13 -80 0 -81 Q13 -80 11.6 -66 L9 -72 L6.5 -68.5 L3.5 -74.5 L.5 -69.5 L-2.5 -74.5 L-5.5 -69 L-8.5 -73.5 Z" fill="#1f150e" ${L}/><path d="M-6 -77 Q-1 -79.5 4 -78" stroke="#4b3a2e" stroke-width="1.2" fill="none" stroke-linecap="round"/>`}`;
  const vest = o.vest ? `<rect x="-12" y="-57" width="24" height="26" rx="6" fill="#ff7a00" ${L}/><rect x="-12" y="-47" width="24" height="3" fill="#e5e7eb"/><rect x="-12" y="-39" width="24" height="3" fill="#e5e7eb"/>` : '';
  let arms;
  if (o.pose === 'smoke') arms = `<rect x="-17" y="-56" width="6" height="24" rx="3" fill="${shirt}"/>
      <path d="M13 -54 L19 -45 L7 -61" stroke="${shirt}" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <rect x="6" y="-65" width="11" height="2.6" fill="#fff"/><circle cx="17" cy="-63.7" r="1.7" fill="#f97316"/>
      <path class="smk" d="M18 -68 q4 -5 0 -9 q-4 -5 0 -10" stroke="#e2e8f0" stroke-width="1.6" fill="none"/>`;
  else if (o.pose === 'up') arms = `<path d="M-12 -54 L-21 -74" stroke="${shirt}" stroke-width="6" stroke-linecap="round"/><path d="M12 -54 L21 -74" stroke="${shirt}" stroke-width="6" stroke-linecap="round"/>
      <circle cx="-21" cy="-76" r="3.2" fill="${skin}"/><circle cx="21" cy="-76" r="3.2" fill="${skin}"/>`;
  else if (o.pose === 'carryR' || o.pose === 'carryL') { const d = o.pose === 'carryR' ? 1 : -1; arms = `<rect x="${d > 0 ? -17 : 11}" y="-56" width="6" height="24" rx="3" fill="${shirt}" ${L}/><circle cx="${-d * 14}" cy="-31" r="3.2" fill="${skin}"/>
      <path d="M${d * 12} -54 L${d * 24} -44" stroke="${shirt}" stroke-width="6" stroke-linecap="round"/><circle cx="${d * 26}" cy="-43" r="3.2" fill="${skin}"/>`; }
  else if (o.bend) arms = '';
  else arms = `<rect x="-17" y="-56" width="6" height="24" rx="3" fill="${shirt}" ${L}/><rect x="11" y="-56" width="6" height="24" rx="3" fill="${shirt}" ${L}/>
      <circle cx="-14" cy="-31" r="3.2" fill="${skin}"/><circle cx="14" cy="-31" r="3.2" fill="${skin}"/>`;
  const upper = `<rect x="-12" y="-58" width="24" height="30" rx="7" fill="${shirt}" ${L}/>${vest}${arms}${head}`;
  const bendArms = o.bend ? `<path d="M22 -38 L26 -16" stroke="${shirt}" stroke-width="6" stroke-linecap="round"/><circle cx="26" cy="-14" r="3.2" fill="${skin}"/>` : '';
  return `<g transform="translate(${x} ${y}) scale(${s})"><g class="idle${o.pose === 'up' ? ' wob' : ''}" style="animation-delay:-${(x * 37 % 23) / 10}s">
    <ellipse cx="0" cy="1" rx="15" ry="3" fill="#000" opacity=".18"/>
    <rect x="-10" y="-32" width="8.5" height="30" rx="3" fill="${pants}" ${L}/><rect x="1.5" y="-32" width="8.5" height="30" rx="3" fill="${pants}" ${L}/>
    <rect x="-12" y="-4" width="11" height="5" rx="2" fill="#3f2a1d" ${L}/><rect x="1" y="-4" width="11" height="5" rx="2" fill="#3f2a1d" ${L}/>
    <g transform="rotate(${o.bend || 0} 0 -30)">${upper}</g>${bendArms}</g></g>`;
}

function box(x, y, w, h, rot = 0) {
  return `<g transform="rotate(${rot} ${x + w / 2} ${y + h})"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="#c98d4f" stroke="#8b5a2b" stroke-width="1.5"/>
    <rect x="${x + w / 2 - 3}" y="${y}" width="6" height="${h}" fill="#e7c08a" opacity=".8"/></g>`;
}

function ladder(x1, y1, x2, y2, gap = 18, rungs = 8) {
  let s = `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#94a3b8" stroke-width="4" stroke-linecap="round"/>
    <line x1="${x1 + gap}" y1="${y1}" x2="${x2 + gap}" y2="${y2}" stroke="#94a3b8" stroke-width="4" stroke-linecap="round"/>`;
  for (let i = 1; i < rungs; i++) {
    const t = i / rungs, x = x1 + (x2 - x1) * t, y = y1 + (y2 - y1) * t;
    s += `<line x1="${x}" y1="${y}" x2="${x + gap}" y2="${y}" stroke="#cbd5e1" stroke-width="3"/>`;
  }
  return s;
}

// hunt: every hazard is drawn inside hz(id) and every safe object inside sf(text): taps hit the real shape, found = outline around it
// fix = how it looks after the hazard is corrected (shown once the player found it and closed the tip)
const hz = (id, s, fix = '') => `<g class="hz" id="hz-${id}" data-id="${id}"><g class="hz-a">${s}</g>${fix ? `<g class="hz-fix">${fix}</g>` : ''}</g>`;
// little helpers for the fixed pictures
const post = (x, y, h = 22) => `<rect x="${x - 2}" y="${y - h}" width="4" height="${h}" fill="#374151"/><rect x="${x - 5}" y="${y - 2}" width="10" height="3" rx="1" fill="#1f2937"/>`;
const bar = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#fff" stroke-width="4"/><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#dc2626" stroke-width="4" stroke-dasharray="7 7"/>`;
const tag = (x, y, t, bg = '#16a34a') => `<g transform="translate(${x} ${y})"><rect x="${-t.length * 3.4 - 6}" y="-9" width="${t.length * 6.8 + 12}" height="16" rx="4" fill="${bg}" stroke="#fff" stroke-width="1.5"/><text y="3" font-size="10" font-weight="800" fill="#fff" text-anchor="middle" font-family="Cairo,sans-serif">${t}</text></g>`;
const sf = (t, s) => `<g class="sf" data-t="${t}">${s}</g>`;
const pad = (d, w = 16) => `<path d="${d}" fill="none" stroke="transparent" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const walker = (x1, x2, y, o, ms, safe) => `<g><animateTransform attributeName="transform" type="translate" values="${x1} ${y};${x2} ${y};${x2} ${y};${x1} ${y};${x1} ${y}" keyTimes="0;.45;.5;.95;1" dur="${ms}s" repeatCount="indefinite"/>
  ${safe ? sf(safe, `<g class="walk">${W(0, 0, o)}</g>`) : `<g class="walk">${W(0, 0, o)}</g>`}</g>`;
const cone = (x, y) => `<g transform="translate(${x} ${y})"><path d="M-7 0 L-2 -24 H2 L7 0Z" fill="#f97316"/><rect x="-4" y="-15" width="8" height="4" fill="#fff"/><rect x="-10" y="-2" width="20" height="4" rx="1" fill="#ea580c"/></g>`;
const extSmall = (x, y) => `<g transform="translate(${x} ${y})"><rect x="-6" y="-30" width="12" height="30" rx="5" fill="#dc2626"/><rect x="-3" y="-35" width="6" height="6" fill="#1f2937"/><path d="M3 -33 L11 -37" stroke="#1f2937" stroke-width="2.5"/><rect x="-6" y="-20" width="12" height="6" fill="#111827"/></g>`;

// ---------- scene 1: construction site ----------
const SCENES = {};
SCENES.site = {
  draw: () => `
  <defs>
    <linearGradient id="sk1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5fb4ff"/><stop offset="1" stop-color="#d6eeff"/></linearGradient>
    <linearGradient id="gd1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#dcb47e"/><stop offset="1" stop-color="#b98a55"/></linearGradient>
  </defs>
  <rect width="400" height="600" fill="url(#sk1)"/>
  <circle cx="300" cy="78" r="38" fill="#ffe066" opacity=".25"/><circle cx="300" cy="78" r="25" fill="#ffe066"/>
  <g fill="#fff" opacity=".9"><ellipse cx="80" cy="56" rx="34" ry="11"/><ellipse cx="104" cy="48" rx="22" ry="12"/><ellipse cx="236" cy="130" rx="26" ry="8"/></g>
  ${sf('مباني بعيدة في الخلفية', `<g fill="#9fb4cc" opacity=".65"><rect x="215" y="250" width="34" height="130"/><rect x="255" y="300" width="28" height="80"/><rect x="288" y="270" width="30" height="110"/></g>`)}
  <rect y="380" width="400" height="220" fill="url(#gd1)"/>
  <g fill="#a57c4c" opacity=".45"><circle cx="30" cy="410" r="2"/><circle cx="140" cy="395" r="2"/><circle cx="290" cy="470" r="2"/><circle cx="60" cy="510" r="2.5"/><circle cx="170" cy="590" r="2"/><circle cx="380" cy="590" r="2"/><circle cx="110" cy="560" r="2"/></g>
  <!-- building -->
  ${sf('مبنى طوب سليم', `<rect x="34" y="295" width="70" height="85" fill="#c8664a"/>
  <g stroke="#a5503a" stroke-width="1.2"><line x1="34" y1="312" x2="104" y2="312"/><line x1="34" y1="329" x2="104" y2="329"/><line x1="34" y1="346" x2="104" y2="346"/><line x1="34" y1="363" x2="104" y2="363"/></g>`)}
  <g fill="#b8bec7"><rect x="22" y="105" width="12" height="275"/><rect x="104" y="105" width="12" height="275"/><rect x="196" y="105" width="12" height="275"/></g>
  <g fill="#9aa1ab"><rect x="18" y="104" width="194" height="10"/><rect x="18" y="195" width="194" height="10"/><rect x="18" y="285" width="194" height="10"/></g>
  <g stroke="#6b4f3a" stroke-width="2"><line x1="25" y1="104" x2="25" y2="90"/><line x1="31" y1="104" x2="31" y2="92"/><line x1="107" y1="104" x2="107" y2="90"/><line x1="113" y1="104" x2="113" y2="93"/><line x1="199" y1="104" x2="199" y2="91"/><line x1="205" y1="104" x2="205" y2="92"/></g>
  <!-- guard rail on 2nd floor (good) -->
  ${sf('درابزين أصفر بيحمي حافة الدور، والعامل لابس خوذة وسترة', `<g stroke="#facc15" stroke-width="3"><line x1="18" y1="268" x2="212" y2="268"/><line x1="18" y1="278" x2="212" y2="278"/></g>
  ${W(60, 285, { vest: true })}`)}
  ${sf('عامل لابس خوذة وسترة عاكسة', W(160, 195, { vest: true, shirt: '#475569' }))}
  <!-- hazard: worker on top without helmet -->
  ${hz('nohelmet', W(150, 104, { helmet: null, shirt: '#7c3aed' }), `<g stroke="#facc15" stroke-width="3"><line x1="18" y1="80" x2="212" y2="80"/><line x1="18" y1="92" x2="212" y2="92"/></g><g fill="#facc15"><rect x="20" y="78" width="3" height="26"/><rect x="113" y="78" width="3" height="26"/><rect x="207" y="78" width="3" height="26"/></g>
  ${W(150, 104, { shirt: '#7c3aed', vest: true })}`)}
  <!-- hazard: ladder on barrel -->
  ${hz('ladder', `<rect x="234" y="338" width="34" height="42" rx="4" fill="#2563eb"/><rect x="234" y="350" width="34" height="3" fill="#1e40af"/><rect x="234" y="366" width="34" height="3" fill="#1e40af"/>
  ${ladder(238, 338, 206, 196)}${pad('M247 338 L215 196', 34)}`, `${ladder(256, 380, 210, 180)}<g stroke="#a16207" stroke-width="2.5" fill="none"><path d="M215 197 l-8 2 M233 197 l8 2"/></g>`)}
  <!-- crane -->
  <g stroke="#f59e0b" stroke-width="3" fill="none"><rect x="352" y="40" width="16" height="340"/><path d="M352 40 L368 70 L352 100 L368 130 L352 160 L368 190 L352 220 L368 250 L352 280 L368 310 L352 340 L368 370"/>
    <rect x="200" y="32" width="196" height="10"/><path d="M200 42 L214 32 L228 42 L242 32 L256 42 L270 32 L284 42 L298 32 L312 42 L326 32 L340 42"/></g>
  <rect x="372" y="42" width="24" height="18" fill="#475569"/><rect x="346" y="44" width="28" height="22" rx="3" fill="#f59e0b"/><rect x="350" y="48" width="12" height="10" fill="#bae6fd"/>
  <rect x="314" y="42" width="16" height="6" fill="#334155"/>
  ${hz('load', `<g><animateTransform attributeName="transform" type="rotate" values="-2 322 48;2 322 48;-2 322 48" dur="3.4s" repeatCount="indefinite"/>
  <line x1="322" y1="48" x2="322" y2="188" stroke="#1f2937" stroke-width="2"/>${pad('M322 60 V188', 16)}
  <path d="M318 188 h8 v6 q0 6 -6 6" stroke="#1f2937" stroke-width="3" fill="none"/>
  <g stroke="#1f2937" stroke-width="1.5"><line x1="322" y1="196" x2="300" y2="208"/><line x1="322" y1="196" x2="344" y2="208"/></g>
  <rect x="298" y="208" width="48" height="26" fill="#b45309"/><g stroke="#7c2d12" stroke-width="1.2"><line x1="298" y1="217" x2="346" y2="217"/><line x1="298" y1="226" x2="346" y2="226"/><line x1="314" y1="208" x2="314" y2="234"/><line x1="330" y1="208" x2="330" y2="234"/></g></g>
  ${W(322, 400, { vest: true, shirt: '#0f766e' })}`, `<g><animateTransform attributeName="transform" type="rotate" values="-2 322 48;2 322 48;-2 322 48" dur="3.4s" repeatCount="indefinite"/>
  <line x1="322" y1="48" x2="322" y2="188" stroke="#1f2937" stroke-width="2"/>
  <path d="M318 188 h8 v6 q0 6 -6 6" stroke="#1f2937" stroke-width="3" fill="none"/>
  <g stroke="#1f2937" stroke-width="1.5"><line x1="322" y1="196" x2="300" y2="208"/><line x1="322" y1="196" x2="344" y2="208"/></g>
  <rect x="298" y="208" width="48" height="26" fill="#b45309"/><g stroke="#7c2d12" stroke-width="1.2"><line x1="298" y1="217" x2="346" y2="217"/><line x1="298" y1="226" x2="346" y2="226"/><line x1="314" y1="208" x2="314" y2="234"/><line x1="330" y1="208" x2="330" y2="234"/></g></g>
${post(298, 402)}${post(346, 402)}${bar(298, 386, 346, 386)}${W(276, 400, { vest: true, shirt: '#0f766e' })}<line x1="290" y1="369" x2="300" y2="232" stroke="#a16207" stroke-width="1.6"/>`)}
  <!-- oil spill -->
  ${hz('oil', `<ellipse cx="80" cy="452" rx="46" ry="14" fill="#1f2937" opacity=".88"/><ellipse cx="68" cy="448" rx="18" ry="4" fill="#a855f7" opacity=".35"/><ellipse cx="96" cy="455" rx="12" ry="3" fill="#22d3ee" opacity=".3"/>
  <g transform="rotate(-70 128 446)"><rect x="118" y="434" width="20" height="26" rx="3" fill="#0e7490"/><rect x="124" y="429" width="8" height="6" fill="#164e63"/></g>`, `<ellipse cx="80" cy="452" rx="44" ry="12" fill="#e9c98f"/><g fill="#c9a26b"><circle cx="62" cy="450" r="1.6"/><circle cx="88" cy="455" r="1.5"/><circle cx="104" cy="449" r="1.4"/><circle cx="74" cy="456" r="1.3"/></g>
  <rect x="122" y="424" width="20" height="26" rx="3" fill="#0e7490"/><rect x="128" y="419" width="8" height="6" fill="#164e63"/><rect x="40" y="420" width="26" height="22" rx="4" fill="#facc15" stroke="#a16207"/><text x="53" y="435" font-size="7" font-weight="800" text-anchor="middle" fill="#111" font-family="Cairo,sans-serif">SPILL</text>`)}
  <!-- electrical box + damaged cable -->
  ${hz('elec', `<rect x="172" y="398" width="32" height="44" rx="3" fill="#94a3b8"/><rect x="176" y="402" width="24" height="36" rx="2" fill="#cbd5e1"/>
  <path d="M188 409 l-6 12 h6 l-3 9 l9 -13 h-6 l3 -8z" fill="#facc15" stroke="#111" stroke-width=".8"/>
  <path d="M188 442 V470 H208" stroke="#111827" stroke-width="5" fill="none"/><path d="M222 470 H262" stroke="#111827" stroke-width="5" fill="none"/>
  <g stroke="#f59e0b" stroke-width="1.6"><line x1="208" y1="468" x2="214" y2="464"/><line x1="208" y1="470" x2="215" y2="471"/><line x1="222" y1="470" x2="216" y2="466"/><line x1="222" y1="471" x2="216" y2="474"/></g>
  <g class="spark" fill="#fde047"><path d="M215 458 l2 5 5 1 -5 2 -2 5 -2 -5 -5 -2 5 -1z"/><circle cx="224" cy="461" r="1.6"/><circle cx="210" cy="460" r="1.3"/></g>${pad('M188 442 V470 H262', 20)}`, `<rect x="172" y="398" width="32" height="44" rx="3" fill="#94a3b8"/><rect x="176" y="402" width="24" height="36" rx="2" fill="#cbd5e1"/>
  <path d="M188 409 l-6 12 h6 l-3 9 l9 -13 h-6 l3 -8z" fill="#facc15" stroke="#111" stroke-width=".8"/>
  <path d="M188 442 V470 H262" stroke="#111827" stroke-width="5" fill="none"/><rect x="207" y="463" width="16" height="14" rx="2" fill="#475569" stroke="#1f2937"/><rect x="210" y="466" width="10" height="3" fill="#94a3b8"/>
  <rect x="200" y="408" width="10" height="14" rx="1" fill="#dc2626"/><circle cx="205" cy="412" r="2.4" fill="none" stroke="#fff" stroke-width="1.4"/>`)}
  <!-- gas cylinders -->
  ${hz('gas', `<rect x="346" y="398" width="16" height="44" rx="7" fill="#16a34a"/><rect x="351" y="392" width="6" height="7" fill="#374151"/>
  <g transform="rotate(-80 375 450)"><rect x="367" y="410" width="16" height="44" rx="7" fill="#dc2626"/><rect x="372" y="404" width="6" height="7" fill="#374151"/></g>`, `<rect x="340" y="388" width="48" height="4" fill="#475569"/><rect x="340" y="388" width="4" height="56" fill="#475569"/><rect x="384" y="388" width="4" height="56" fill="#475569"/>
  <rect x="346" y="398" width="16" height="44" rx="7" fill="#16a34a"/><rect x="350" y="390" width="8" height="9" rx="3" fill="#6b7280"/>
  <rect x="366" y="398" width="16" height="44" rx="7" fill="#dc2626"/><rect x="370" y="390" width="8" height="9" rx="3" fill="#6b7280"/>
  <path d="M342 414 Q364 422 386 414" stroke="#9ca3af" stroke-width="2.4" fill="none" stroke-dasharray="3 2"/>`)}
  <!-- trench -->
  ${hz('trench', `<path d="M302 508 Q346 494 392 508 L392 514 L302 514Z" fill="#8a5d33"/>
  <path d="M300 514 L394 514 L398 552 L296 552 Z" fill="#3b2a1a"/><path d="M308 520 L386 520 L388 546 L306 546 Z" fill="#24180e"/>`, `<path d="M302 508 Q346 494 392 508 L392 514 L302 514Z" fill="#8a5d33"/>
  <path d="M300 514 L394 514 L398 552 L296 552 Z" fill="#3b2a1a"/><path d="M308 520 L386 520 L388 546 L306 546 Z" fill="#24180e"/>
  ${ladder(372, 548, 380, 500, 10, 5)}${post(298, 516, 26)}${post(347, 506, 26)}${post(396, 516, 26)}${bar(298, 498, 347, 488)}${bar(347, 488, 396, 498)}
  <g transform="translate(320 474)"><path d="M0 -14 L12 8 H-12Z" fill="#facc15" stroke="#111" stroke-width="1.5"/><text y="6" font-size="12" font-weight="900" text-anchor="middle" fill="#111">!</text></g>`)}
  <!-- fuel cans + smoker -->
  ${hz('smoke', `<g><rect x="256" y="528" width="20" height="30" rx="3" fill="#dc2626"/><rect x="262" y="522" width="8" height="7" fill="#991b1b"/>
     <rect x="278" y="532" width="18" height="26" rx="3" fill="#dc2626"/><rect x="283" y="527" width="7" height="6" fill="#991b1b"/>
     <path d="M266 536 c3 4 5 6 4 10 c-1 3 -3 4 -4 4 c-3 0 -5 -2 -5 -5 c0 -3 3 -4 3 -7 c1 2 2 3 2 4z" fill="#fde68a"/></g>
  ${W(232, 560, { pose: 'smoke', shirt: '#b45309' })}${pad('M240 497 H252 M250 492 V470', 14)}`, `<g><rect x="256" y="528" width="20" height="30" rx="3" fill="#dc2626"/><rect x="262" y="522" width="8" height="7" fill="#991b1b"/>
     <rect x="278" y="532" width="18" height="26" rx="3" fill="#dc2626"/><rect x="283" y="527" width="7" height="6" fill="#991b1b"/>
     <path d="M266 536 c3 4 5 6 4 10 c-1 3 -3 4 -4 4 c-3 0 -5 -2 -5 -5 c0 -3 3 -4 3 -7 c1 2 2 3 2 4z" fill="#fde68a"/></g>
  ${W(214, 560, { shirt: '#b45309' })}<rect x="275" y="490" width="3" height="32" fill="#374151"/><circle cx="276.5" cy="488" r="11" fill="#fff" stroke="#dc2626" stroke-width="3"/><rect x="271" y="486" width="11" height="3" fill="#111"/><line x1="268.5" y1="480" x2="284.5" y2="496" stroke="#dc2626" stroke-width="3"/>`)}
  <!-- decoys -->
  ${walker(150, 200, 598, { s: .8, vest: true, shirt: '#15803d' }, 9, 'عامل ماشي في الممر لابس خوذة وسترة عاكسة')}
  ${sf('عامل لابس خوذة وسترة عاكسة', W(140, 525, { vest: true, shirt: '#1d4ed8' }))}
  ${sf('أقماع بتحدد منطقة الشغل', cone(28, 588) + cone(58, 594))}${sf('طفاية حريق في مكانها وسهل توصلها', extSmall(110, 596))}`,
  hazards: [
    { id: 'nohelmet', fix: 'لبس الخوذة والسترة واتركّب درابزين على حافة السطح', x: 150, y: 70, r: 30, t: 'عامل فوق السطح من غير خوذة ولا حزام أمان', tip: 'الشغل على ارتفاع محتاج حزام أمان كامل (Full body harness) متربط في نقطة ثابتة أو درابزين على الحافة، والخوذة إلزامية في الموقع كله.' },
    { id: 'ladder', fix: 'البرميل اتشال والسلم اتحط على أرض ثابتة بزاوية 1:4 ومربوط من فوق', x: 236, y: 290, r: 30, t: 'سلم متساند على برميل', tip: 'البرميل هو أصل المشكلة: بيتزحلق ويتقلب، والسلم يقع باللي عليه. السلم يتحط على أرض ثابتة ومستوية بنسبة 1 لـ 4، ويطلع متر فوق نقطة الوصول. ممنوع يتسند على براميل أو أي حاجة بتتحرك.' },
    { id: 'load', fix: 'العامل خرج من تحت الحمل والمنطقة اتقفلت بحاجز، والحمل بيتوجّه بحبل من بعيد', x: 322, y: 290, r: 30, t: 'عامل واقف تحت حمل متعلّق في الونش', tip: 'ممنوع حد يقف أو يعدّي تحت الأحمال المرفوعة. المنطقة تتقفل بشريط (Barricade)، وفيه Banksman/Signalman بيوجّه الرفع.' },
    { id: 'oil', fix: 'الزيت اتشفط بالرمل من شنطة الـ Spill kit والجركن اتقفل ووقف', x: 80, y: 452, r: 30, t: 'زيت مدلوق على الأرض', tip: 'الانسكاب بيسبب تزحلق ووقوع وتلوث. يتنضّف فورًا بـ Spill kit (رمل أو ماصّات) ويتحط علامة تحذير.' },
    { id: 'elec', fix: 'الكابل اتوصّل في علبة توصيل معزولة والمصدر عليه قفل LOTO', x: 200, y: 440, r: 26, t: 'كابل كهربا مقطوع وسلوكه عريانة', tip: 'الكابل التالف بيسبب صعق وحرائق. افصل المصدر، علّم المكان، وبلّغ الكهربائي المختص. ماتلمسوش وماتلزقوش بلاستر!' },
    { id: 'gas', fix: 'الأسطوانات واقفة في حامل ومربوطة بسلسلة وعليها غطا الصمام', x: 362, y: 432, r: 26, t: 'أسطوانات غاز مش مربوطة وواحدة واقعة', tip: 'أسطوانات الغاز تتخزن واقفة ومربوطة بسلسلة، وعلى الصمام غطاء، وبعيد عن أي حرارة أو شرر.' },
    { id: 'smoke', fix: 'العامل طفى السيجارة وبعد عن الجراكن، واتحطت علامة ممنوع التدخين', x: 254, y: 530, r: 28, t: 'عامل بيدخّن جنب جراكن البنزين', tip: 'التدخين ممنوع غير في الأماكن المخصصة. شرارة واحدة جنب مواد قابلة للاشتعال ممكن تعمل حريق أو انفجار.' },
    { id: 'trench', fix: 'الحفرة عليها حواجز وعلامة تحذير وسلم للنزول', x: 347, y: 530, r: 28, t: 'حفرة مفتوحة من غير حواجز', tip: 'الحفر لازم يتعملها حواجز وعلامات تحذير وإضاءة بالليل، والحفر الأعمق من 1.2 متر محتاج تدعيم للجوانب وسلم للنزول.' },
  ],
};

// ---------- scene 2: warehouse ----------
SCENES.wh = {
  draw: () => `
  <defs><linearGradient id="fl2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9aa6b2"/><stop offset="1" stop-color="#7b8794"/></linearGradient></defs>
  <rect width="400" height="600" fill="#ece6da"/>
  <g stroke="#d9d1c2" stroke-width="2"><line x1="0" y1="96" x2="400" y2="96"/><line x1="100" y1="0" x2="100" y2="370"/><line x1="200" y1="0" x2="200" y2="370"/><line x1="300" y1="0" x2="300" y2="370"/></g>
  ${sf('شبابيك للتهوية والإضاءة', `<g fill="#bfe3ff" stroke="#94a3b8" stroke-width="2"><rect x="120" y="24" width="60" height="40" rx="3"/><rect x="220" y="24" width="60" height="40" rx="3"/><rect x="320" y="24" width="60" height="40" rx="3"/></g>`)}
  <rect y="370" width="400" height="230" fill="url(#fl2)"/>
  <g stroke="#6b7785" stroke-width="1" opacity=".6"><line x1="0" y1="430" x2="400" y2="430"/><line x1="0" y1="500" x2="400" y2="500"/><line x1="120" y1="370" x2="60" y2="600"/><line x1="280" y1="370" x2="340" y2="600"/></g>
  <rect x="0" y="392" width="400" height="5" fill="#facc15" opacity=".85"/>
  <!-- racking -->
  ${sf('رف سليم والكراتين متستفة صح جوّاه', `<g fill="#f97316"><rect x="15" y="110" width="8" height="262"/><rect x="167" y="110" width="8" height="262"/><rect x="91" y="110" width="6" height="262"/></g>
  <g fill="#1d4ed8"><rect x="15" y="190" width="160" height="7"/><rect x="15" y="270" width="160" height="7"/><rect x="15" y="350" width="160" height="7"/></g>
  ${box(26, 234, 30, 36)}${box(58, 244, 28, 26)}${box(100, 236, 34, 34)}${box(136, 246, 26, 24)}
  ${box(26, 316, 34, 34)}${box(62, 322, 26, 28)}${box(102, 314, 30, 36)}${box(134, 324, 30, 26)}
  ${box(28, 158, 30, 32)}${box(62, 162, 26, 28)}${box(100, 160, 32, 30)}${box(136, 164, 28, 26)}`)}
  <!-- hazard: over-stacked leaning boxes -->
  ${hz('stack', `<g transform="rotate(7 95 158)">${box(70, 128, 40, 30)}${box(74, 100, 34, 28)}${box(76, 76, 30, 24)}${box(80, 56, 24, 20)}</g>`, `${tag(95, 150, 'الحمل الآمن SWL')}`)}
  <!-- first aid (decoy) -->
  ${sf('شنطة إسعافات أولية متعلقة في مكان واضح', `<rect x="206" y="150" width="34" height="28" rx="4" fill="#fff" stroke="#16a34a" stroke-width="2"/><path d="M219 156 h8 v6 h6 v8 h-6 v6 h-8 v-6 h-6 v-8 h6z" fill="#16a34a"/>`)}
  ${sf('طفاية حريق في مكانها', extSmall(269, 282))}
  <!-- exit door blocked -->
  ${hz('exit', `<rect x="296" y="200" width="86" height="24" rx="3" fill="#16a34a"/><text x="339" y="217" font-size="13" font-weight="800" fill="#fff" text-anchor="middle" font-family="Cairo,sans-serif">خروج EXIT</text>
  <rect x="300" y="230" width="78" height="140" fill="#15803d"/><rect x="306" y="236" width="66" height="134" fill="#22c55e"/><rect x="314" y="300" width="50" height="5" rx="2" fill="#e5e7eb"/>
  ${box(292, 326, 36, 44)}${box(330, 318, 44, 52)}${box(300, 290, 30, 36)}${box(340, 286, 30, 32)}`, `<rect x="296" y="200" width="86" height="24" rx="3" fill="#16a34a"/><text x="339" y="217" font-size="13" font-weight="800" fill="#fff" text-anchor="middle" font-family="Cairo,sans-serif">خروج EXIT</text>
  <rect x="300" y="230" width="78" height="140" fill="#15803d"/><rect x="306" y="236" width="66" height="134" fill="#22c55e"/><rect x="314" y="300" width="50" height="5" rx="2" fill="#e5e7eb"/>
  <g><rect x="296" y="372" width="86" height="20" fill="#facc15"/><g stroke="#111" stroke-width="4"><line x1="300" y1="392" x2="316" y2="372"/><line x1="320" y1="392" x2="336" y2="372"/><line x1="340" y1="392" x2="356" y2="372"/><line x1="360" y1="392" x2="376" y2="372"/></g></g>`)}
  <!-- overloaded socket -->
  ${hz('socket', `<rect x="212" y="292" width="26" height="22" rx="3" fill="#f8fafc" stroke="#94a3b8"/>
  <rect x="208" y="300" width="34" height="14" rx="3" fill="#e5e7eb" stroke="#64748b"/>
  <g fill="#1f2937"><rect x="210" y="312" width="7" height="8"/><rect x="221" y="312" width="7" height="8"/><rect x="232" y="312" width="7" height="8"/></g>
  <g stroke="#1f2937" stroke-width="2.5" fill="none"><path d="M213 320 Q205 345 220 370"/><path d="M224 320 Q232 350 214 372"/><path d="M235 320 Q246 345 240 372"/></g>
  <g stroke="#f59e0b" stroke-width="1.5"><line x1="222" y1="345" x2="227" y2="341"/><line x1="223" y1="347" x2="229" y2="349"/></g>
  <g class="spark" fill="#fde047"><path d="M230 337 l1.5 4 4 1 -4 1.5 -1.5 4 -1.5 -4 -4 -1.5 4 -1z"/></g>${pad('M213 320 Q205 345 220 370 M224 320 Q232 350 214 372 M235 320 Q246 345 240 372', 12)}`, `<rect x="212" y="292" width="26" height="22" rx="3" fill="#f8fafc" stroke="#94a3b8"/>
  <rect x="208" y="300" width="34" height="14" rx="3" fill="#e5e7eb" stroke="#64748b"/><rect x="234" y="302" width="6" height="5" rx="1" fill="#dc2626"/>
  <rect x="210" y="312" width="7" height="8" fill="#1f2937"/><path d="M213 320 V372" stroke="#1f2937" stroke-width="2.5" fill="none"/>`)}
  <!-- forklift with rider on forks -->
  ${hz('fork', `<rect x="176" y="358" width="10" height="138" fill="#374151"/><rect x="128" y="488" width="58" height="6" fill="#374151"/><rect x="180" y="440" width="8" height="54" fill="#4b5563"/>
  <g stroke="#374151" stroke-width="5"><line x1="198" y1="425" x2="198" y2="378"/><line x1="254" y1="430" x2="254" y2="378"/></g><rect x="192" y="372" width="68" height="8" rx="2" fill="#374151"/>
  ${W(226, 448, { s: .78, vest: true, shirt: '#334155' })}
  <path d="M190 430 H262 V490 H190Z" fill="#facc15"/><rect x="252" y="436" width="20" height="54" rx="4" fill="#ca8a04"/><rect x="196" y="440" width="24" height="16" rx="2" fill="#fde68a"/>
  <circle cx="208" cy="496" r="15" fill="#111827"/><circle cx="208" cy="496" r="6" fill="#9ca3af"/><circle cx="252" cy="497" r="13" fill="#111827"/><circle cx="252" cy="497" r="5" fill="#9ca3af"/>
  ${W(152, 488, { s: .82, pose: 'up', shirt: '#9333ea' })}`, `<rect x="176" y="358" width="10" height="138" fill="#374151"/><rect x="128" y="488" width="58" height="6" fill="#374151"/><rect x="180" y="440" width="8" height="54" fill="#4b5563"/>
  <g stroke="#374151" stroke-width="5"><line x1="198" y1="425" x2="198" y2="378"/><line x1="254" y1="430" x2="254" y2="378"/></g><rect x="192" y="372" width="68" height="8" rx="2" fill="#374151"/>
  ${W(226, 448, { s: .78, vest: true, shirt: '#334155' })}
  <path d="M190 430 H262 V490 H190Z" fill="#facc15"/><rect x="252" y="436" width="20" height="54" rx="4" fill="#ca8a04"/><rect x="196" y="440" width="24" height="16" rx="2" fill="#fde68a"/>
  <circle cx="208" cy="496" r="15" fill="#111827"/><circle cx="208" cy="496" r="6" fill="#9ca3af"/><circle cx="252" cy="497" r="13" fill="#111827"/><circle cx="252" cy="497" r="5" fill="#9ca3af"/>
  <rect x="132" y="482" width="44" height="6" fill="#a16207"/>${box(136, 452, 36, 30)}`)}
  <!-- decoy workers -->
  ${walker(30, 150, 408, { s: .72, vest: true, shirt: '#15803d' }, 10, 'عامل ماشي في الممر لابس سترة عاكسة')}
  ${sf('عامل لابس سترة عاكسة وماشي عادي', W(96, 470, { vest: true }))}
  <!-- wet floor -->
  ${hz('wet', `<ellipse cx="75" cy="546" rx="50" ry="14" fill="#93c5fd" opacity=".85"/><ellipse cx="62" cy="542" rx="20" ry="4" fill="#fff" opacity=".6"/><ellipse cx="100" cy="550" rx="9" ry="2.5" fill="#fff" opacity=".5"/>
  <g transform="translate(130 560)"><rect x="-12" y="-20" width="24" height="20" rx="3" fill="#facc15"/><line x1="6" y1="-20" x2="22" y2="-60" stroke="#92400e" stroke-width="3"/><ellipse cx="0" cy="-20" rx="12" ry="3" fill="#60a5fa"/></g>`, `<ellipse cx="75" cy="546" rx="50" ry="14" fill="#93c5fd" opacity=".85"/><ellipse cx="62" cy="542" rx="20" ry="4" fill="#fff" opacity=".6"/><ellipse cx="100" cy="550" rx="9" ry="2.5" fill="#fff" opacity=".5"/>
  <g transform="translate(130 560)"><rect x="-12" y="-20" width="24" height="20" rx="3" fill="#facc15"/><line x1="6" y1="-20" x2="22" y2="-60" stroke="#92400e" stroke-width="3"/><ellipse cx="0" cy="-20" rx="12" ry="3" fill="#60a5fa"/></g>
  <g transform="translate(36 552)"><path d="M-12 0 L-3 -38 H3 L12 0" fill="#facc15" stroke="#a16207" stroke-width="1.5"/><path d="M0 -30 L7 -17 H-7Z" fill="#111"/><text y="-19" font-size="7" font-weight="900" text-anchor="middle" fill="#facc15">!</text></g>`)}
  <!-- leaking unlabeled drums -->
  ${hz('chem', `<rect x="348" y="418" width="24" height="40" rx="3" fill="#2563eb"/><rect x="374" y="420" width="22" height="38" rx="3" fill="#1d4ed8"/>
  <g stroke="#1e3a8a" stroke-width="1.5"><line x1="348" y1="430" x2="372" y2="430"/><line x1="348" y1="446" x2="372" y2="446"/><line x1="374" y1="432" x2="396" y2="432"/><line x1="374" y1="446" x2="396" y2="446"/></g>
  <path d="M362 458 q-2 6 0 8 q2 -2 0 -8z" fill="#84cc16"/><ellipse cx="364" cy="470" rx="26" ry="6" fill="#84cc16" opacity=".8"/>`, `<rect x="342" y="456" width="58" height="8" rx="2" fill="#facc15" stroke="#a16207"/>
  <rect x="348" y="418" width="24" height="40" rx="3" fill="#2563eb"/><rect x="374" y="420" width="22" height="38" rx="3" fill="#1d4ed8"/>
  <g stroke="#1e3a8a" stroke-width="1.5"><line x1="348" y1="430" x2="372" y2="430"/><line x1="374" y1="432" x2="396" y2="432"/></g>
  <rect x="352" y="434" width="16" height="12" fill="#fff"/><path d="M360 435 l5 5 -5 5 -5 -5z" fill="#f97316" stroke="#111" stroke-width=".7"/>
  <rect x="377" y="436" width="16" height="12" fill="#fff"/><path d="M385 437 l5 5 -5 5 -5 -5z" fill="#f97316" stroke="#111" stroke-width=".7"/>`)}
  <!-- bad lifting -->
  ${hz('lift', W(302, 584, { bend: 62, shirt: '#0e7490' }) + box(318, 548, 34, 34), `${box(310, 534, 34, 30)}${W(286, 584, { shirt: '#0e7490', pose: 'carryR' })}${W(368, 584, { shirt: '#15803d', pose: 'carryL' })}`)}`,
  hazards: [
    { id: 'stack', fix: 'الكراتين الزيادة نزلت من فوق الرف واتكتب عليه الحمل الآمن SWL', x: 92, y: 106, r: 32, t: 'كراتين متستّفة عالي ومايلة فوق الرف', tip: 'ماتستّفش فوق آخر رف. التقيل تحت والخفيف فوق، والحمل مايتعداش الحمل الآمن المكتوب على الرف (SWL).' },
    { id: 'exit', fix: 'الكراتين اتشالت ومخرج الطوارئ فاضي ومتعلّم قدامه بخطوط صفرا', x: 338, y: 300, r: 40, t: 'مخرج الطوارئ مقفول بالكراتين', tip: 'مخارج الطوارئ وطرق الهروب لازم تفضل فاضية طول الوقت. ثواني تأخير وقت الحريقة ممكن تكلّف أرواح.' },
    { id: 'socket', fix: 'اتشال المشترك الزيادة وفضل فيشة واحدة في مشترك سليم بفيوز', x: 225, y: 330, r: 24, t: 'مشترك عليه أحمال كتير وسلك مقشّر', tip: 'التحميل الزيادة بيسخّن السلك ويعمل حريقة. استخدم مشترك سليم بفيوز، ماتركّبش مشترك على مشترك، وغيّر أي سلك مقشّر.' },
    { id: 'fork', fix: 'العامل نزل من على الشوكة، والشوكة شايلة البضاعة على طبلية بس', x: 168, y: 450, r: 30, t: 'عامل راكب على شوكة الكلارك', tip: 'الكلارك (Forklift) للحمولة بس. ممنوع الركوب على الشوك أو الرفع بيه، والسواق لازم يكون مدرّب ومعاه رخصة.' },
    { id: 'wet', fix: 'اتحطت علامة «أرضية زلقة» لحد ما الأرض تنشف', x: 80, y: 546, r: 30, t: 'أرضية مبلولة من غير علامة تحذير', tip: 'أي أرضية مبلولة لازم تتعلّم بعلامة «أرضية زلقة» وتتنشّف بسرعة. التزحلق والوقوع من أكتر أسباب الإصابات.' },
    { id: 'lift', fix: 'الحمل التقيل بقى بيتشال باتنين ومع بعض', x: 318, y: 560, r: 28, t: 'عامل بيشيل حاجة تقيلة وضهره محني', tip: 'الرفع الصح: قرّب من الحمل، اثني ركبك، خلّي ضهرك مفرود، وارفع برجليك. ولو تقيل اطلب مساعدة أو استخدم معدة.' },
    { id: 'chem', fix: 'البراميل عليها ليبل وعلامة خطر واتحطت على حوض احتواء', x: 372, y: 446, r: 26, t: 'براميل كيماويات بتسرّب ومن غير ليبل', tip: 'أي كيماوي لازم عليه ليبل واضح ومعاه صحيفة بيانات السلامة (SDS)، ويتخزن على حوض احتواء (Spill tray).' },
  ],
};

// ---------- big character for PPE level (viewBox 0 0 200 300) ----------
const SKIN = '#e3a77c';
const BL = 'stroke="#17110d" stroke-width="3" paint-order="stroke"';
const BEYE = e => `<ellipse cx="${e}" cy="72.5" rx="9.2" ry="11" fill="#fff"/>
  <ellipse cx="${e}" cy="73.5" rx="7.4" ry="9.4" fill="url(#irisG)"/><ellipse cx="${e}" cy="74.5" rx="3.4" ry="4.8" fill="#0a0706"/>
  <circle cx="${e + 2.8}" cy="69.2" r="3" fill="#fff"/><circle cx="${e - 3}" cy="78.5" r="1.4" fill="#fff" opacity=".9"/>
  <path d="M${e - 9.6} 66 Q${e} 58.5 ${e + 9.8} 65 L${e + 11.5} 63.6" stroke="#120d0b" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M${e - 7} 54 Q${e} 49.5 ${e + 7} 54" stroke="#1f150e" stroke-width="2" fill="none" stroke-linecap="round"/>`;
const BODY = `
  <defs><linearGradient id="irisG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#22140c"/><stop offset=".45" stop-color="#7a4a22"/><stop offset="1" stop-color="#e0a868"/></linearGradient></defs>
  <ellipse cx="100" cy="290" rx="58" ry="8" fill="#000" opacity=".25"/>
  <rect x="76" y="185" width="23" height="92" rx="9" fill="#2d3a4f" ${BL}/><rect x="101" y="185" width="23" height="92" rx="9" fill="#2d3a4f" ${BL}/>
  <rect x="70" y="270" width="30" height="16" rx="7" fill="#6b4a35" ${BL}/><rect x="100" y="270" width="30" height="16" rx="7" fill="#6b4a35" ${BL}/>
  <rect x="46" y="106" width="20" height="80" rx="10" fill="#3b6ea8" ${BL}/><rect x="134" y="106" width="20" height="80" rx="10" fill="#3b6ea8" ${BL}/>
  <circle cx="56" cy="190" r="10" fill="${SKIN}" ${BL}/><circle cx="144" cy="190" r="10" fill="${SKIN}" ${BL}/>
  <rect x="68" y="100" width="64" height="95" rx="18" fill="#3b6ea8" ${BL}/>
  <rect x="90" y="86" width="20" height="18" fill="${SKIN}" ${BL}/>
  <circle cx="71" cy="72" r="6" fill="${SKIN}" ${BL}/><circle cx="129" cy="72" r="6" fill="${SKIN}" ${BL}/>
  <path d="M71 64 Q71 37 100 37 Q129 37 129 64 Q129 84 114 94 Q100 101 86 94 Q71 84 71 64Z" fill="${SKIN}" ${BL}/>
  <path d="M68 70 Q63 40 84 34 Q100 26 116 33 Q136 40 132 71 L125 56 L121 63 L115 48 L108 58 L101 44 L94 58 L87 47 L81 61 L76 51 Z" fill="#1f150e" ${BL}/>
  <path d="M86 38 Q99 32 113 36" stroke="#5b4636" stroke-width="3" fill="none" stroke-linecap="round" opacity=".8"/>
  <ellipse cx="79" cy="86" rx="6" ry="3.2" fill="#ff7a8a" opacity=".4"/><ellipse cx="121" cy="86" rx="6" ry="3.2" fill="#ff7a8a" opacity=".4"/>
  ${BEYE(87)}${BEYE(113)}
  <path d="M99 84 L100.5 87" stroke="#b0745a" stroke-width="1.6" stroke-linecap="round"/>
  <path d="M95 91.5 Q100 95 105 91.5" stroke="#6b2a1e" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;

const OV = {
  coverall: `<rect x="44" y="104" width="24" height="80" rx="11" fill="#f1f5f9"/><rect x="132" y="104" width="24" height="80" rx="11" fill="#f1f5f9"/>
    <rect x="74" y="182" width="26" height="92" rx="9" fill="#f1f5f9"/><rect x="100" y="182" width="26" height="92" rx="9" fill="#f1f5f9"/>
    <rect x="66" y="98" width="68" height="100" rx="18" fill="#f8fafc"/><line x1="100" y1="102" x2="100" y2="190" stroke="#94a3b8" stroke-width="2"/>
    <rect x="72" y="120" width="56" height="4" fill="#fbbf24" opacity=".7"/>`,
  vest: `<path d="M68 110 Q68 100 86 100 L93 140 L107 140 L114 100 Q132 100 132 110 L132 192 L68 192 Z" fill="#ff7a00"/>
    <rect x="68" y="152" width="64" height="7" fill="#e5e7eb"/><rect x="68" y="170" width="64" height="7" fill="#e5e7eb"/>`,
  harness: `<g stroke="#dc2626" stroke-width="5" fill="none" stroke-linecap="round"><path d="M82 102 L82 190 M118 102 L118 190 M82 140 L118 162 M118 140 L82 162"/>
    <path d="M78 194 Q88 212 99 196 M101 196 Q112 212 122 194"/></g><circle cx="100" cy="151" r="6" fill="none" stroke="#9ca3af" stroke-width="3"/>`,
  boots: `<rect x="70" y="258" width="30" height="30" rx="7" fill="#111827"/><rect x="100" y="258" width="30" height="30" rx="7" fill="#111827"/>
    <rect x="66" y="276" width="16" height="12" rx="5" fill="#9ca3af"/><rect x="118" y="276" width="16" height="12" rx="5" fill="#9ca3af"/>
    <rect x="68" y="285" width="64" height="4" rx="2" fill="#facc15"/>`,
  gloves: `<rect x="43" y="176" width="26" height="28" rx="10" fill="#f59e0b"/><rect x="131" y="176" width="26" height="28" rx="10" fill="#f59e0b"/>
    <rect x="43" y="174" width="26" height="7" rx="3" fill="#b45309"/><rect x="131" y="174" width="26" height="7" rx="3" fill="#b45309"/>`,
  respirator: `<path d="M80 74 L72 70 M120 74 L128 70" stroke="#475569" stroke-width="2.5"/>
    <path d="M84 76 Q100 68 116 76 L114 92 Q100 101 86 92 Z" fill="#e5e7eb" stroke="#64748b" stroke-width="2"/>
    <circle cx="85" cy="90" r="8" fill="#db2777"/><circle cx="115" cy="90" r="8" fill="#db2777"/><circle cx="85" cy="90" r="3" fill="#9d174d"/><circle cx="115" cy="90" r="3" fill="#9d174d"/>`,
  goggles: `<rect x="72" y="62" width="56" height="5" fill="#334155"/>
    <rect x="78" y="58" width="44" height="20" rx="9" fill="#7dd3fc" stroke="#1e293b" stroke-width="3" opacity=".92"/>
    <line x1="100" y1="60" x2="100" y2="76" stroke="#1e293b" stroke-width="3"/><path d="M83 63 l6 0" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>`,
  earmuffs: `<path d="M71 66 Q70 28 100 28 Q130 28 129 66" stroke="#dc2626" stroke-width="6" fill="none"/>
    <rect x="61" y="55" width="17" height="27" rx="7" fill="#ef4444"/><rect x="122" y="55" width="17" height="27" rx="7" fill="#ef4444"/>`,
  helmet: `<path d="M70 60 A30 30 0 0 1 130 60 Z" fill="#ffc21a"/><rect x="62" y="55" width="76" height="9" rx="4.5" fill="#f5b400"/>
    <rect x="95" y="31" width="10" height="26" rx="4" fill="#ffd54a"/><path d="M78 50 Q84 38 96 34" stroke="#fff" stroke-width="3" fill="none" opacity=".5" stroke-linecap="round"/>`,
  faceshield: `<rect x="66" y="44" width="68" height="9" rx="4" fill="#1e293b"/><path d="M67 52 H133 L129 104 Q100 113 71 104 Z" fill="#bae6fd" fill-opacity=".42" stroke="#0369a1" stroke-width="2.5"/>
    <path d="M79 60 L84 97" stroke="#fff" stroke-width="3" opacity=".75" stroke-linecap="round"/>`,
  shield: `<rect x="68" y="34" width="64" height="72" rx="16" fill="#334155"/><rect x="76" y="40" width="48" height="6" rx="3" fill="#475569"/>
    <rect x="78" y="58" width="44" height="15" rx="3" fill="#14532d" stroke="#0f172a" stroke-width="2"/><rect x="82" y="61" width="18" height="3" fill="#4ade80" opacity=".6"/>`,
};
const PPE_ORDER = ['coverall', 'vest', 'harness', 'boots', 'gloves', 'respirator', 'goggles', 'earmuffs', 'faceshield', 'helmet', 'shield'];
const PPE_ITEMS = [
  { id: 'helmet', name: 'خوذة', box: '58 26 84 42' },
  { id: 'goggles', name: 'نضارة واقية', box: '70 50 60 34' },
  { id: 'shield', name: 'ماسك لحام', box: '62 30 76 80' },
  { id: 'faceshield', name: 'واقي وش شفاف', box: '62 40 76 76' },
  { id: 'earmuffs', name: 'واقي سمع', box: '56 22 88 64' },
  { id: 'respirator', name: 'كمامة تنفس', box: '70 64 60 40' },
  { id: 'gloves', name: 'جوانتي', box: '38 168 36 40' },
  { id: 'vest', name: 'سديري عاكس', box: '62 96 76 100' },
  { id: 'harness', name: 'حزام أمان', box: '64 96 72 120' },
  { id: 'boots', name: 'سيفتي شوز', box: '62 254 76 38' },
  { id: 'coverall', name: 'بدلة كيماويات', box: '38 94 124 184' },
];

const mascot = () => `<svg viewBox="0 0 200 300" class="mascot-svg">${BODY}<g>${OV.vest}</g><g>${OV.helmet}</g></svg>`;

// ---------- fire level ----------
const flames = (x, y, s) => `<g class="flames"><g transform="translate(${x} ${y}) scale(${s})">
  <path class="fl f1" d="M0 0 C-30 0 -36 -30 -20 -55 C-14 -40 -8 -42 -6 -50 C-6 -70 6 -85 10 -100 C16 -80 34 -66 30 -40 C36 -46 38 -52 38 -58 C50 -36 40 0 0 0Z" fill="#f97316"/>
  <path class="fl f2" d="M0 0 C-18 0 -24 -20 -12 -38 C-8 -30 -4 -30 -2 -36 C0 -50 8 -58 10 -66 C16 -50 26 -40 22 -20 C22 -8 14 0 0 0Z" fill="#facc15"/>
  <path class="fl f3" d="M0 0 C-8 0 -12 -10 -6 -20 C-2 -14 2 -26 4 -30 C8 -22 12 -16 10 -8 C9 -2 5 0 0 0Z" fill="#fff7cc"/></g></g>`;

const FIRE_OBJ = {
  A: { f: [150, 112, 1], d: `${box(96, 112, 60, 58)}${box(150, 96, 52, 74)}${box(120, 70, 44, 42, -6)}<rect x="196" y="160" width="60" height="10" rx="2" fill="#a16207"/><rect x="204" y="150" width="50" height="10" rx="2" fill="#ca8a04"/>` },
  B: { f: [150, 168, 1.1], d: `<ellipse cx="150" cy="172" rx="88" ry="10" fill="#1f2937" opacity=".85"/><g transform="rotate(-78 220 160)"><rect x="200" y="110" width="40" height="56" rx="5" fill="#b91c1c"/><rect x="200" y="124" width="40" height="4" fill="#7f1d1d"/><rect x="200" y="150" width="40" height="4" fill="#7f1d1d"/></g><text x="80" y="150" font-size="14" font-weight="800" fill="#fbbf24" font-family="Cairo,sans-serif">DIESEL</text>` },
  E: { f: [150, 100, .8], d: `<rect x="110" y="40" width="80" height="130" rx="5" fill="#94a3b8"/><rect x="116" y="46" width="68" height="118" rx="3" fill="#cbd5e1"/><line x1="150" y1="46" x2="150" y2="164" stroke="#94a3b8" stroke-width="2"/><path d="M150 56 l-10 18 h9 l-5 14 l14 -20 h-9 l5 -12z" fill="#facc15" stroke="#111" stroke-width="1"/><g stroke="#111" stroke-width="3"><path d="M120 170 v10"/><path d="M135 170 v10"/><path d="M165 170 v10"/></g>` },
  F: { f: [150, 124, .8], d: `<rect x="80" y="140" width="140" height="32" rx="4" fill="#e5e7eb"/><rect x="80" y="140" width="140" height="6" fill="#9ca3af"/><circle cx="110" cy="158" r="5" fill="#374151"/><circle cx="190" cy="158" r="5" fill="#374151"/><ellipse cx="150" cy="134" rx="44" ry="8" fill="#374151"/><path d="M106 132 Q150 150 194 132 L190 126 H110Z" fill="#1f2937"/><rect x="192" y="128" width="50" height="6" rx="3" fill="#111827"/>` },
  C: { f: [150, 66, .7], d: `<rect x="128" y="74" width="44" height="98" rx="18" fill="#f97316"/><rect x="128" y="104" width="44" height="6" fill="#c2410c"/><rect x="142" y="62" width="16" height="14" rx="2" fill="#374151"/><path d="M158 68 h14" stroke="#374151" stroke-width="5"/>` },
  IT: { f: [150, 96, .65], d: `<rect x="70" y="140" width="160" height="10" rx="2" fill="#78350f"/><rect x="80" y="150" width="8" height="24" fill="#78350f"/><rect x="212" y="150" width="8" height="24" fill="#78350f"/><rect x="104" y="76" width="92" height="58" rx="5" fill="#1f2937"/><rect x="110" y="82" width="80" height="46" rx="2" fill="#38bdf8"/><rect x="142" y="134" width="16" height="7" fill="#374151"/><rect x="236" y="96" width="34" height="76" rx="4" fill="#111827"/><g fill="#22c55e"><circle cx="246" cy="108" r="2"/><circle cx="246" cy="118" r="2"/><circle cx="246" cy="128" r="2"/></g>` },
};

const EXT = [
  { id: 'water', name: 'مية', sub: 'Water', band: '#ef4444', spray: '#93c5fd' },
  { id: 'foam', name: 'فوم', sub: 'Foam', band: '#fde68a', spray: '#fef3c7' },
  { id: 'co2', name: 'ثاني أكسيد الكربون', sub: 'CO₂', band: '#111827', spray: '#f1f5f9' },
  { id: 'powder', name: 'بودرة جافة', sub: 'Dry Powder', band: '#3b82f6', spray: '#e0e7ff' },
  { id: 'wetchem', name: 'كيماوي رطب', sub: 'Wet Chemical', band: '#facc15', spray: '#fef9c3' },
];
const extSvg = band => `<path d="M30 16 L48 9 L50 13 L34 20" fill="#111827"/><rect x="22" y="12" width="16" height="10" rx="2" fill="#1f2937"/>
  <path d="M22 18 q-12 4 -14 24" stroke="#111827" stroke-width="3.2" fill="none" stroke-linecap="round"/>
  <rect x="14" y="22" width="32" height="84" rx="14" fill="#dc2626"/><rect x="14" y="44" width="32" height="26" fill="${band}"/>
  <rect x="19" y="27" width="5" height="72" rx="2.5" fill="#fff" opacity=".28"/>`;

// ---------- safety signs (ISO 7010 style), viewBox 0 0 100 100 ----------
const SIGN_IC = {
  nosmoke: (c) => `<rect x="20" y="47" width="48" height="10" fill="${c}"/><rect x="70" y="47" width="9" height="10" fill="${c}"/><path d="M74 41 q-7 -7 0 -13 q7 -6 0 -13" stroke="${c}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`,
  flame: (c) => `<path d="M50 16 C61 33 73 44 69 62 C66 76 58 83 50 83 C39 83 30 74 31 61 C32 51 40 46 43 35 C47 44 50 47 52 54 C58 46 57 30 50 16Z" fill="${c}"/>`,
  phone: (c, b) => `<rect x="35" y="20" width="30" height="60" rx="6" fill="${c}"/><rect x="40" y="28" width="20" height="40" fill="${b}"/><circle cx="50" cy="74" r="2.8" fill="${b}"/>`,
  bolt: (c) => `<path d="M58 12 L26 56 H47 L38 90 L74 42 H53 L64 12Z" fill="${c}"/>`,
  skull: (c, b) => `<circle cx="50" cy="40" r="21" fill="${c}"/><rect x="39" y="52" width="22" height="15" rx="4" fill="${c}"/><circle cx="42" cy="40" r="5.5" fill="${b}"/><circle cx="58" cy="40" r="5.5" fill="${b}"/><rect x="44" y="60" width="3" height="7" fill="${b}"/><rect x="53" y="60" width="3" height="7" fill="${b}"/><path d="M22 74 L78 92 M78 74 L22 92" stroke="${c}" stroke-width="7" stroke-linecap="round"/>`,
  excl: (c) => `<rect x="43" y="14" width="14" height="50" rx="6" fill="${c}"/><circle cx="50" cy="80" r="8" fill="${c}"/>`,
  helmet: (c, b) => `<path d="M22 62 A28 28 0 0 1 78 62 Z" fill="${c}"/><rect x="15" y="60" width="70" height="10" rx="5" fill="${c}"/><rect x="45" y="31" width="10" height="26" rx="3" fill="${b}" opacity=".35"/><path d="M34 74 Q50 88 66 74" stroke="${c}" stroke-width="4" fill="none"/>`,
  goggles: (c, b) => `<path d="M16 48 Q16 36 32 36 H68 Q84 36 84 48 V56 Q84 67 71 67 Q60 67 56 58 Q50 53 44 58 Q40 67 29 67 Q16 67 16 56Z" fill="${c}"/><rect x="23" y="44" width="20" height="13" rx="6" fill="${b}" opacity=".45"/><rect x="57" y="44" width="20" height="13" rx="6" fill="${b}" opacity=".45"/>`,
  ears: (c) => `<path d="M28 58 Q28 20 50 20 Q72 20 72 58" stroke="${c}" stroke-width="7" fill="none"/><rect x="16" y="48" width="20" height="32" rx="9" fill="${c}"/><rect x="64" y="48" width="20" height="32" rx="9" fill="${c}"/>`,
  cross: (c) => `<path d="M39 18 h22 v21 h21 v22 h-21 v21 h-22 v-21 h-21 v-22 h21z" fill="${c}"/>`,
  exit: (c) => `<rect x="58" y="16" width="28" height="68" fill="none" stroke="${c}" stroke-width="5"/><circle cx="36" cy="24" r="7" fill="${c}"/>
     <path d="M34 34 L28 56 M31 40 L46 48 M31 40 L18 47 M28 56 L41 68 L40 84 M28 56 L18 71 L9 71" stroke="${c}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
  assembly: (c) => { const a = `<path d="M14 14 L34 34" stroke="${c}" stroke-width="6" stroke-linecap="round"/><path d="M36 22 V36 H22" stroke="${c}" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
    return `${[0, 90, 180, 270].map(r => `<g transform="rotate(${r} 50 50)">${a}</g>`).join('')}<g fill="${c}"><circle cx="43" cy="43" r="5.5"/><circle cx="57" cy="43" r="5.5"/><circle cx="43" cy="57" r="5.5"/><circle cx="57" cy="57" r="5.5"/></g>`; },
  ext: (c) => `<rect x="42" y="34" width="22" height="54" rx="9" fill="${c}"/><rect x="47" y="22" width="12" height="12" fill="${c}"/><path d="M58 25 L74 18" stroke="${c}" stroke-width="5" stroke-linecap="round"/><path d="M46 26 Q28 30 26 54" stroke="${c}" stroke-width="4.5" fill="none" stroke-linecap="round"/><path d="M22 72 c4 -6 6 -10 4 -16 c6 4 8 10 6 16z" fill="${c}"/>`,
};
const SIGNS = [
  { id: 'nosmoke', ic: 'nosmoke', cat: 'p', name: 'ممنوع التدخين' },
  { id: 'noflame', ic: 'flame', cat: 'p', name: 'ممنوع اللهب المكشوف' },
  { id: 'nophone', ic: 'phone', cat: 'p', name: 'ممنوع استخدام الموبايل' },
  { id: 'volt', ic: 'bolt', cat: 'w', name: 'خطر كهرباء' },
  { id: 'flam', ic: 'flame', cat: 'w', name: 'تحذير: مواد قابلة للاشتعال' },
  { id: 'toxic', ic: 'skull', cat: 'w', name: 'تحذير: مواد سامة' },
  { id: 'general', ic: 'excl', cat: 'w', name: 'تحذير عام – انتبه' },
  { id: 'mhelmet', ic: 'helmet', cat: 'm', name: 'لبس الخوذة إلزامي' },
  { id: 'mgoggles', ic: 'goggles', cat: 'm', name: 'لبس النضارة الواقية إلزامي' },
  { id: 'mears', ic: 'ears', cat: 'm', name: 'لبس واقي السمع إلزامي' },
  { id: 'firstaid', ic: 'cross', cat: 's', name: 'إسعافات أولية' },
  { id: 'exit', ic: 'exit', cat: 's', name: 'مخرج طوارئ' },
  { id: 'assembly', ic: 'assembly', cat: 's', name: 'نقطة التجمع' },
  { id: 'ext', ic: 'ext', cat: 'f', name: 'طفاية حريق' },
];
const CAT = {
  p: 'الدايرة الحمرا بخط مايل = ممنوع',
  w: 'المثلث الأصفر = تحذير من خطر',
  m: 'الدايرة الزرقا = إلزامي (لازم تعمله)',
  s: 'المربع الأخضر = أمان وطوارئ',
  f: 'المربع الأحمر = معدات مكافحة الحريق',
};
function signSvg(s) {
  const ic = SIGN_IC[s.ic];
  if (s.cat === 'p') return `<circle cx="50" cy="50" r="42" fill="#fff" stroke="#d91f26" stroke-width="9"/>${ic('#111', '#fff')}<line x1="21" y1="21" x2="79" y2="79" stroke="#d91f26" stroke-width="9"/>`;
  if (s.cat === 'w') return `<path d="M50 8 L95 89 H5Z" fill="#ffd200" stroke="#111" stroke-width="6" stroke-linejoin="round"/><g transform="translate(50 63) scale(.5) translate(-50 -50)">${ic('#111', '#ffd200')}</g>`;
  if (s.cat === 'm') return `<circle cx="50" cy="50" r="47" fill="#1565c0"/>${ic('#fff', '#1565c0')}`;
  const bg = s.cat === 's' ? '#15803d' : '#d91f26';
  return `<rect x="3" y="3" width="94" height="94" rx="8" fill="${bg}"/>${ic('#fff', bg)}`;
}

// ---------- level icons ----------
const LICON = {
  solar: `<circle cx="74" cy="22" r="11" fill="#fde047"/><g stroke="#fde047" stroke-width="4" stroke-linecap="round"><path d="M74 3v5M74 36v5M55 22h5M88 22h5M61 9l3 3M84 32l3 3M87 9l-3 3"/></g><path d="M10 62 L58 50 L72 66 L22 80Z" fill="#1e3a8a" stroke="#fff" stroke-width="3"/><path d="M26 59 L38 76 M42 55 L54 72 M16 70 L64 58" stroke="#93c5fd" stroke-width="2"/><rect x="38" y="72" width="5" height="20" fill="#e5e7eb"/><path d="M4 94 Q50 84 96 94" stroke="#fcd34d" stroke-width="5" fill="none"/>`,
  hunt: `<circle cx="42" cy="42" r="22" fill="none" stroke="#fff" stroke-width="8"/><path d="M58 58 L80 80" stroke="#fff" stroke-width="10" stroke-linecap="round"/><path d="M42 30 v14 M42 50 v3" stroke="#fff" stroke-width="5" stroke-linecap="round"/>`,
  ppe: `<path d="M18 62 A32 32 0 0 1 82 62 Z" fill="#fff"/><rect x="10" y="58" width="80" height="12" rx="6" fill="#fff"/><rect x="44" y="26" width="12" height="30" rx="4" fill="#000" opacity=".15"/>`,
  fire: `<path d="M50 12 C62 30 76 42 72 62 C69 78 60 88 50 88 C37 88 27 78 28 64 C29 52 38 46 41 34 C45 44 49 48 51 56 C58 46 57 28 50 12Z" fill="#fff"/>`,
  signs: `<path d="M50 12 L90 84 H10Z" fill="none" stroke="#fff" stroke-width="8" stroke-linejoin="round"/><rect x="45" y="36" width="10" height="26" rx="4" fill="#fff"/><circle cx="50" cy="72" r="5.5" fill="#fff"/>`,
  tf: `<path d="M14 52 L32 70 L56 38" stroke="#fff" stroke-width="10" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M64 46 L86 68 M86 46 L64 68" stroke="#fff" stroke-width="9" stroke-linecap="round"/>`,
  hunt2: `<rect x="14" y="40" width="34" height="34" rx="3" fill="#fff"/><rect x="52" y="40" width="34" height="34" rx="3" fill="#fff" opacity=".8"/><rect x="33" y="10" width="34" height="30" rx="3" fill="#fff" opacity=".9"/><rect x="8" y="80" width="84" height="6" rx="3" fill="#fff"/>`,
  world: `<path d="M50 8 L88 30 V70 L50 92 L12 70 V30Z" fill="#fff" opacity=".25"/><path d="M50 8 L88 30 L50 52 L12 30Z" fill="#fff" opacity=".9"/><path d="M50 52 V92 L12 70 V30Z" fill="#fff" opacity=".55"/><path d="M36 30 A14 14 0 0 1 64 30 Z" fill="#ffc21a"/><rect x="31" y="28" width="38" height="5" rx="2.5" fill="#ffc21a"/>`,
  lock: `<rect x="24" y="44" width="52" height="40" rx="8" fill="#fff"/><path d="M34 44 V32 a16 16 0 0 1 32 0 V44" stroke="#fff" stroke-width="8" fill="none"/>`,
  shield: `<path d="M50 6 L88 20 V48 C88 72 70 88 50 96 C30 88 12 72 12 48 V20Z" fill="#ffc21a"/><path d="M34 50 L46 62 L68 38" stroke="#0b1736" stroke-width="9" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
};
