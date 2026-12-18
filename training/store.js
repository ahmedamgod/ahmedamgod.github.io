/*
 * طبقة البيانات: نفس الدوال بتشتغل على Firebase أو على وضع التجربة (localStorage).
 *
 * التطبيق بيخدم أكتر من مشروع: كل مشروع ليه بياناته لوحده تحت projects/{id}/...
 * (العمال، المحاضرات، الحضور، الأوامر). الحسابات (users) مربوطة بمشروع عن طريق projectId.
 * حساب admin هو صاحب التطبيق: بيشوف كل المشاريع ويوافق على المشاريع الجديدة.
 */
(function () {
  "use strict";

  const MASTER_USERNAME = "admin";
  const EMAIL_DOMAIN = "hse.example.com";
  const SA_PROJECT_KEY = "hse_sa_project";
  const LEGACY_PROJECT_ID = "nefer";
  const LEGACY_PROJECT_NAME = "Nefer – Hassan Allam";

  /* ---------- helpers ---------- */
  const pad = (n) => String(n).padStart(2, "0");
  function todayStr(d = new Date()) {
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }
  function normalizeArabic(s) {
    return String(s || "")
      .replace(/[ً-ْٰـ]/g, "")
      .replace(/[أإآٱ]/g, "ا")
      .replace(/ة/g, "ه")
      .replace(/ى/g, "ي")
      .replace(/ؤ/g, "و")
      .replace(/ئ/g, "ي")
      .toLowerCase()
      .replace(/\s+/g, " ")
      .trim();
  }
  function nameTokens(name) {
    return Array.from(new Set(normalizeArabic(name).split(" ").filter(Boolean)));
  }
  function matchesName(worker, q) {
    const words = normalizeArabic(q).split(" ").filter(Boolean);
    if (!words.length) return false;
    const toks = worker.tokens || nameTokens(worker.name);
    return words.every((w) => toks.some((t) => t.startsWith(w)));
  }
  function randomCode(n = 8) {
    const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const arr = new Uint32Array(n);
    crypto.getRandomValues(arr);
    return Array.from(arr, (x) => abc[x % abc.length]).join("");
  }
  const randomTopic = () => "hse-" + randomCode(16).toLowerCase();
  const cleanUsername = (u) => String(u || "").trim().toLowerCase().split("@")[0];
  const usernameToEmail = (u) => cleanUsername(u) + "@" + EMAIL_DOMAIN;
  const cleanCode = (c) => String(c || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  const saGet = () => { try { return localStorage.getItem(SA_PROJECT_KEY) || ""; } catch (e) { return ""; } };
  const saSet = (v) => { try { if (v) localStorage.setItem(SA_PROJECT_KEY, v); else localStorage.removeItem(SA_PROJECT_KEY); } catch (e) {} };

  function prepareWorker(w) {
    const out = Object.assign({}, w);
    out.name = String(out.name || "").trim().replace(/\s+/g, " ");
    out.nameNorm = normalizeArabic(out.name);
    out.tokens = nameTokens(out.name);
    if (!out.code) out.code = randomCode();
    return out;
  }
  function inactiveMsg(u) {
    if (!u) return "الحساب ده مش موجود، كلم الأدمن";
    if (u.status === "pending" && u.isOwner) return "طلب المشروع لسه مستني موافقة صاحب التطبيق";
    if (u.status === "pending") return "طلبك لسه مستني موافقة الأدمن";
    if (u.status === "rejected") return "الطلب ده اترفض، كلم الأدمن";
    return "الحساب ده متوقف، كلم الأدمن";
  }
  function checkUsername(username) {
    if (!/^[a-z0-9._-]{3,30}$/.test(username)) throw new Error("اسم المستخدم بالإنجليزي وأرقام بس (3 حروف على الأقل)");
    if (username === MASTER_USERNAME) throw new Error("اسم المستخدم ده محجوز");
  }
  /* ---- positions, levels and features ----
     Each position has a level; the level gives a set of features (caps). An approver can add extra
     features on top. Nobody can give a level or a feature above his own. */
  const POSITIONS = [
    { key: "HSE Manager", ar: "مدير السلامة" },
    { key: "HSE Section Head", ar: "رئيس قسم السلامة" },
    { key: "Senior HSE Engineer", ar: "مهندس سلامة أول" },
    { key: "HSE Engineer", ar: "مهندس سلامة" },
    { key: "Senior HSE Supervisor", ar: "مشرف سلامة أول" },
    { key: "HSE Supervisor", ar: "مشرف سلامة" },
    { key: "HSE Officer", ar: "أخصائي سلامة" },
    { key: "HSE Inspector", ar: "مفتش سلامة" },
    { key: "HSE Trainer", ar: "مدرب سلامة" }
  ];
  const CAPS = [
    { key: "induction", ar: "تسجيل عمال جديدة (اندكشن) وطباعة الكروت" },
    { key: "import", ar: "استيراد إكسل" },
    { key: "orders", ar: "إرسال أوامر إدارية" },
    { key: "reports", ar: "كل التقارير وتعديل المحاضرات" },
    { key: "approve", ar: "قبول طلبات الحسابات" },
    { key: "manage", ar: "إدارة الحسابات (إيقاف، باسورد جديد)" }
  ];
  const ALL_CAPS = CAPS.map((c) => c.key);
  // old accounts: master = these features, officer = none
  const MASTER_CAPS = ["induction", "import", "orders", "reports", "approve"];
  /** a "senior" account (can approve or manage people, or is the safety manager): only the app owner can stop/edit it */
  const seniorOf = (u) => !!u && (u.username === MASTER_USERNAME || !!u.isOwner || capsOf(u).some((c) => c === "approve" || c === "manage"));
  const levelOf = (u) => !u ? 0 : u.username === MASTER_USERNAME ? 6 : u.isOwner ? 5 : seniorOf(u) ? 3 : 1;
  function capsOf(u) {
    if (!u) return [];
    if (u.username === MASTER_USERNAME || u.isOwner) return ALL_CAPS.slice();
    return Array.isArray(u.caps) ? u.caps.filter((c) => ALL_CAPS.includes(c)) : u.role === "master" ? MASTER_CAPS.slice() : [];
  }
  /** fields to save: the position is only a title; the features are chosen one by one */
  function accessPatch(position, caps) {
    caps = Array.from(new Set(caps || [])).filter((c) => ALL_CAPS.includes(c));
    const senior = caps.includes("approve") || caps.includes("manage");
    return { position, jobTitle: position, caps, extraCaps: [], role: senior || caps.includes("orders") ? "master" : "officer" };
  }
  /** can `cur` give these features? (only ones he has; approve/manage only from the safety manager or the app owner) */
  function checkGrant(cur, patch) {
    if (cur.superAdmin) return;
    if (patch.caps.some((c) => !cur.caps.includes(c))) throw new Error("مينفعش تدّي ميزة إنت نفسك معندكش");
    if (!cur.isOwner && patch.caps.some((c) => c === "approve" || c === "manage")) throw new Error("ميزة قبول الطلبات وإدارة الحسابات بيدّيها مدير السيفتي أو صاحب التطبيق بس");
  }

  /** shape the logged-in account the way the app expects */
  function makeCurrent(uid, u, projectId) {
    const superAdmin = u.username === MASTER_USERNAME;
    const level = levelOf(u), caps = capsOf(u);
    return {
      level, caps,
      position: u.position || u.jobTitle || "",
      uid, username: u.username, name: u.name, active: u.active,
      projectId: projectId || null,
      superAdmin,
      isOwner: !!u.isOwner,
      owner: superAdmin || !!u.isOwner,                  // can delete accounts / wipe project data
      role: superAdmin || u.isOwner || level >= 3 ? "master" : "officer",
      // signed in but still waiting for approval: sees a waiting screen, no project data
      pending: !superAdmin && u.active !== true && u.status === "pending",
      pendingProjectName: u.projectName || ""
    };
  }
  const byTsDesc = (a, b) => (b.ts || 0) - (a.ts || 0);
  window.HSE_ACCESS = { get POSITIONS() { return POSITIONS; }, get CAPS() { return CAPS; },
    capsOf: (u) => capsOf(u), seniorOf: (u) => seniorOf(u) };
  /** masters (and the safety manager) can only be stopped/removed by the app owner */
  const LOCKED_MSG = "الماستر محدش يقدر يوقفه أو يمسحه غير صاحب التطبيق. ابعتله طلب.";
  const lockedFor = (cur, u) => !!u && !cur.superAdmin && seniorOf(u) && u.status !== "pending";
  const rolePatch = (r) => r === "owner" ? { role: "master", isOwner: true, caps: ALL_CAPS.slice(), extraCaps: [] }
    : r === "master" ? { role: "master", isOwner: false, caps: MASTER_CAPS.slice(), extraCaps: [] }
    : { role: "officer", isOwner: false, caps: [], extraCaps: [] };
  const ATT_TOPIC_IMPORT = "Induction – استيراد من إكسل";

  /* =========================================================
   *  DEMO STORE (localStorage) — نفس الشكل بتاع Firebase
   * ========================================================= */
  function DemoStore(opts = {}) {
    const KEY = opts.key || "hse_training_demo_v2";
    const SESSION_KEY = opts.key ? opts.key + "_user" : "hse_training_demo_user";
    const box = opts.storage || localStorage;
    let data;
    try { data = JSON.parse(box.getItem(KEY) || "null"); } catch (e) { data = null; }
    if (!data && opts.seed) data = opts.seed();
    if (!data) {
      data = {
        users: { u_admin: { uid: "u_admin", username: "admin", password: "admin", name: "مدير النظام", role: "master", isOwner: true, projectId: "demo", active: true, ts: Date.now() } },
        projects: { demo: { id: "demo", name: "مشروع تجريبي", code: "DEMO01", status: "active", notifyTopic: "", createdBy: "u_admin", ts: Date.now() } },
        codes: { DEMO01: { pid: "demo" } },
        p: {}
      };
    }
    const save = () => { try { box.setItem(KEY, JSON.stringify(data)); } catch (e) { console.warn(e); } };
    let current = null, project = null;
    const listeners = [];
    const emit = () => listeners.forEach((cb) => cb(current));
    const vals = (o) => Object.values(o || {});
    const tick = () => new Promise((r) => setTimeout(r, 30));
    const D = () => {
      const pid = current && current.projectId;
      if (!pid) throw new Error("مفيش مشروع مختار");
      if (!data.p[pid]) data.p[pid] = { workers: {}, faces: {}, sessions: {}, attendance: {}, announcements: {} };
      return data.p[pid];
    };
    function setCurrent(u) {
      const pid = (u.username === MASTER_USERNAME && saGet() && data.projects[saGet()]) ? saGet() : u.projectId;
      current = makeCurrent(u.uid, u, pid);
      project = pid ? data.projects[pid] || null : null;
    }
    const projUsers = () => vals(data.users).filter((u) => u.projectId === current.projectId || (u.username === MASTER_USERNAME && current.superAdmin && false));
    const pubUser = (u) => ({ uid: u.uid, username: u.username, name: u.name, role: u.role, isOwner: !!u.isOwner, position: u.position, level: u.level, caps: u.caps, extraCaps: u.extraCaps, requestedLevel: u.requestedLevel, active: u.active, status: u.status, jobTitle: u.jobTitle, company: u.company, phone: u.phone, ts: u.ts, projectId: u.projectId });
    function newProjectRecord(name, createdBy, status) {
      let code; do { code = randomCode(6); } while (data.codes[code]);
      const id = "p_" + randomCode(10).toLowerCase();
      data.projects[id] = { id, name, code, status, notifyTopic: randomTopic(), createdBy, ts: Date.now() };
      data.codes[code] = { pid: id };
      return data.projects[id];
    }

    return {
      mode: opts.mode || "demo",
      async init() {
        try {
          const uid = opts.autoUser || sessionStorage.getItem(SESSION_KEY);
          if (uid && data.users[uid] && (data.users[uid].active || data.users[uid].status === "pending")) setCurrent(data.users[uid]);
        } catch (e) {}
        save();
        setTimeout(emit, 0);
      },
      onAuth(cb) { listeners.push(cb); },
      currentUser() { return current; },
      currentProject() { return current && current.pending ? null : project; },
      takeNotice() { return ""; },
      async login(username, password, code) {
        await tick();
        const un = cleanUsername(username);
        const p = code && un === MASTER_USERNAME ? await this.lookupCode(code) : null;
        const u = vals(data.users).find((x) => x.username === un);
        if (!u || u.password !== password) throw new Error("اسم المستخدم أو الباسورد غلط");
        if (!u.active && u.status !== "pending") throw new Error(inactiveMsg(u));
        if (un === MASTER_USERNAME && p) saSet(p.pid);
        setCurrent(u);
        try { sessionStorage.setItem(SESSION_KEY, u.uid); } catch (e) {}
        emit();
      },
      async logout() { current = null; project = null; try { sessionStorage.removeItem(SESSION_KEY); } catch (e) {} emit(); },
      hasGoogle() { return false; },

      /* ---- المشاريع ---- */
      async listPublicProjects() { await tick(); return vals(data.projects).filter((p) => p.status === "active" && p.id !== "guest").map((p) => ({ code: p.code, pid: p.id, name: p.name })).sort((a, b) => a.name.localeCompare(b.name, "ar")); },
      async lookupCode(code) { await tick(); const c = data.codes[cleanCode(code)]; const p = c && data.projects[c.pid]; return p && p.status === "active" ? { pid: p.id, name: p.name } : null; },
      async listProjects() { await tick(); return vals(data.projects).map((p) => Object.assign({}, p, { owner: vals(data.users).find((u) => u.projectId === p.id && u.isOwner) || null, users: vals(data.users).filter((u) => u.projectId === p.id).length })).sort(byTsDesc); },
      async createProject(name) {
        await tick();
        if (!current.superAdmin) throw new Error("ده لصاحب التطبيق بس");
        return newProjectRecord(name, current.uid, "active");
      },
      /** requesterRole: "owner" (مدير السيفتي) | "master" | "officer" — the app owner decides */
      async decideProject(pid, approve, requesterRole = "owner") {
        await tick();
        if (!current.superAdmin) throw new Error("ده لصاحب التطبيق بس");
        const p = data.projects[pid]; if (!p) return;
        p.status = approve ? "active" : "rejected";
        vals(data.users).filter((u) => u.projectId === pid && u.uid === p.createdBy).forEach((u) =>
          Object.assign(u, approve ? Object.assign({ active: true, status: "approved" }, rolePatch(requesterRole)) : { active: false, status: "rejected" }));
        save();
      },
      /** app owner: move an account to another project (approved there with the chosen role) */
      async moveUser(uid, pid, role = "officer") {
        await tick();
        if (!current.superAdmin) throw new Error("ده لصاحب التطبيق بس");
        const u = data.users[uid], np = data.projects[pid];
        if (!u || !np || np.status !== "active") throw new Error("المشروع ده مش موجود");
        const old = data.projects[u.projectId];
        if (old && old.id !== pid && old.status === "pending" && old.createdBy === uid) { old.status = "rejected"; if (data.codes[old.code]) data.codes[old.code].active = false; }
        Object.assign(u, { projectId: pid, projectName: np.name, active: true, status: "approved", movedBy: current.name, movedAt: Date.now() }, rolePatch(role));
        save();
        if (role === "owner") await this.setProjectManager(uid);
      },
      /** a waiting account picked the wrong project: switch its request to another project */
      async requestMove(pid) {
        await tick();
        const u = data.users[current.uid], np = data.projects[pid];
        if (!u || u.status !== "pending" || !np || np.status !== "active") throw new Error("مينفعش تغيّر المشروع دلوقتي");
        const old = data.projects[u.projectId];
        if (old && old.status === "pending" && old.createdBy === u.uid) { old.status = "rejected"; if (data.codes[old.code]) data.codes[old.code].active = false; }
        Object.assign(u, { projectId: pid, projectName: np.name, role: "officer", isOwner: false, movedAt: Date.now() });
        save(); setCurrent(u); emit();
      },
      async setProjectManager(uid) {
        await tick();
        if (!current.superAdmin) throw new Error("اختيار مدير السيفتي لصاحب التطبيق بس");
        const target = data.users[uid]; if (!target) return;
        vals(data.users).filter((u) => u.projectId === target.projectId && u.isOwner && u.username !== MASTER_USERNAME).forEach((u) => Object.assign(u, rolePatch("master")));
        Object.assign(target, { isOwner: true, role: "master" });
        save();
      },
      async renameProject(name) {
        await tick();
        if (!current.owner) throw new Error("ده لمدير السيفتي بس");
        project.name = name; save(); return project;
      },
      async switchProject(pid) {
        if (!current.superAdmin) return;
        saSet(pid); setCurrent(data.users[current.uid]); emit();
      },
      async needsMigration() { return false; },
      onSyncState(cb) { cb({ online: true, pending: 0, syncing: false, synced: true, lastSync: Date.now() }); },
      syncInfo() { return { online: true, pending: 0, synced: true }; },
      async sync() {},
      async projectSize() { const P = D(); return { workers: vals(P.workers).length, attendance30: vals(P.attendance).length }; },
      async setProjectCode(pid, code) {
        await tick();
        if (!current.superAdmin) throw new Error("ده لصاحب التطبيق بس");
        code = cleanCode(code);
        if (code.length < 4 || code.length > 12) throw new Error("الكود من 4 لـ 12 حرف أو رقم");
        if (data.codes[code]) throw new Error("الكود ده مستخدم في مشروع تاني");
        const pr = data.projects[pid]; if (!pr) return;
        delete data.codes[pr.code]; data.codes[code] = { pid }; pr.code = code; save();
        if (project && project.id === pid) project.code = code;
      },

      /* ---- الحسابات ---- */
      async listUsers() { await tick(); return projUsers().map(pubUser).sort((a, b) => a.name.localeCompare(b.name)); },
      async register({ username, password, name, jobTitle, company, phone, code, newProjectName }) {
        await tick();
        const position = jobTitle;
        username = cleanUsername(username); checkUsername(username);
        if (vals(data.users).some((u) => u.username === username)) throw new Error("اسم المستخدم ده موجود قبل كده، اختار غيره");
        if (String(password).length < 6) throw new Error("الباسورد لازم يكون 6 حروف أو أرقام على الأقل");
        const uid = "u_" + randomCode();
        let projectId, isOwner = false, role = "officer";
        if (newProjectName) { projectId = newProjectRecord(newProjectName, uid, "pending").id; isOwner = true; role = "master"; }
        else { const p = await this.lookupCode(code); if (!p) throw new Error("كود المشروع غلط"); projectId = p.pid; }
        const pname = newProjectName || ((await this.lookupCode(code)) || {}).name || "";
        data.users[uid] = { uid, username, password, name, jobTitle, position, company, phone, role, isOwner, projectId, projectName: pname, active: false, status: "pending", ts: Date.now() };
        save();
      },
      watchRequests(cb) {
        const push = () => { if (!current) return; cb({ users: vals(data.users).filter((u) => u.projectId === current.projectId && u.status === "pending"),
          projects: current.superAdmin ? vals(data.projects).filter((p) => p.status === "pending") : [],
          staff: current.superAdmin ? vals(data.staffRequests || {}).filter((r) => r.status === "pending") : [] }); };
        this._reqCb = push; setTimeout(push, 0);
        const onStorage = (e) => { if (e.key === KEY) { try { data = JSON.parse(e.newValue) || data; } catch (x) {} push(); } };
        window.addEventListener("storage", onStorage);
        return () => { this._reqCb = null; window.removeEventListener("storage", onStorage); };
      },
      /** access = { position, extra } */
      async decideRequest(uid, approve, access) {
        await tick();
        const u = data.users[uid]; if (!u) return;
        let patch = { active: false, status: "rejected", rejectedBy: current.name };
        if (approve) { const a = accessPatch(access.position, access.caps); checkGrant(current, a); patch = Object.assign(a, { active: true, status: "approved", approvedBy: current.name }); }
        Object.assign(u, patch);
        save(); if (this._reqCb) this._reqCb();
      },
      async setUserAccess(uid, access) {
        await tick();
        const u = data.users[uid]; if (!u) return;
        if (lockedFor(current, u) || (!current.superAdmin && !current.caps.includes("manage"))) throw new Error("تعديل مزايا الحساب ده لصاحب التطبيق بس");
        const a = accessPatch(access.position, access.caps); checkGrant(current, a);
        Object.assign(u, a); save();
      },
      async createUser({ username, password, name, position, caps }) {
        await tick();
        username = cleanUsername(username); checkUsername(username);
        if (vals(data.users).some((u) => u.username === username)) throw new Error("اسم المستخدم ده موجود قبل كده");
        const a = accessPatch(position, caps); checkGrant(current, a);
        const uid = "u_" + randomCode();
        data.users[uid] = Object.assign({ uid, username, password, name, projectId: current.projectId, active: true, ts: Date.now() }, a);
        save();
      },
      async setUserActive(uid, active) {
        await tick();
        const u = data.users[uid]; if (!u) return;
        if (lockedFor(current, u)) throw new Error(LOCKED_MSG);
        u.active = active; save();
      },
      async deleteUser(uid) {
        await tick();
        if (!current.owner) throw new Error("حذف الحسابات لمدير السيفتي بس");
        const u = data.users[uid]; if (!u) return;
        if (u.username === MASTER_USERNAME || lockedFor(current, u)) throw new Error(LOCKED_MSG);
        delete data.users[uid]; save();
      },
      async requestStaffChange(uid, action) {
        await tick();
        const u = data.users[uid]; if (!u) return;
        data.staffRequests = data.staffRequests || {};
        const id = "r_" + randomCode();
        data.staffRequests[id] = { id, pid: current.projectId, projectName: project ? project.name : "", uid, name: u.name, username: u.username, action, by: current.uid, byName: current.name, status: "pending", ts: Date.now() };
        save();
      },
      async decideStaff(id, approve) {
        if (!current.superAdmin) throw new Error("ده لصاحب التطبيق بس");
        const r = (data.staffRequests || {})[id]; if (!r) return;
        if (approve) { if (r.action === "delete") await this.deleteUser(r.uid); else await this.setUserActive(r.uid, false); }
        r.status = approve ? "approved" : "rejected"; save(); if (this._reqCb) this._reqCb();
      },
      async resetPassword(uid, password) {
        await tick();
        const u = data.users[uid];
        if (!u) throw new Error("مش موجود");
        if (u.username === MASTER_USERNAME || lockedFor(current, u)) throw new Error("باسورد الماستر بيغيّره صاحب التطبيق بس");
        if (String(password).length < 6) throw new Error("الباسورد لازم يكون 6 حروف أو أرقام على الأقل");
        u.password = password; save();
      },

      /* ---- العمال ---- */
      async getWorker(nid) { await tick(); return D().workers[nid] || null; },
      async getWorkerByCode(code) { await tick(); return vals(D().workers).find((w) => w.code === code) || null; },
      async createWorker(w) {
        await tick();
        if (current.role !== "master") throw new Error("تسجيل العمال الجداد من الأدمن بس");
        if (D().workers[w.nid]) throw new Error("العامل ده متسجل قبل كده");
        const out = prepareWorker(Object.assign({}, w, { ts: Date.now(), createdBy: current.uid, createdByName: current.name }));
        D().workers[w.nid] = out; save(); return out;
      },
      async updateWorker(nid, patch) {
        await tick();
        const w = D().workers[nid]; if (!w) throw new Error("مش موجود");
        const out = prepareWorker(Object.assign({}, w, patch));
        D().workers[nid] = out; save(); return out;
      },
      async deleteWorker(nid) { await tick(); delete D().workers[nid]; delete D().faces[nid]; save(); },
      async deleteWorkers(nids) { await tick(); nids.forEach((n) => { delete D().workers[n]; delete D().faces[n]; }); save(); },
      async searchWorkers(q) { await tick(); return vals(D().workers).filter((w) => matchesName(w, q)).slice(0, 30); },
      async listAllWorkers() { await tick(); return vals(D().workers).sort(byTsDesc); },
      async existingIds(ids) { await tick(); return new Set(ids.filter((id) => D().workers[id])); },
      async importWorkers(items, onProgress) {
        if (current.role !== "master") throw new Error("الاستيراد من الأدمن بس");
        const P = D(), sessions = {};
        let done = 0;
        for (const it of items) {
          if (P.workers[it.worker.nid]) continue;
          let s = sessions[it.date];
          if (!s) {
            const id = "s_" + Date.now().toString(36) + randomCode().slice(0, 4);
            s = sessions[it.date] = { id, type: "induction", topic: ATT_TOPIC_IMPORT, location: "", date: it.date, officerUid: current.uid, officerUsername: current.username, officerName: current.name, ts: Date.now(), count: 0, imported: true };
            P.sessions[id] = s;
          }
          const w = prepareWorker(Object.assign({}, it.worker, { inductionDate: it.date, inductionBy: current.name, ts: Date.now(), createdBy: current.uid, createdByName: current.name, imported: true }));
          P.workers[w.nid] = w;
          const aid = s.id + "_" + w.nid;
          P.attendance[aid] = { id: aid, sessionId: s.id, nid: w.nid, workerName: w.name, company: w.company || "", type: "induction", topic: s.topic, date: s.date, officerUid: current.uid, officerUsername: current.username, officerName: current.name, ts: Date.now(), imported: true };
          s.count++; done++;
          if (onProgress && done % 50 === 0) onProgress(done);
        }
        save();
        return done;
      },
      async listFaces() { await tick(); return vals(D().faces); },
      async saveFace(nid, name, descriptor) { D().faces[nid] = { nid, name, d: descriptor }; save(); },

      /* ---- المحاضرات والحضور ---- */
      async createSession(s) {
        await tick();
        const id = "s_" + Date.now().toString(36) + randomCode().slice(0, 4);
        if (s.type !== "daily" && current.role !== "master") throw new Error("الاندكشن بيتسجل من الأدمن بس");
        const out = Object.assign({ id, date: todayStr(), officerUid: current.uid, officerUsername: current.username, officerName: current.name, ts: Date.now(), count: 0 }, s);
        D().sessions[id] = out; save(); return out;
      },
      async getSession(id) { await tick(); return D().sessions[id] || null; },
      async listSessionsByDate(date) { await tick(); return vals(D().sessions).filter((s) => s.date === date).sort(byTsDesc); },
      async listSessionsRange(from, to) { await tick(); return vals(D().sessions).filter((s) => s.date >= from && s.date <= to).sort(byTsDesc); },
      async setSessionCount(id, n) { if (D().sessions[id]) { D().sessions[id].count = n; save(); } },
      async deleteSessions(ids) {
        await tick();
        if (current.role !== "master") throw new Error("مسح المحاضرات من الأدمن بس");
        const P = D(), set = new Set(ids);
        Object.keys(P.attendance).forEach((k) => { if (set.has(P.attendance[k].sessionId)) delete P.attendance[k]; });
        ids.forEach((id) => delete P.sessions[id]);
        save();
      },
      async addAttendance(session, worker) {
        await tick();
        const P = D(), id = session.id + "_" + worker.nid;
        if (P.attendance[id]) return { duplicate: true, rec: P.attendance[id] };
        const rec = { id, sessionId: session.id, nid: worker.nid, workerName: worker.name, company: worker.company || "", type: session.type, topic: session.topic, date: session.date,
          officerUid: current.uid, officerUsername: current.username, officerName: current.name, ts: Date.now() };
        P.attendance[id] = rec;
        if (P.sessions[session.id]) P.sessions[session.id].count = (P.sessions[session.id].count || 0) + 1;
        save(); return { duplicate: false, rec };
      },
      async removeAttendance(id) {
        await tick();
        const P = D(), rec = P.attendance[id]; if (!rec) return;
        delete P.attendance[id];
        const s = P.sessions[rec.sessionId]; if (s) s.count = Math.max(0, (s.count || 1) - 1);
        save();
      },
      async listAttendanceBySession(sid) { await tick(); return vals(D().attendance).filter((a) => a.sessionId === sid).sort(byTsDesc); },
      async listAttendanceByWorker(nid) { await tick(); return vals(D().attendance).filter((a) => a.nid === nid).sort(byTsDesc); },
      async listAttendanceRange(from, to) { await tick(); return vals(D().attendance).filter((a) => a.date >= from && a.date <= to).sort(byTsDesc); },

      /* ---- الأوامر الإدارية ---- */
      watchAnnouncements(cb) {
        const push = () => { try { cb(vals(D().announcements).sort(byTsDesc).slice(0, 30)); } catch (e) {} };
        this._annCb = push; setTimeout(push, 0);
        return () => { this._annCb = null; };
      },
      async addAnnouncement({ text, urgent, speak, sender }) {
        await tick();
        if (current.role !== "master") throw new Error("الأوامر الإدارية من الماستر بس");
        const id = "a_" + Date.now().toString(36) + randomCode().slice(0, 4);
        D().announcements[id] = { id, text, urgent: !!urgent, speak: !!speak, sender: sender || "", createdBy: current.uid, createdByName: current.name, ts: Date.now(), acks: {} };
        save(); if (this._annCb) this._annCb();
      },
      async deleteAnnouncement(id) { await tick(); delete D().announcements[id]; save(); if (this._annCb) this._annCb(); },
      async ackAnnouncement(id) {
        const a = D().announcements[id]; if (!a) return;
        a.acks = a.acks || {}; a.acks[current.uid] = { uid: current.uid, name: current.name, username: current.username, ts: Date.now() }; save();
      },
      async listAcks(id) { await tick(); const a = D().announcements[id]; return a ? vals(a.acks).sort((x, y) => x.ts - y.ts) : []; },

      /* ---- نسخة احتياطية ومسح المشروع ---- */
      async exportAll() {
        await tick();
        const P = D();
        return { workers: vals(P.workers), sessions: vals(P.sessions), attendance: vals(P.attendance),
          users: projUsers().map((u) => { const c = Object.assign({}, u); delete c.password; return c; }),
          announcements: vals(P.announcements).map((a) => Object.assign({}, a, { acks: vals(a.acks) })) };
      },
      async wipeAll({ accounts } = {}) {
        await tick();
        if (!current.owner) throw new Error("مسح البيانات لمدير السيفتي بس");
        data.p[current.projectId] = { workers: {}, faces: {}, sessions: {}, attendance: {}, announcements: {} };
        if (accounts) Object.keys(data.users).forEach((k) => { const u = data.users[k]; if (u.projectId === current.projectId && !u.isOwner && u.username !== MASTER_USERNAME) delete data.users[k]; });
        save(); if (this._annCb) this._annCb();
      }
    };
  }

  /* =========================================================
   *  FIREBASE STORE
   * ========================================================= */
  function FirebaseStore(cfg) {
    const app = firebase.initializeApp(cfg);
    const auth = app.auth();
    const db = app.firestore();
    try { db.enablePersistence({ synchronizeTabs: true }).catch(() => {}); } catch (e) {}
    const FV = firebase.firestore.FieldValue;
    let current = null, project = null, profile = null;
    const listeners = [];
    const emit = () => listeners.forEach((cb) => cb(current));
    const docs = (snap) => snap.docs.map((d) => Object.assign({ id: d.id }, d.data()));
    /** a collection inside the current project */
    const P = (name) => {
      if (!current || !current.projectId) throw new Error("مفيش مشروع مختار");
      return db.collection("projects").doc(current.projectId).collection(name);
    };

    /* ---- offline helpers ---- */
    let synced = false, syncRunning = null;
    const syncListeners = [];
    let syncState = { online: navigator.onLine, pending: 0, syncing: false, synced: false, lastSync: 0 };
    const setSync = (patch) => { syncState = Object.assign({}, syncState, patch); syncListeners.forEach((cb) => { try { cb(syncState); } catch (e) {} }); };
    window.addEventListener("online", () => setSync({ online: true }));
    window.addEventListener("offline", () => setSync({ online: false }));
    const syncCutoff = () => todayStr(new Date(Date.now() - 29 * 864e5));
    // read from the copy on the phone once it is in sync (or when offline); otherwise ask Firebase
    const useCache = () => synced || !navigator.onLine;
    async function rd(q, preferServer) {
      if (!navigator.onLine) return q.get({ source: "cache" });
      if (synced && !preferServer) return q.get({ source: "cache" });
      try { return await q.get(); } catch (e) { return q.get({ source: "cache" }); }
    }
    // writes land on the phone immediately; Firebase gets them now or when the internet is back.
    // Wait a little for the server answer (to show real errors), then stop waiting.
    function commit(p) {
      setSync({ pending: syncState.pending + 1 });
      const done = p.then((r) => { setSync({ pending: Math.max(0, syncState.pending - 1) }); return r; },
        (e) => { setSync({ pending: Math.max(0, syncState.pending - 1) }); throw e; });
      done.catch((e) => console.warn("write failed", e));
      return Promise.race([done, new Promise((res) => setTimeout(res, navigator.onLine ? 4000 : 0))]);
    }

    function authError(e) {
      const c = (e && e.code) || "";
      if (c.includes("invalid-credential") || c.includes("wrong-password") || c.includes("user-not-found") || c.includes("invalid-login"))
        return new Error("اسم المستخدم أو الباسورد غلط");
      if (c.includes("too-many-requests")) return new Error("محاولات كتير، استنى شوية وجرب تاني");
      if (c.includes("network")) return new Error("مفيش إنترنت");
      if (c.includes("invalid-email")) return new Error("اسم المستخدم فيه حروف غلط، استخدم حروف إنجليزي وأرقام بس");
      if (c.includes("email-already-in-use")) return new Error("اسم المستخدم ده موجود قبل كده");
      if (c.includes("weak-password")) return new Error("الباسورد لازم يكون 6 حروف أو أرقام على الأقل");
      if (c.includes("permission-denied")) return new Error("مالكش صلاحية تعمل كده");
      return e;
    }
    const secondary = () => firebase.apps.find((a) => a.name === "secondary") || firebase.initializeApp(cfg, "secondary");
    /** new login account in a side app so the current user stays signed in; reuses a fresh email if the old one is taken */
    async function newAuthAccount(username, password, sec) {
      sec = sec || secondary();
      let email = usernameToEmail(username), cred;
      try { cred = await sec.auth().createUserWithEmailAndPassword(email, password); }
      catch (e) {
        const err = authError(e);
        if (!/موجود قبل كده/.test(err.message)) throw err;
        email = username + "." + Date.now().toString(36) + "@" + EMAIL_DOMAIN;
        try { cred = await sec.auth().createUserWithEmailAndPassword(email, password); } catch (e2) { throw authError(e2); }
      }
      return { uid: cred.user.uid, email };
    }
    async function loadProject(pid) {
      if (!pid) return null;
      const s = await db.collection("projects").doc(pid).get();
      return s.exists ? Object.assign({ id: s.id }, s.data()) : null;
    }
    let selfUnsub = null, authNotice = "";
    const GOOGLE_UNKNOWN = "حساب جوجل ده مش متسجل في التطبيق لسه. دوس «مش عندك حساب؟ اطلب حساب جديد» تحت وسجّل بنفس الجيميل.";
    let onUser = async () => {}, googleCheck = false;
    const googleProvider = () => { const p = new firebase.auth.GoogleAuthProvider(); p.setCustomParameters({ prompt: "select_account" }); return p; };
    function googleError(e) {
      const c = (e && e.code) || "";
      if (c.includes("popup-closed") || c.includes("cancelled-popup")) return new Error("اتلغى الدخول بجوجل");
      if (c.includes("popup-blocked")) return new Error("المتصفح منع نافذة جوجل، دوس تاني");
      if (c.includes("credential-already-in-use") || c.includes("account-exists")) return new Error("حساب جوجل ده مربوط بحساب تاني في التطبيق");
      if (c.includes("provider-already-linked")) return new Error("حسابك مربوط بجوجل قبل كده ✓");
      if (c.includes("operation-not-allowed")) return new Error("الدخول بجوجل لسه مش متفعّل في Firebase (صاحب التطبيق يفعّله)");
      if (c.includes("unauthorized-domain")) return new Error("لازم صاحب التطبيق يضيف ahmedamgod.github.io في Firebase ← Authorized domains");
      if (c.includes("operation-not-supported") || c.includes("web-storage")) return new Error("الدخول بجوجل مش شغال هنا، افتح التطبيق من Chrome");
      return authError(e);
    }
    function stopSelf() { if (selfUnsub) { try { selfUnsub(); } catch (e) {} } selfUnsub = null; }
    /** watch my own account: approval opens the app live; being stopped signs out */
    function watchSelf(uid) {
      stopSelf();
      selfUnsub = db.collection("users").doc(uid).onSnapshot(async (snap) => {
        if (!snap.exists || !current || current.uid !== uid) return;
        const u = snap.data();
        if (current.pending && u.active) {
          await setCurrentFrom(uid, u);
          current.justApproved = true;
          emit();
        } else if (!current.superAdmin && !u.active && !(u.status === "pending")) {
          authNotice = inactiveMsg(u);
          await auth.signOut();
        } else if (!current.pending && u.active && (levelOf(u) !== current.level || capsOf(u).join() !== current.caps.join())) {
          const pid = current.projectId;
          await setCurrentFrom(uid, u);
          if (pid && !current.superAdmin) current.projectId = pid;
          current.accessChanged = true;
          emit();
        }
      }, () => {});
    }
    async function setCurrentFrom(uid, u) {
      profile = u;
      synced = false;
      let pid = u.projectId || null;
      if (u.username === MASTER_USERNAME && saGet()) pid = saGet();
      current = makeCurrent(uid, u, pid);
      project = null;
      if (pid) {
        try { project = await loadProject(pid); } catch (e) { project = null; }
        if (!project && pid !== u.projectId && u.projectId) { saSet(""); current.projectId = u.projectId; project = await loadProject(u.projectId).catch(() => null); }
      }
    }

    return {
      mode: "firebase",
      async init() {
        auth.onAuthStateChanged((fu) => { if (googleCheck && fu) return; onUser(fu); });   // googleLogin decides first
        onUser = async (fu) => {
          if (!fu) { current = null; project = null; emit(); return; }
          try {
            const ref = db.collection("users").doc(fu.uid);
            let snap = await ref.get();
            const username = (fu.email || "").split("@")[0];
            if (!snap.exists && username === MASTER_USERNAME && fu.email === usernameToEmail(MASTER_USERNAME)) {
              await ref.set({ username, name: "مدير النظام", role: "master", active: true, ts: Date.now() });
              snap = await ref.get();
            }
            const d = snap.exists ? snap.data() : null;
            if (d && !d.active && d.status === "pending" && username !== MASTER_USERNAME) {
              profile = d; project = null;
              current = makeCurrent(fu.uid, d, null);
              watchSelf(fu.uid);
              emit(); return;
            }
            if (!d || !d.active) { authNotice = inactiveMsg(d); await auth.signOut(); current = null; project = null; emit(); return; }
            await setCurrentFrom(fu.uid, d);
            if (!current.superAdmin && (!project || project.status !== "active")) {
              authNotice = project && project.status === "pending" ? "المشروع لسه مستني موافقة صاحب التطبيق" : "المشروع ده متوقف، كلم الأدمن";
              await auth.signOut(); current = null; project = null;
            } else watchSelf(fu.uid);
          } catch (e) { console.error(e); current = null; project = null; }
          emit();
        };
      },
      onAuth(cb) { listeners.push(cb); },
      currentUser() { return current; },
      currentProject() { return project; },
      /** a message to show on the sign-in screen after being signed out (stopped, rejected…) */
      takeNotice() { const m = authNotice; authNotice = ""; return m; },
      async login(username, password, code) {
        const u = cleanUsername(username);
        let target = null;
        // the account already knows its project; a code is only used by the app owner to jump into a project
        if (code && u === MASTER_USERNAME) target = await this.lookupCode(code).catch(() => null);
        let email = usernameToEmail(u);
        try { const m = await db.collection("logins").doc(u).get(); if (m.exists && m.data().email) email = m.data().email; } catch (e) {}
        if (u === MASTER_USERNAME && target) saSet(target.pid);   // the app owner goes straight into that project
        let cred;
        try { cred = await auth.signInWithEmailAndPassword(email, password); } catch (e) { throw authError(e); }
        const prof = await db.collection("users").doc(cred.user.uid).get().catch(() => null);
        const pd = prof && prof.exists ? prof.data() : null;
        if (u !== MASTER_USERNAME && pd && !pd.active && pd.status === "pending") return;   // waiting screen
        if (u !== MASTER_USERNAME && (!pd || !pd.active)) { authNotice = inactiveMsg(pd); await auth.signOut(); throw new Error(inactiveMsg(pd)); }

        if (u !== MASTER_USERNAME && pd.projectId) {
          const p = await loadProject(pd.projectId).catch(() => null);
          if (!p) { await auth.signOut(); throw new Error("المشروع بتاع الحساب ده مش موجود، كلم الأدمن"); }
          if (p.status !== "active") { await auth.signOut(); throw new Error(p.status === "pending" ? "المشروع لسه مستني موافقة صاحب التطبيق" : "المشروع ده متوقف"); }
        } else if (u !== MASTER_USERNAME && !pd.projectId) {
          await auth.signOut(); throw new Error("التطبيق بيتحدّث دلوقتي، جرّب تدخل بعد شوية");
        }
      },
      async logout() { stopSelf(); await auth.signOut(); },
      /** sign in with a Google account that was linked to an app account before */
      async googleLogin(idToken) {
        googleCheck = true;
        let cred;
        try {
          cred = idToken ? await auth.signInWithCredential(firebase.auth.GoogleAuthProvider.credential(idToken))
            : await auth.signInWithPopup(googleProvider());
        } catch (e) { googleCheck = false; throw googleError(e); }
        const fu = cred.user;
        const has = await db.collection("users").doc(fu.uid).get().then((d) => d.exists).catch(() => false);
        if (!has) {
          // a Google account that isn't tied to any app account: don't leave an empty login behind
          try { if (cred.additionalUserInfo && cred.additionalUserInfo.isNewUser) await fu.delete(); else await auth.signOut(); } catch (e) { await auth.signOut().catch(() => {}); }
          googleCheck = false;
          authNotice = GOOGLE_UNKNOWN;
          throw new Error(GOOGLE_UNKNOWN);
        }
        googleCheck = false;
        await onUser(fu);
      },
      /** sign-up with Google, step 1: sign in with the Google account and keep it while the form is filled */
      async googleSignupStart(idToken) {
        googleCheck = true;
        let cred;
        try { cred = await auth.signInWithCredential(firebase.auth.GoogleAuthProvider.credential(idToken)); }
        catch (e) { googleCheck = false; throw googleError(e); }
        const fu = cred.user;
        const has = await db.collection("users").doc(fu.uid).get().then((d) => d.exists).catch(() => false);
        if (has) { googleCheck = false; await onUser(fu); return { existing: true }; }
        return { existing: false, email: fu.email || "", name: fu.displayName || "", isNew: !!(cred.additionalUserInfo && cred.additionalUserInfo.isNewUser) };
      },
      async googleSignupCancel() {
        const fu = auth.currentUser;
        try { if (fu) { const has = await db.collection("users").doc(fu.uid).get().then((d) => d.exists).catch(() => true); if (!has) await fu.delete(); else await auth.signOut(); } } catch (e) { await auth.signOut().catch(() => {}); }
        googleCheck = false;
      },
      /** sign-up with Google, step 2: write the request for the signed-in Google account (no password) */
      async registerGoogle({ username, password, name, jobTitle, company, phone, code, newProjectName }) {
        const fu = auth.currentUser;
        if (!fu) throw new Error("ادخل بجوجل الأول");
        username = cleanUsername(username); checkUsername(username);
        if (String(password).length < 6) throw new Error("الباسورد لازم يكون 6 حروف أو أرقام على الأقل");
        if ((await db.collection("logins").doc(username).get()).exists) throw new Error("اسم المستخدم ده موجود قبل كده، اختار غيره");
        let joinPid = null, joinName = "";
        if (!newProjectName) {
          const p = await this.lookupCode(code);
          if (!p) throw new Error("اختار مشروعك من القايمة");
          joinPid = p.pid; joinName = p.name || "";
        }
        // the same account also gets a username + password (fake email), for when Google isn't at hand
        const fake = usernameToEmail(username);
        if (!(fu.providerData || []).some((p) => p.providerId === "password")) {
          try { await fu.linkWithCredential(firebase.auth.EmailAuthProvider.credential(fake, password)); }
          catch (e) { const c = String(e && e.code || ""); if (c.includes("already-in-use")) throw new Error("اسم المستخدم ده موجود قبل كده، اختار غيره"); throw authError(e); }
        }
        try {
          let projectId = joinPid, extra = { role: "officer" };
          if (newProjectName) {
            const ref = db.collection("projects").doc();
            const pcode = randomCode(6);
            await ref.set({ id: ref.id, name: newProjectName, code: pcode, status: "pending", notifyTopic: randomTopic(), createdBy: fu.uid, ts: Date.now() });
            await db.collection("codes").doc(pcode).set({ pid: ref.id, name: newProjectName, createdBy: fu.uid, active: false });
            projectId = ref.id; extra = { role: "master", isOwner: true };
          }
          await db.collection("users").doc(fu.uid).set(Object.assign({ username, name, jobTitle, position: jobTitle, company, phone, google: fu.email || "", projectId, projectName: newProjectName || joinName, active: false, status: "pending", ts: Date.now() }, extra));
          await db.collection("logins").doc(username).set({ email: fake, uid: fu.uid, google: true });
        } catch (e) { throw authError(e); }
        googleCheck = false;
        await onUser(fu);
        return username;
      },
      hasGoogle() { const u = auth.currentUser; return !!u && u.providerData.some((p) => p.providerId === "google.com"); },
      async linkGoogle(idToken) {
        if (!auth.currentUser) throw new Error("ادخل الأول");
        let r;
        try {
          r = idToken ? await auth.currentUser.linkWithCredential(firebase.auth.GoogleAuthProvider.credential(idToken))
            : await auth.currentUser.linkWithPopup(googleProvider());
        } catch (e) { throw googleError(e); }
        const g = r.user.providerData.find((p) => p.providerId === "google.com");
        return g ? g.email : "";
      },

      /* ---- المشاريع ---- */
      /** names of active projects for the sign-up list (no project data) */
      async listPublicProjects() {
        const s = await db.collection("codes").get();
        const seen = new Set();
        return s.docs.map((d) => Object.assign({ code: d.id }, d.data()))
          .filter((c) => c.active !== false && c.name && c.pid && !seen.has(c.pid) && seen.add(c.pid))
          .map((c) => ({ code: c.code, pid: c.pid, name: c.name }))
          .sort((a, b) => a.name.localeCompare(b.name, "ar"));
      },
      async lookupCode(code) {
        code = cleanCode(code);
        if (code.length < 4) return null;
        const c = await db.collection("codes").doc(code).get();
        return c.exists && c.data().active !== false ? { pid: c.data().pid, name: c.data().name || "" } : null;
      },
      async listProjects() {
        if (!current.superAdmin) throw new Error("ده لصاحب التطبيق بس");
        const [ps, us] = await Promise.all([db.collection("projects").get(), db.collection("users").get()]);
        const users = us.docs.map((d) => Object.assign({ uid: d.id }, d.data())).filter((u) => !u.replacedBy);
        return docs(ps).map((p) => Object.assign(p, {
          owner: users.find((u) => u.projectId === p.id && u.isOwner) || null,
          users: users.filter((u) => u.projectId === p.id).length
        })).sort(byTsDesc);
      },
      async createProject(name) {
        if (!current.superAdmin) throw new Error("ده لصاحب التطبيق بس");
        const ref = db.collection("projects").doc();
        const code = randomCode(6);
        const p = { id: ref.id, name, code, status: "active", notifyTopic: randomTopic(), createdBy: current.uid, ts: Date.now() };
        const batch = db.batch();
        batch.set(ref, p);
        batch.set(db.collection("codes").doc(code), { pid: ref.id, name, createdBy: current.uid });
        await batch.commit();
        return p;
      },
      /** requesterRole: "owner" (مدير السيفتي) | "master" | "officer" — the app owner decides */
      async decideProject(pid, approve, requesterRole = "owner") {
        if (!current.superAdmin) throw new Error("ده لصاحب التطبيق بس");
        const p = await loadProject(pid);
        const reqs = await db.collection("users").where("projectId", "==", pid).where("isOwner", "==", true).get();
        const batch = db.batch();
        batch.update(db.collection("projects").doc(pid), { status: approve ? "active" : "rejected", decidedAt: Date.now() });
        reqs.docs.filter((d) => !p || d.id === p.createdBy || d.data().status === "pending").forEach((d) =>
          batch.update(d.ref, approve ? Object.assign({ active: true, status: "approved" }, rolePatch(requesterRole)) : { active: false, status: "rejected" }));
        if (p && p.code) batch.set(db.collection("codes").doc(p.code), { pid, name: p.name, createdBy: p.createdBy || current.uid, active: !!approve });
        await batch.commit();
      },
      /** app owner: move an account to another project (approved there with the chosen role) */
      async moveUser(uid, pid, role = "officer") {
        if (!current.superAdmin) throw new Error("ده لصاحب التطبيق بس");
        const ref = db.collection("users").doc(uid);
        const [snap, np] = await Promise.all([ref.get(), loadProject(pid)]);
        if (!snap.exists || !np || np.status !== "active") throw new Error("المشروع ده مش موجود");
        const u = snap.data();
        const batch = db.batch();
        batch.update(ref, Object.assign({ projectId: pid, projectName: np.name, active: true, status: "approved", movedBy: current.name, movedAt: Date.now() }, rolePatch(role)));
        const old = u.projectId && u.projectId !== pid ? await loadProject(u.projectId).catch(() => null) : null;
        if (old && old.status === "pending" && old.createdBy === uid) {
          batch.update(db.collection("projects").doc(old.id), { status: "rejected", decidedAt: Date.now() });
          if (old.code) batch.set(db.collection("codes").doc(old.code), { active: false }, { merge: true });
        }
        await batch.commit();
        if (role === "owner") await this.setProjectManager(uid);
      },
      /** a waiting account picked the wrong project: switch its request to another project */
      async requestMove(pid) {
        if (!current || !current.pending) throw new Error("مينفعش تغيّر المشروع دلوقتي");
        const ref = db.collection("users").doc(current.uid);
        const u = (await ref.get()).data() || {};
        const c = (await this.listPublicProjects()).find((p) => p.pid === pid);
        if (!c) throw new Error("المشروع ده مش موجود");
        if (u.projectId && u.projectId !== pid && u.isOwner) {
          const old = await loadProject(u.projectId).catch(() => null);
          if (old && old.status === "pending" && old.createdBy === current.uid)
            await db.collection("projects").doc(old.id).update({ status: "rejected", decidedAt: Date.now() }).catch(() => {});
        }
        try { await ref.update({ projectId: pid, projectName: c.name, role: "officer", isOwner: false, movedAt: Date.now() }); } catch (e) { throw authError(e); }
        Object.assign(u, { projectId: pid, projectName: c.name, role: "officer", isOwner: false });
        profile = u; current = makeCurrent(current.uid, u, null); emit();
      },
      /** the app owner picks who manages a project; the previous manager stays a master */
      async setProjectManager(uid) {
        if (!current.superAdmin) throw new Error("اختيار مدير السيفتي لصاحب التطبيق بس");
        const t = await db.collection("users").doc(uid).get(); if (!t.exists) return;
        const pid = t.data().projectId;
        const olds = await db.collection("users").where("projectId", "==", pid).where("isOwner", "==", true).get();
        const batch = db.batch();
        olds.docs.forEach((d) => { if (d.id !== uid && d.data().username !== MASTER_USERNAME) batch.update(d.ref, rolePatch("master")); });
        batch.update(t.ref, rolePatch("owner"));
        await batch.commit();
      },
      async renameProject(name) {
        if (!current.owner) throw new Error("ده لمدير السيفتي بس");
        await db.collection("projects").doc(current.projectId).update({ name });
        if (project.code) await db.collection("codes").doc(project.code).set({ pid: project.id, name, createdBy: project.createdBy || current.uid }, { merge: true }).catch(() => {});
        project.name = name; return project;
      },
      async switchProject(pid) {
        if (!current.superAdmin) return;
        saSet(pid);
        await setCurrentFrom(current.uid, profile);
        emit();
      },
      async setProjectCode(pid, code) {
        if (!current.superAdmin) throw new Error("ده لصاحب التطبيق بس");
        code = cleanCode(code);
        if (code.length < 4 || code.length > 12) throw new Error("الكود من 4 لـ 12 حرف أو رقم");
        const exists = await db.collection("codes").doc(code).get();
        if (exists.exists) throw new Error("الكود ده مستخدم في مشروع تاني");
        const p = await loadProject(pid); if (!p) throw new Error("المشروع مش موجود");
        const batch = db.batch();
        batch.set(db.collection("codes").doc(code), { pid, name: p.name, createdBy: p.createdBy || current.uid, active: p.status === "active" });
        if (p.code) batch.delete(db.collection("codes").doc(p.code));
        batch.update(db.collection("projects").doc(pid), { code });
        await batch.commit();
        if (project && project.id === pid) project.code = code;
      },
      /** old single-project data lives at the top level: it has to move into a project once */
      async needsMigration() {
        if (!current || !current.superAdmin || profile.projectId) return false;
        return true;
      },
      async migrateLegacy({ name, notifyTopic, code: wanted } = {}, onProgress) {
        if (!current.superAdmin) throw new Error("ده لصاحب التطبيق بس");
        const pid = LEGACY_PROJECT_ID;
        let p = await loadProject(pid);
        if (!p) {
          let code = cleanCode(wanted) || randomCode(6);
          if ((await db.collection("codes").doc(code).get()).exists) code = randomCode(6);
          p = { id: pid, name: name || LEGACY_PROJECT_NAME, code, status: "active", notifyTopic: notifyTopic || randomTopic(), createdBy: current.uid, ts: Date.now() };
          await db.collection("projects").doc(pid).set(p);
          await db.collection("codes").doc(code).set({ pid, name: p.name, createdBy: current.uid });
        }
        const dst = (c) => db.collection("projects").doc(pid).collection(c);
        let batch = db.batch(), ops = 0, done = 0;
        const flush = async () => { if (ops) { await batch.commit(); batch = db.batch(); ops = 0; if (onProgress) onProgress(done); } };
        const put = async (ref, d) => { batch.set(ref, d); ops++; done++; if (ops >= 400) await flush(); };
        const del = async (ref) => { batch.delete(ref); ops++; if (ops >= 400) await flush(); };
        // copy
        for (const c of ["workers", "faces", "sessions", "attendance"]) {
          const snap = await db.collection(c).get();
          for (const d of snap.docs) await put(dst(c).doc(d.id), d.data());
        }
        const anns = await db.collection("announcements").get();
        for (const a of anns.docs) {
          await put(dst("announcements").doc(a.id), a.data());
          const acks = await a.ref.collection("acks").get();
          for (const k of acks.docs) await put(dst("announcements").doc(a.id).collection("acks").doc(k.id), k.data());
        }
        const us = await db.collection("users").get();
        for (const d of us.docs) {
          const u = d.data();
          if (u.projectId) continue;
          batch.update(d.ref, Object.assign({ projectId: pid }, u.username === MASTER_USERNAME ? { isOwner: true } : {})); ops++;
          if (ops >= 400) await flush();
        }
        await flush();
        // remove the old top-level copies only after everything was copied
        for (const a of anns.docs) {
          const acks = await a.ref.collection("acks").get();
          for (const k of acks.docs) await del(k.ref);
          await del(a.ref);
        }
        for (const c of ["attendance", "sessions", "faces", "workers"]) {
          const snap = await db.collection(c).get();
          for (const d of snap.docs) await del(d.ref);
        }
        await flush();
        saSet("");
        const fresh = await db.collection("users").doc(current.uid).get();
        await setCurrentFrom(current.uid, fresh.data());
        emit();
        return done;
      },

      /* ---- الحسابات ---- */
      async register({ username, password, name, jobTitle, company, phone, code, newProjectName }) {
        username = cleanUsername(username); checkUsername(username);
        if (String(password).length < 6) throw new Error("الباسورد لازم يكون 6 حروف أو أرقام على الأقل");
        const m = await db.collection("logins").doc(username).get();
        if (m.exists) throw new Error("اسم المستخدم ده موجود قبل كده، اختار غيره");
        let joinPid = null, joinName = "";
        if (!newProjectName) {
          const p = await this.lookupCode(code);
          if (!p) throw new Error("كود المشروع غلط، اتأكد منه من الأدمن بتاعك");
          joinPid = p.pid; joinName = p.name || "";
        }
        const sec = secondary();
        const acc = await newAuthAccount(username, password, sec);
        const sdb = sec.firestore();
        try {
          let projectId = joinPid, extra = { role: "officer" };
          if (newProjectName) {
            const ref = sdb.collection("projects").doc();
            const pcode = randomCode(6);
            await ref.set({ id: ref.id, name: newProjectName, code: pcode, status: "pending", notifyTopic: randomTopic(), createdBy: acc.uid, ts: Date.now() });
            await sdb.collection("codes").doc(pcode).set({ pid: ref.id, name: newProjectName, createdBy: acc.uid, active: false });
            projectId = ref.id; extra = { role: "master", isOwner: true };
          }
          await sdb.collection("users").doc(acc.uid).set(Object.assign({ username, name, jobTitle, position: jobTitle, company, phone, projectId, projectName: newProjectName || joinName, active: false, status: "pending", ts: Date.now() }, extra));
          await sdb.collection("logins").doc(username).set({ email: acc.email, uid: acc.uid });
        } catch (e) { throw authError(e); }
        finally { await sec.auth().signOut(); }
      },
      /** live list of pending account requests in this project (and new project requests for the app owner) */
      watchRequests(cb) {
        const state = { users: [], projects: [], staff: [] };
        const push = () => cb({ users: state.users.slice(), projects: state.projects.slice(), staff: state.staff.slice() });
        const unsubs = [];
        if (current && current.caps.includes("approve") && current.projectId) {
          unsubs.push(db.collection("users").where("projectId", "==", current.projectId).where("status", "==", "pending")
            .onSnapshot((s) => { state.users = s.docs.map((d) => Object.assign({ uid: d.id }, d.data())).filter((u) => !u.replacedBy); push(); }, (e) => console.warn("requests", e)));
        }
        if (current && current.superAdmin) {
          unsubs.push(db.collection("projects").where("status", "==", "pending")
            .onSnapshot((s) => { state.projects = docs(s); push(); }, (e) => console.warn("project requests", e)));
          unsubs.push(db.collection("staffRequests").where("status", "==", "pending")
            .onSnapshot((s) => { state.staff = docs(s); push(); }, (e) => console.warn("staff requests", e)));
        }
        return () => unsubs.forEach((u) => u());
      },
      /** access = { position, extra } */
      async decideRequest(uid, approve, access) {
        let patch = { active: false, status: "rejected", rejectedBy: current.name };
        if (approve) { const a = accessPatch(access.position, access.caps); checkGrant(current, a); patch = Object.assign(a, { active: true, status: "approved", approvedBy: current.name }); }
        try { await db.collection("users").doc(uid).update(patch); } catch (e) { throw authError(e); }
      },
      async setUserAccess(uid, access) {
        const ref = db.collection("users").doc(uid);
        const snap = await ref.get(); if (!snap.exists) return;
        const u = snap.data();
        if (lockedFor(current, u) || (!current.superAdmin && !current.caps.includes("manage"))) throw new Error("تعديل مزايا الحساب ده لصاحب التطبيق بس");
        const a = accessPatch(access.position, access.caps); checkGrant(current, a);
        try { await ref.update(a); } catch (e) { throw authError(e); }
      },
      async listUsers() {
        const s = await db.collection("users").where("projectId", "==", current.projectId).get();
        return s.docs.map((d) => Object.assign({ uid: d.id }, d.data())).filter((u) => !u.replacedBy)
          .sort((a, b) => (a.name || "").localeCompare(b.name || ""));
      },
      async createUser({ username, password, name, position, caps }) {
        username = cleanUsername(username); checkUsername(username);
        const a = accessPatch(position, caps); checkGrant(current, a);
        const m = await db.collection("logins").doc(username).get();
        if (m.exists) throw new Error("اسم المستخدم ده موجود قبل كده");
        const acc = await newAuthAccount(username, password);
        await secondary().auth().signOut();
        try {
          await db.collection("users").doc(acc.uid).set(Object.assign({ username, name, projectId: current.projectId, active: true, ts: Date.now() }, a));
          await db.collection("logins").doc(username).set({ email: acc.email, uid: acc.uid });
        } catch (e) { throw authError(e); }
      },
      /* Firebase مبيسمحش للأدمن يغيّر باسورد حد تاني من المتصفح، فبنعمل للأوفيسر
         حساب دخول جديد بنفس اسم المستخدم والصلاحيات، والقديم بيتقفل. */
      async resetPassword(uid, password) {
        if (String(password).length < 6) throw new Error("الباسورد لازم يكون 6 حروف أو أرقام على الأقل");
        const ref = db.collection("users").doc(uid);
        const snap = await ref.get();
        if (!snap.exists) throw new Error("مش موجود");
        const u = snap.data();
        if (u.username === MASTER_USERNAME) throw new Error("باسورد صاحب التطبيق بيتغير من Firebase");
        if (lockedFor(current, u)) throw new Error("باسورد الماستر بيغيّره صاحب التطبيق بس");
        const email = u.username + "." + Date.now().toString(36) + "@" + EMAIL_DOMAIN;
        const sec = secondary();
        let newUid;
        try { newUid = (await sec.auth().createUserWithEmailAndPassword(email, password)).user.uid; } catch (e) { throw authError(e); }
        await sec.auth().signOut();
        const keep = {}; ["username", "name", "role", "isOwner", "projectId", "jobTitle", "position", "level", "caps", "extraCaps", "company", "phone", "status"].forEach((k) => { if (u[k] !== undefined) keep[k] = u[k]; });
        try {
          await db.collection("users").doc(newUid).set(Object.assign(keep, { active: u.active !== false, ts: u.ts || Date.now(), previousUid: uid }));
          await db.collection("logins").doc(u.username).set({ email, uid: newUid });
          await ref.update({ active: false, replacedBy: newUid });
        } catch (e) { throw authError(e); }
      },
      async setUserActive(uid, active) {
        const snap = await db.collection("users").doc(uid).get();
        const u = snap.exists ? snap.data() : {};
        if (lockedFor(current, u)) throw new Error(LOCKED_MSG);
        try { await db.collection("users").doc(uid).update({ active }); } catch (e) { throw authError(e); }
      },
      /** ask the app owner to stop/delete a master */
      async requestStaffChange(uid, action) {
        const snap = await db.collection("users").doc(uid).get(); if (!snap.exists) return;
        const u = snap.data();
        try {
          await db.collection("staffRequests").add({ pid: current.projectId, projectName: project ? project.name : "", uid, name: u.name || "", username: u.username || "", action, by: current.uid, byName: current.name || "", status: "pending", ts: Date.now() });
        } catch (e) { throw authError(e); }
      },
      async decideStaff(id, approve) {
        if (!current.superAdmin) throw new Error("ده لصاحب التطبيق بس");
        const ref = db.collection("staffRequests").doc(id);
        const r = (await ref.get()).data(); if (!r) return;
        if (approve) { if (r.action === "delete") await this.deleteUser(r.uid); else await db.collection("users").doc(r.uid).update({ active: false }); }
        await ref.update({ status: approve ? "approved" : "rejected", decidedAt: Date.now() });
      },
      /* بيمسح الحساب من التطبيق: صاحبه مش هيقدر يدخل تاني، وسجل المحاضرات اللي عملها بيفضل زي ما هو */
      async deleteUser(uid) {
        if (!current.owner) throw new Error("حذف الحسابات لمدير السيفتي بس");
        const snap = await db.collection("users").doc(uid).get();
        if (!snap.exists) return;
        const u = snap.data();
        if (u.username === MASTER_USERNAME || lockedFor(current, u)) throw new Error(LOCKED_MSG);
        const all = await db.collection("users").where("projectId", "==", u.projectId).where("username", "==", u.username).get();
        const batch = db.batch();
        all.docs.forEach((d) => batch.delete(d.ref));
        batch.delete(db.collection("logins").doc(u.username));
        try { await batch.commit(); } catch (e) { throw authError(e); }
      },

      /* ---- المزامنة والشغل أوفلاين ----
         كل موبايل بيحتفظ بنسخة من بيانات مشروعه (Firestore persistence).
         أول مرة بيجيب كل حاجة، وبعد كده بيسأل بس عن اللي اتغير (updatedAt) عشان يوفّر القراءات.
         المسح بيبقى "علامة مسح" (deleted: true) عشان الموبايلات التانية تعرف بيه. */
      onSyncState(cb) { syncListeners.push(cb); cb(syncState); },
      syncInfo() { return Object.assign({}, syncState); },
      async sync(force) {
        if (!current || !current.projectId) return;
        if (syncRunning) return syncRunning;
        if (!navigator.onLine) { setSync({ online: false }); return; }
        syncRunning = (async () => {
          const pid = current.projectId, key = "hse_sync:" + pid;
          let st = {}; try { st = JSON.parse(localStorage.getItem(key) || "{}"); } catch (e) {}
          setSync({ syncing: true, online: true });
          try {
            const p = await loadProject(pid).catch(() => null);
            const resetAt = p && p.resetAt && p.resetAt.toMillis ? p.resetAt.toMillis() : 0;
            if (st.full && resetAt > st.full) {
              // مدير السيفتي مسح البيانات: نمسح النسخة اللي على الموبايل ونبدأ من جديد
              try { localStorage.removeItem(key); } catch (e) {}
              await db.terminate(); await db.clearPersistence().catch(() => {});
              location.reload(); return;
            }
            const now = Date.now(), cutoff = todayStr(new Date(now - 30 * 864e5));
            if (!st.full || force === "full") {
              await Promise.all([
                P("workers").get({ source: "server" }), P("faces").get({ source: "server" }),
                P("sessions").where("date", ">=", cutoff).get({ source: "server" }),
                P("attendance").where("date", ">=", cutoff).get({ source: "server" })
              ]);
              st = { full: now - 120e3, last: now - 120e3 };
            } else {
              const since = firebase.firestore.Timestamp.fromMillis(st.last - 120e3);   // 2 min overlap for clock drift
              await Promise.all(["workers", "faces", "sessions", "attendance"].map((c) => P(c).where("updatedAt", ">", since).get({ source: "server" })));
              st.last = now;
            }
            try { localStorage.setItem(key, JSON.stringify(st)); } catch (e) {}
            synced = true;
            setSync({ syncing: false, lastSync: now, synced: true });
          } catch (e) {
            console.warn("sync", e);
            setSync({ syncing: false });
          }
        })().finally(() => { syncRunning = null; });
        return syncRunning;
      },
      projectSize() {
        // from the copy on this phone: no Firebase reads
        return Promise.all([P("workers").get({ source: "cache" }), P("attendance").get({ source: "cache" })])
          .then(([w, a]) => ({ workers: w.docs.filter((d) => !d.data().deleted).length, attendance30: a.docs.filter((d) => !d.data().deleted).length }))
          .catch(() => ({ workers: 0, attendance30: 0 }));
      },

      /* ---- العمال ---- */
      async getWorker(nid) {
        const ref = P("workers").doc(nid);
        let s;
        if (useCache()) { try { s = await ref.get({ source: "cache" }); } catch (e) { if (synced || !navigator.onLine) return null; } }
        if (!s) s = await ref.get();
        return s.exists && !s.data().deleted ? s.data() : null;
      },
      async getWorkerByCode(code) {
        const s = await rd(P("workers").where("code", "==", code).limit(3));
        const d = s.docs.map((x) => x.data()).find((w) => !w.deleted);
        return d || null;
      },
      async createWorker(w) {
        if (current.role !== "master") throw new Error("تسجيل العمال الجداد من الأدمن بس");
        if (!navigator.onLine) throw new Error("تسجيل عامل جديد محتاج نت");
        const ref = P("workers").doc(w.nid);
        const out = prepareWorker(Object.assign({}, w, { ts: Date.now(), createdBy: current.uid, createdByName: current.name }));
        try {
          await db.runTransaction(async (tx) => {
            const s = await tx.get(ref);
            if (s.exists && !s.data().deleted) throw new Error("العامل ده متسجل قبل كده");
            tx.set(ref, Object.assign({}, out, { updatedAt: FV.serverTimestamp() }));
          });
        } catch (e) { throw authError(e); }
        return out;
      },
      async updateWorker(nid, patch) {
        const ref = P("workers").doc(nid);
        const s = await (useCache() ? ref.get({ source: "cache" }).catch(() => ref.get()) : ref.get());
        if (!s.exists) throw new Error("مش موجود");
        const out = prepareWorker(Object.assign({}, s.data(), patch));
        await commit(ref.set(Object.assign({}, out, { updatedAt: FV.serverTimestamp() })));
        return out;
      },
      async deleteWorkers(nids) {
        for (let i = 0; i < nids.length; i += 200) {
          const batch = db.batch();
          nids.slice(i, i + 200).forEach((n) => {
            batch.set(P("workers").doc(n), { nid: n, deleted: true, updatedAt: FV.serverTimestamp() });
            batch.set(P("faces").doc(n), { nid: n, deleted: true, updatedAt: FV.serverTimestamp() });
          });
          await commit(batch.commit());
        }
      },
      async deleteWorker(nid) { return this.deleteWorkers([nid]); },
      async searchWorkers(q) {
        const norm = normalizeArabic(q);
        if (!norm) return [];
        const first = norm.split(" ")[0];
        const [a, b] = await Promise.all([
          rd(P("workers").where("nameNorm", ">=", norm).where("nameNorm", "<=", norm + "").limit(30)),
          rd(P("workers").where("tokens", "array-contains", first).limit(60))
        ]);
        const map = new Map();
        [...a.docs, ...b.docs].forEach((d) => map.set(d.id, d.data()));
        return Array.from(map.values()).filter((w) => !w.deleted && matchesName(w, q)).slice(0, 30);
      },
      async existingIds(ids) {
        const found = new Set();
        const FP = firebase.firestore.FieldPath.documentId();
        for (let i = 0; i < ids.length; i += 30) {
          const snap = await P("workers").where(FP, "in", ids.slice(i, i + 30)).get();
          snap.docs.forEach((d) => { if (!d.data().deleted) found.add(d.id); });
        }
        return found;
      },
      async importWorkers(items, onProgress) {
        if (current.role !== "master") throw new Error("الاستيراد من الأدمن بس");
        if (!navigator.onLine) throw new Error("الاستيراد محتاج نت");
        const existing = await this.existingIds(items.map((it) => it.worker.nid));
        const todo = items.filter((it) => !existing.has(it.worker.nid));
        const sessions = {}, counts = {};
        const up = { updatedAt: FV.serverTimestamp() };
        let batch = db.batch(), ops = 0, done = 0;
        const flush = async () => { if (ops) { await batch.commit(); batch = db.batch(); ops = 0; } };
        for (const it of todo) {
          let s = sessions[it.date];
          if (!s) {
            const ref = P("sessions").doc();
            s = sessions[it.date] = { id: ref.id, type: "induction", topic: ATT_TOPIC_IMPORT, location: "", date: it.date, officerUid: current.uid, officerUsername: current.username, officerName: current.name, ts: Date.now(), count: 0, imported: true };
            batch.set(ref, Object.assign({}, s, up)); ops++;
          }
          const w = prepareWorker(Object.assign({}, it.worker, { inductionDate: it.date, inductionBy: current.name, ts: Date.now(), createdBy: current.uid, createdByName: current.name, imported: true }));
          batch.set(P("workers").doc(w.nid), Object.assign({}, w, up)); ops++;
          const aid = s.id + "_" + w.nid;
          batch.set(P("attendance").doc(aid), Object.assign({ id: aid, sessionId: s.id, nid: w.nid, workerName: w.name, company: w.company || "", type: "induction", topic: s.topic, date: s.date, officerUid: current.uid, officerUsername: current.username, officerName: current.name, ts: Date.now(), imported: true }, up)); ops++;
          counts[s.id] = (counts[s.id] || 0) + 1;
          done++;
          if (ops >= 400) { await flush(); if (onProgress) onProgress(done); }
        }
        for (const id in counts) { batch.update(P("sessions").doc(id), Object.assign({ count: counts[id] }, up)); ops++; if (ops >= 400) await flush(); }
        await flush();
        return done;
      },
      async listAllWorkers() { const s = await rd(P("workers")); return s.docs.map((d) => d.data()).filter((w) => !w.deleted).sort(byTsDesc); },
      async listFaces() { const s = await rd(P("faces")); return s.docs.map((d) => d.data()).filter((f) => !f.deleted); },
      async saveFace(nid, name, descriptor) { await commit(P("faces").doc(nid).set({ nid, name, d: descriptor, updatedAt: FV.serverTimestamp() })); },

      /* ---- المحاضرات والحضور ---- */
      async createSession(s) {
        const ref = P("sessions").doc();
        if (s.type !== "daily" && current.role !== "master") throw new Error("الاندكشن بيتسجل من الأدمن بس");
        const out = Object.assign({ id: ref.id, date: todayStr(), officerUid: current.uid, officerUsername: current.username, officerName: current.name, ts: Date.now(), count: 0 }, s);
        await commit(ref.set(Object.assign({}, out, { updatedAt: FV.serverTimestamp() })));
        return out;
      },
      async getSession(id) {
        const ref = P("sessions").doc(id);
        let s;
        if (useCache()) { try { s = await ref.get({ source: "cache" }); } catch (e) {} }
        if (!s || !s.exists) s = await ref.get();
        return s.exists && !s.data().deleted ? s.data() : null;
      },
      async setSessionCount(id, n) { await commit(P("sessions").doc(id).update({ count: n, updatedAt: FV.serverTimestamp() })); },
      async listSessionsByDate(date) { const s = await rd(P("sessions").where("date", "==", date)); return docs(s).filter((x) => !x.deleted).sort(byTsDesc); },
      async listSessionsRange(from, to) { const s = await rd(P("sessions").where("date", ">=", from).where("date", "<=", to), from < syncCutoff()); return docs(s).filter((x) => !x.deleted).sort(byTsDesc); },
      /* بيمسح المحاضرات ومعاها تسجيلات الحضور بتاعتها */
      async deleteSessions(ids) {
        if (current.role !== "master") throw new Error("مسح المحاضرات من الأدمن بس");
        const del = { deleted: true, updatedAt: FV.serverTimestamp() };
        let batch = db.batch(), ops = 0;
        const flush = async () => { if (ops) { await commit(batch.commit()); batch = db.batch(); ops = 0; } };
        for (const id of ids) {
          const att = await rd(P("attendance").where("sessionId", "==", id));
          for (const d of att.docs) { batch.set(d.ref, del, { merge: true }); if (++ops >= 400) await flush(); }
          batch.set(P("sessions").doc(id), del, { merge: true }); if (++ops >= 400) await flush();
        }
        await flush();
      },
      async addAttendance(session, worker) {
        const id = session.id + "_" + worker.nid;
        const ref = P("attendance").doc(id);
        const rec = { id, sessionId: session.id, nid: worker.nid, workerName: worker.name, company: worker.company || "", type: session.type, topic: session.topic, date: session.date,
          officerUid: current.uid, officerUsername: current.username, officerName: current.name, ts: Date.now() };
        let existing = null;
        if (useCache()) { try { existing = await ref.get({ source: "cache" }); } catch (e) {} }
        if (!existing && navigator.onLine) existing = await ref.get().catch(() => null);
        if (existing && existing.exists && !existing.data().deleted) return { duplicate: true, rec: existing.data() };
        await commit(ref.set(Object.assign({}, rec, { updatedAt: FV.serverTimestamp() })));
        commit(P("sessions").doc(session.id).update({ count: FV.increment(1), updatedAt: FV.serverTimestamp() })).catch(() => {});
        return { duplicate: false, rec };
      },
      async removeAttendance(id) {
        const ref = P("attendance").doc(id);
        let s = null;
        try { s = await ref.get(useCache() ? { source: "cache" } : undefined); } catch (e) { s = await ref.get().catch(() => null); }
        if (!s || !s.exists || s.data().deleted) return;
        await commit(ref.set({ deleted: true, updatedAt: FV.serverTimestamp() }, { merge: true }));
        commit(P("sessions").doc(s.data().sessionId).update({ count: FV.increment(-1), updatedAt: FV.serverTimestamp() })).catch(() => {});
      },
      async listAttendanceBySession(sid) { const s = await rd(P("attendance").where("sessionId", "==", sid)); return docs(s).filter((x) => !x.deleted).sort(byTsDesc); },
      // full history: from Firebase when online (older than the 30 days kept on the phone)
      async listAttendanceByWorker(nid) { const s = await rd(P("attendance").where("nid", "==", nid), true); return docs(s).filter((x) => !x.deleted).sort(byTsDesc); },
      async listAttendanceRange(from, to) { const s = await rd(P("attendance").where("date", ">=", from).where("date", "<=", to), from < syncCutoff()); return docs(s).filter((x) => !x.deleted).sort(byTsDesc); },

      /* ---- الأوامر الإدارية ---- */
      async fetchAnnouncements() { const snap = await P("announcements").orderBy("ts", "desc").limit(30).get({ source: "server" }); return docs(snap); },
      watchAnnouncements(cb) {
        return P("announcements").orderBy("ts", "desc").limit(30).onSnapshot((snap) => cb(docs(snap)), (e) => console.warn("announcements", e));
      },
      async addAnnouncement({ text, urgent, speak, sender }) {
        if (current.role !== "master") throw new Error("الأوامر الإدارية من الماستر بس");
        const ref = P("announcements").doc();
        try { await commit(ref.set({ id: ref.id, text, urgent: !!urgent, speak: !!speak, sender: sender || "", createdBy: current.uid, createdByName: current.name, ts: Date.now() })); }
        catch (e) { throw authError(e); }
      },
      async deleteAnnouncement(id) {
        const acks = await P("announcements").doc(id).collection("acks").get();
        const batch = db.batch();
        acks.docs.forEach((d) => batch.delete(d.ref));
        batch.delete(P("announcements").doc(id));
        try { await commit(batch.commit()); } catch (e) { throw authError(e); }
      },
      async ackAnnouncement(id) {
        await commit(P("announcements").doc(id).collection("acks").doc(current.uid).set({ uid: current.uid, name: current.name, username: current.username, ts: Date.now() }));
      },
      async listAcks(id) { const s = await P("announcements").doc(id).collection("acks").get(); return s.docs.map((d) => d.data()).sort((a, b) => a.ts - b.ts); },

      /* ---- نسخة احتياطية ومسح المشروع ---- */
      async exportAll() {
        if (!navigator.onLine) throw new Error("تحميل كل البيانات محتاج نت");
        const all = async (c) => (await P(c).get()).docs.map((d) => Object.assign({ _id: d.id }, d.data())).filter((x) => !x.deleted);
        const [workers, sessions, attendance, announcements] = await Promise.all(["workers", "sessions", "attendance", "announcements"].map(all));
        for (const a of announcements) a.acks = (await P("announcements").doc(a._id).collection("acks").get()).docs.map((d) => d.data());
        const users = await this.listUsers();
        return { workers, sessions, attendance, users, announcements };
      },
      async wipeAll({ accounts } = {}, onProgress) {
        if (!current.owner) throw new Error("مسح البيانات لمدير السيفتي بس");
        if (!navigator.onLine) throw new Error("المسح محتاج نت");
        let batch = db.batch(), ops = 0, done = 0;
        const flush = async () => { if (ops) { await batch.commit(); batch = db.batch(); ops = 0; if (onProgress) onProgress(done); } };
        const del = async (ref) => { batch.delete(ref); ops++; done++; if (ops >= 400) await flush(); };
        try {
          const anns = await P("announcements").get();
          for (const a of anns.docs) {
            const acks = await a.ref.collection("acks").get();
            for (const k of acks.docs) await del(k.ref);
            await del(a.ref);
          }
          for (const c of ["attendance", "sessions", "faces", "workers"]) {
            const snap = await P(c).get({ source: "server" });
            for (const d of snap.docs) await del(d.ref);
          }
          if (accounts) {
            const us = await db.collection("users").where("projectId", "==", current.projectId).get();
            const names = new Set();
            for (const d of us.docs) { const u = d.data(); if (u.username !== MASTER_USERNAME && !u.isOwner) { names.add(u.username); await del(d.ref); } }
            for (const un of names) if (un) await del(db.collection("logins").doc(un));
          }
          batch.update(db.collection("projects").doc(current.projectId), { resetAt: FV.serverTimestamp() }); ops++;
          await flush();
        } catch (e) { throw authError(e); }
        return done;
      }
    };
  }

  /* ---------- وضع الضيف: نسخة تجريبية ببيانات وهمية على الجهاز بس ---------- */
  function guestSeed() {
    const now = Date.now(), t = todayStr();
    const day = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return todayStr(d); };
    const ppl = [
      ["29001012400017", "محمد أحمد علي", "فني لحام", "مقاول الحفر"], ["28805152400138", "محمود سيد حسن", "سواق ونش", "شركة النيل"],
      ["29512032400259", "أحمد عبد الرحمن", "كهربائي", "شركة النور"], ["30002142400376", "يوسف خالد محمود", "عامل سقالات", "مقاول الحفر"],
      ["29107222400491", "إبراهيم مصطفى", "فني تركيبات", "شركة النور"], ["29309302400514", "عمر حسين", "مشرف موقع", "شركة النيل"]
    ];
    const workers = {}, sessions = {}, attendance = {};
    const ind = { id: "s_ind", type: "induction", topic: "Induction – المحاضرة التعريفية", location: "", date: day(5), officerUid: "u_guest", officerUsername: "guest", officerName: "مسؤول السلامة", ts: now - 5 * 864e5, count: 0 };
    const tb = { id: "s_tb", type: "daily", topic: "العمل على ارتفاعات", location: "Block A", date: t, officerUid: "u_guest", officerUsername: "guest", officerName: "مسؤول السلامة", ts: now - 3600e3, count: 0 };
    sessions[ind.id] = ind; sessions[tb.id] = tb;
    ppl.forEach(([nid, name, job, company], i) => {
      workers[nid] = prepareWorker({ nid, name, job, company, phone: "", inductionDate: ind.date, ts: now - i * 1000, createdBy: "u_guest", createdByName: "مسؤول السلامة" });
      const add = (s) => { const id = s.id + "_" + nid; attendance[id] = { id, sessionId: s.id, nid, workerName: name, company, type: s.type, topic: s.topic, date: s.date, officerUid: "u_guest", officerUsername: "guest", officerName: "مسؤول السلامة", ts: s.ts + i * 60e3 }; s.count++; };
      add(ind); if (i < 4) add(tb);
    });
    return {
      users: { u_guest: { uid: "u_guest", username: "guest", password: "", name: "ضيف", role: "master", isOwner: true, projectId: "guest", active: true, ts: now } },
      projects: { guest: { id: "guest", name: "مشروع تجريبي (وضع الضيف)", code: "GUEST", status: "active", notifyTopic: "", createdBy: "u_guest", ts: now } },
      codes: {},
      p: { guest: { workers, faces: {}, sessions, attendance, announcements: {
        a1: { id: "a1", text: "النهارده عايزين نشد حيلنا شوية:\n1) تفتيش السقالات قبل الساعة 9\n2) مراجعة تصاريح العمل\n3) Toolbox Talk عن الإجهاد الحراري", urgent: false, speak: true, sender: "", createdBy: "u_other", createdByName: "مدير السيفتي", ts: now - 7200e3, acks: {} } } } }
    };
  }
  let isGuest = false;
  try { isGuest = sessionStorage.getItem("hse_guest") === "1"; } catch (e) {}

  const cfg = (window.HSE_CONFIG || {}).firebase;
  window.HSE = {
    store: isGuest ? DemoStore({ key: "hse_guest_v1", storage: sessionStorage, seed: guestSeed, autoUser: "u_guest", mode: "guest" })
      : cfg && window.firebase ? FirebaseStore(cfg) : DemoStore(),
    util: { todayStr, normalizeArabic, randomCode, cleanCode }
  };
})();
