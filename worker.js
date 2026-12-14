const encoder = new TextEncoder();
let schemaReady = false;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_TRIES = 15;
const loginAttempts = new Map();

const norm = value => String(value || "").trim().toLowerCase();
const cleanUser = ({ hash, salt, ...user }) => user;
const isManagement = user => user && (user.role === "Management" || user.role === "Admin");
const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
});

function hex(bytes) {
  return Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
}
function base64url(bytes) {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
function fromBase64url(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized + "=".repeat((4 - normalized.length % 4) % 4));
  return Uint8Array.from(binary, c => c.charCodeAt(0));
}
function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
function randomHex(size = 16) {
  return hex(crypto.getRandomValues(new Uint8Array(size)));
}
async function hashPassword(password, salt) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({
    name: "PBKDF2",
    salt: encoder.encode(salt),
    iterations: 160000,
    hash: "SHA-256"
  }, key, 256);
  return hex(new Uint8Array(bits));
}
async function signToken(user, env) {
  if (!env.JWT_SECRET || String(env.JWT_SECRET).length < 32) {
    throw new Error("Set a JWT_SECRET of at least 32 characters in Worker secrets.");
  }
  const payload = base64url(encoder.encode(JSON.stringify({
    n: user.name,
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000
  })));
  const key = await crypto.subtle.importKey("raw", encoder.encode(env.JWT_SECRET), {
    name: "HMAC", hash: "SHA-256"
  }, false, ["sign"]);
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(payload)));
  return payload + "." + base64url(signature);
}
async function verifyToken(token, env) {
  try {
    if (!env.JWT_SECRET) return null;
    const parts = String(token || "").split(".");
    if (parts.length !== 2) return null;
    const key = await crypto.subtle.importKey("raw", encoder.encode(env.JWT_SECRET), {
      name: "HMAC", hash: "SHA-256"
    }, false, ["verify"]);
    const valid = await crypto.subtle.verify("HMAC", key, fromBase64url(parts[1]), encoder.encode(parts[0]));
    if (!valid) return null;
    const payload = JSON.parse(new TextDecoder().decode(fromBase64url(parts[0])));
    return payload.exp > Date.now() ? payload.n : null;
  } catch {
    return null;
  }
}

async function ensureSchema(env) {
  if (!env.DB) throw new Error("Missing D1 binding. Add a D1 binding named DB.");
  if (schemaReady) return;
  await env.DB.prepare(
    "CREATE TABLE IF NOT EXISTS tms_workspace (workspace_id TEXT PRIMARY KEY, revision INTEGER NOT NULL, data TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)"
  ).run();
  schemaReady = true;
}

async function buildSeedState(env) {
  const definitions = [
    { username: "management", name: "Management Demo", role: "Management", team: "Management", manager: "", email: "management.demo@example.test", mobile: "9000000004", password: "Management@1234", shiftStart: "09:00", shiftEnd: "18:00", lunch: "13:00" },
    { username: "manager", name: "Manager Demo", role: "Manager", team: "Operations", manager: "Management Demo", email: "manager.demo@example.test", mobile: "9000000002", password: "Manager@1234", shiftStart: "09:00", shiftEnd: "18:00", lunch: "13:00" },
    { username: "mdo", name: "MDO Demo", role: "MDO", team: "MDO", manager: "Management Demo", email: "mdo.demo@example.test", mobile: "9000000003", password: "Mdo@1234", shiftStart: "09:00", shiftEnd: "18:00", lunch: "13:00" },
    { username: "user", name: "User Demo", role: "User", team: "Operations", manager: "Manager Demo", email: "user.demo@example.test", mobile: "9000000001", password: "User@1234", shiftStart: "09:00", shiftEnd: "18:00", lunch: "13:00" }
  ];
  const employees = [];
  for (const item of definitions) {
    const salt = randomHex();
    employees.push({ ...item, salt, hash: await hashPassword(item.password, salt) });
    delete employees[employees.length - 1].password;
  }

  const now = Date.now();
  const hour = 60 * 60 * 1000;
  const tasks = [
    { id: 1, mid: 0, title: "Update daily operations report", desc: "Complete the daily operations update and attach supporting details.", type: "One-Time", team: "Operations", doer: "User Demo", validator: "Manager Demo", lead: 120, start: now - hour, end: now + 5 * hour, status: "Pending", creator: "Manager Demo", comments: [] },
    { id: 2, mid: 0, title: "Reconcile MDO master-data exceptions", desc: "Review the pending MDO exceptions and record the resolution.", type: "One-Time", team: "MDO", doer: "MDO Demo", validator: "Management Demo", lead: 180, start: now - 2 * hour, end: now + 4 * hour, status: "To Be Validated", creator: "Management Demo", comments: [{ by: "MDO Demo", t: now - hour, x: "Reconciliation is ready for validation." }] },
    { id: 3, mid: 0, title: "Review team task allocation", desc: "Check workload distribution and confirm priorities for the team.", type: "One-Time", team: "Operations", doer: "Manager Demo", validator: "Management Demo", lead: 90, start: now + hour, end: now + 8 * hour, status: "Scope of Work", creator: "Management Demo", comments: [] },
    { id: 4, mid: 0, title: "Verify material master request", desc: "Check the request details and update the MDO work queue.", type: "One-Time", team: "MDO", doer: "MDO Demo", validator: "Manager Demo", lead: 60, start: now - 24 * hour, end: now - 18 * hour, status: "Pending", creator: "Manager Demo", comments: [] }
  ];
  const masters = [
    { id: 1, title: "Daily MDO exception review", type: "Recurring", freq: "Daily", doer: "MDO Demo", validator: "Management Demo", team: "MDO", lead: 45, active: true }
  ];
  return {
    setup: { done: true, size: "1-10", backend: "d1", at: now },
    managerAccess: true,
    holidays: [],
    nextId: 5,
    nextM: 2,
    rev: 1,
    employees,
    masters,
    tasks,
    archive: []
  };
}

async function loadState(env) {
  await ensureSchema(env);
  let row = await env.DB.prepare(
    "SELECT revision, data FROM tms_workspace WHERE workspace_id = ?"
  ).bind("demo").first();
  if (!row) {
    const initial = await buildSeedState(env);
    const data = { ...initial };
    delete data.rev;
    await env.DB.prepare(
      "INSERT OR IGNORE INTO tms_workspace (workspace_id, revision, data) VALUES (?, ?, ?)"
    ).bind("demo", 1, JSON.stringify(data)).run();
    row = await env.DB.prepare(
      "SELECT revision, data FROM tms_workspace WHERE workspace_id = ?"
    ).bind("demo").first();
  }
  const state = JSON.parse(row.data);
  state.rev = Number(row.revision);
  return state;
}

function directReports(state, user) {
  const name = norm(user.name);
  return new Set(state.employees.filter(e => norm(e.manager) === name).map(e => norm(e.name)));
}
function canViewTask(state, user, task) {
  if (isManagement(user)) return true;
  const me = norm(user.name);
  const doer = norm(task.doer), validator = norm(task.validator), creator = norm(task.creator);
  const related = doer === me || validator === me || creator === me;
  if (user.role === "Manager") {
    const reports = directReports(state, user);
    return related || norm(task.team) === norm(user.team) || reports.has(doer) || reports.has(validator);
  }
  if (user.role === "MDO") {
    return related || norm(task.team) === "mdo";
  }
  return doer === me || validator === me || creator === me;
}
function canCreateTask(state, user, task) {
  const doer = norm(task.doer);
  if (isManagement(user)) return true;
  if (user.role !== "Manager" || !state.managerAccess) return false;
  // Ver34 locks the Manager's validator to the Manager who delegates the task.
  if (norm(task.validator) !== norm(user.name)) return false;
  const reports = directReports(state, user);
  return doer === norm(user.name) || reports.has(doer) ||
    state.employees.some(e => norm(e.name) === doer && norm(e.team) === norm(user.team));
}
function canEditTask(state, user, task) {
  // Viewers may post an appended comment; mayUpdateTask restricts all other edits.
  return isManagement(user) || canViewTask(state, user, task);
}
function visibleEmployees(state, user) {
  if (isManagement(user)) return state.employees;
  const validatorRoles = e => ["Manager", "MDO", "Management", "Admin"].includes(e.role);
  let visible;
  if (user.role === "Manager") {
    const reports = directReports(state, user);
    visible = state.employees.filter(e => norm(e.name) === norm(user.name) ||
      reports.has(norm(e.name)) || norm(e.team) === norm(user.team) || validatorRoles(e));
  } else if (user.role === "MDO") {
    visible = state.employees.filter(e => norm(e.team) === "mdo" ||
      norm(e.name) === norm(user.name) || validatorRoles(e));
  } else {
    // Users only see themselves plus the limited validator directory.
    visible = state.employees.filter(e => norm(e.name) === norm(user.name) || validatorRoles(e));
  }
  return visible;
}
function publicEmployee(viewer, employee) {
  const result = cleanUser(employee);
  if (!isManagement(viewer)) {
    result.email = "";
    result.mobile = "";
  }
  return result;
}
function changedKeys(before, after) {
  const keys = new Set([...Object.keys(before || {}), ...Object.keys(after || {})]);
  return [...keys].filter(key => JSON.stringify(before?.[key]) !== JSON.stringify(after?.[key]));
}
function validCommentAppend(before = [], after = [], user) {
  if (!Array.isArray(before) || !Array.isArray(after) || after.length < before.length) return false;
  for (let i = 0; i < before.length; i++) {
    if (JSON.stringify(before[i]) !== JSON.stringify(after[i])) return false;
  }
  return after.slice(before.length).every(comment => comment && comment.by === user.name &&
    typeof comment.x === "string" && comment.x.trim().length > 0);
}
function mayUpdateTask(state, user, before, after) {
  if (isManagement(user)) return true;
  const changed = changedKeys(before, after);
  const commentChanged = changed.includes("comments");
  if (commentChanged && !validCommentAppend(before.comments || [], after.comments || [], user)) return false;
  const otherChanges = changed.filter(key => key !== "comments");
  if (!otherChanges.length) return !changed.length || commentChanged;

  const doer = norm(before.doer) === norm(user.name);
  const validator = norm(before.validator) === norm(user.name);
  if (doer) {
    if (otherChanges.some(key => !["status", "done", "doerRemarks", "doerAttachments"].includes(key))) return false;
    if (otherChanges.includes("status")) {
      const transitions = {
        "Scope of Work": "Planned",
        "Planned": "Pending",
        "Pending": "To Be Validated"
      };
      if (transitions[before.status] !== after.status) return false;
    }
    return true;
  }
  if (validator) {
    if (otherChanges.some(key => !["status", "lead", "end", "validationStatus", "validatorRemarks"].includes(key))) return false;
    if (otherChanges.includes("status") &&
      !(before.status === "To Be Validated" && ["Completed", "Invalid", "Pending"].includes(after.status))) return false;
    if (otherChanges.includes("lead") && Number(after.lead) < Number(before.lead)) return false;
    return true;
  }
  return otherChanges.length === 0;
}
function findUser(state, id) {
  const value = norm(id);
  return state.employees.find(e =>
    norm(e.username) === value || norm(e.email) === value ||
    norm(e.mobile) === value || norm(e.name) === value
  );
}
async function authenticatedUser(request, env, state) {
  const header = request.headers.get("authorization") || "";
  const tokenName = await verifyToken(header.startsWith("Bearer ") ? header.slice(7) : "", env);
  return tokenName ? state.employees.find(e => norm(e.name) === norm(tokenName)) || null : null;
}
async function readBody(request) {
  const raw = await request.text();
  if (raw.length > 2 * 1024 * 1024) throw new Error("Request body is too large.");
  return raw ? JSON.parse(raw) : {};
}
function rateLimited(request) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const now = Date.now();
  const bucket = (loginAttempts.get(ip) || []).filter(ts => now - ts < LOGIN_WINDOW_MS);
  if (bucket.length >= LOGIN_MAX_TRIES) {
    loginAttempts.set(ip, bucket);
    return true;
  }
  bucket.push(now);
  loginAttempts.set(ip, bucket);
  return false;
}
async function saveState(env, current, next) {
  const nextRevision = current.rev + 1;
  const data = { ...next };
  delete data.rev;
  const result = await env.DB.prepare(
    "UPDATE tms_workspace SET revision = ?, data = ?, updated_at = CURRENT_TIMESTAMP WHERE workspace_id = ? AND revision = ?"
  ).bind(nextRevision, JSON.stringify(data), "demo", current.rev).run();
  if (!result.success || !result.meta || result.meta.changes !== 1) {
    return null;
  }
  return nextRevision;
}

async function handleApi(request, env) {
  const url = new URL(request.url);
  if (request.method === "GET" && url.pathname === "/api/status") {
    const state = await loadState(env);
    return json({ setup: !!(state.setup && state.setup.done), storage: "d1", demo: true });
  }
  if (url.pathname.startsWith("/api/setup/") || url.pathname === "/api/setup") {
    return json({ error: "Workspace setup is locked in this isolated demo." }, 403);
  }
  if (request.method === "POST" && url.pathname === "/api/login") {
    if (rateLimited(request)) return json({ error: "Too many login attempts. Try again in 15 minutes." }, 429);
    const state = await loadState(env);
    const body = await readBody(request);
    const user = findUser(state, body.id);
    if (!user) return json({ error: "Login not found. Use one of the demo accounts shown below." }, 401);
    const candidate = await hashPassword(String(body.password || ""), user.salt || "");
    if (!safeEqual(candidate, user.hash || "")) return json({ error: "Incorrect username or password." }, 401);
    return json({ token: await signToken(user, env) });
  }
  if (request.method === "POST" && url.pathname === "/api/activate") {
    if (rateLimited(request)) return json({ error: "Too many activation attempts. Try again later." }, 429);
    const state = await loadState(env);
    const body = await readBody(request);
    const user = findUser(state, body.id);
    const password = String(body.password || "");
    if (!user) return json({ error: "Not registered. Ask Management to add your account." }, 401);
    if (user.hash) return json({ error: "This account is already active. Sign in instead." }, 400);
    if (password.length < 8) return json({ error: "Use a password of at least 8 characters." }, 400);
    user.salt = randomHex();
    user.hash = await hashPassword(password, user.salt);
    const revision = await saveState(env, state, state);
    if (!revision) return json({ error: "The workspace changed. Please try again." }, 409);
    return json({ token: await signToken(user, env) });
  }

  if (request.method === "GET" && url.pathname === "/api/state") {
    const state = await loadState(env);
    const user = await authenticatedUser(request, env, state);
    if (!user) return json({ error: "Please sign in again." }, 401);
    const employees = visibleEmployees(state, user).map(employee => publicEmployee(user, employee));
    const tasks = state.tasks.filter(task => canViewTask(state, user, task));
    const masters = state.masters.filter(master => canViewTask(state, user, {
      ...master, creator: master.doer
    }));
    const response = { ...state, employees, tasks, masters, me: user.name };
    delete response.archive;
    delete response.rev;
    response.rev = state.rev;
    return json(response);
  }

  if (request.method === "PUT" && url.pathname === "/api/state") {
    const state = await loadState(env);
    const user = await authenticatedUser(request, env, state);
    if (!user) return json({ error: "Please sign in again." }, 401);
    const body = await readBody(request);
    if (Number(body.rev) !== state.rev) return json({ error: "The data changed elsewhere. Reloading." }, 409);

    const management = isManagement(user);
    const manager = user.role === "Manager";
    const visible = state.tasks.filter(task => canViewTask(state, user, task));
    const visibleIds = new Set(visible.map(task => String(task.id)));
    const hidden = state.tasks.filter(task => !visibleIds.has(String(task.id)));
    const incoming = Array.isArray(body.tasks) ? body.tasks : [];
    const incomingIds = new Set(incoming.map(task => String(task.id)));

    for (const task of incoming) {
      const old = state.tasks.find(item => String(item.id) === String(task.id));
      if (!old) {
        if (!canCreateTask(state, user, task)) {
          return json({ error: "This role can only assign tasks within its permitted scope." }, 403);
        }
        if (!task.creator) task.creator = user.name;
      } else if (!canEditTask(state, user, old) || !mayUpdateTask(state, user, old, task)) {
        return json({ error: "You cannot change these task fields or this workflow status." }, 403);
      }
    }
    const removed = visible.filter(task => !incomingIds.has(String(task.id)));
    if (removed.length && !management && !manager) {
      return json({ error: "You cannot delete tasks." }, 403);
    }
    if (!management && manager) {
      const outOfScopeDelete = removed.some(task => !canViewTask(state, user, task));
      if (outOfScopeDelete) return json({ error: "You cannot delete tasks outside your team." }, 403);
    }

    let tasks = [...hidden, ...incoming];
    let masters = state.masters;
    if (Array.isArray(body.masters)) {
      if (management) masters = body.masters;
      else if (manager) {
        const editableMasterIds = new Set(state.masters.filter(m => canViewTask(state, user, { ...m, creator: m.doer })).map(m => String(m.id)));
        const submitted = body.masters.filter(m => editableMasterIds.has(String(m.id)) || m.doer === user.name);
        masters = [...state.masters.filter(m => !editableMasterIds.has(String(m.id))), ...submitted];
      } else {
        const own = body.masters.filter(m => m.doer === user.name &&
          !state.masters.some(existing => String(existing.id) === String(m.id)));
        masters = [...state.masters, ...own];
      }
    }

    let employees = state.employees;
    if (management && Array.isArray(body.employees)) {
      employees = body.employees.filter(e => e && e.name).map(e => {
        const old = state.employees.find(existing => norm(existing.name) === norm(e.name)) || {};
        const role = ["User", "Manager", "MDO", "Management", "Admin"].includes(e.role) ? e.role : "User";
        return { ...e, role, hash: old.hash, salt: old.salt };
      });
      if (!employees.some(e => isManagement(e))) {
        return json({ error: "Keep at least one Management account." }, 400);
      }
    }

    const next = { ...state, employees, masters, tasks };
    if (management && typeof body.managerAccess === "boolean") next.managerAccess = body.managerAccess;
    if (management && Array.isArray(body.holidays)) next.holidays = body.holidays;

    const cutoff = Date.now() - 90 * 24 * 60 * 60 * 1000;
    const oldDone = tasks.filter(task => task.done && Number(task.done) < cutoff);
    if (oldDone.length) {
      next.archive = [...(state.archive || []), ...oldDone];
      next.tasks = tasks.filter(task => !oldDone.includes(task));
    }
    const maxId = Math.max(0, ...next.tasks.map(task => Number(task.id) || 0), ...oldDone.map(task => Number(task.id) || 0));
    next.nextId = Math.max(Number(state.nextId) || 1, Number(body.nextId) || 0, maxId + 1);
    next.nextM = Math.max(Number(state.nextM) || 1, Number(body.nextM) || 0);

    const revision = await saveState(env, state, next);
    if (!revision) return json({ error: "Another user saved changes first. Reload and try again." }, 409);
    return json({ rev: revision });
  }

  return json({ error: "API route not found." }, 404);
}

export default {
  async fetch(request, env) {
    try {
      if (new URL(request.url).pathname.startsWith("/api/")) {
        return await handleApi(request, env);
      }
      return env.ASSETS.fetch(request);
    } catch (error) {
      console.error("Worker request failed:", error);
      return json({ error: "Server error. Check Worker logs and bindings." }, 500);
    }
  }
};
