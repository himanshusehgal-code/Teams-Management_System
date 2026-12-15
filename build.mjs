import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SRC = path.join(ROOT, 'src/ver34');
const OUT = path.join(ROOT, 'public');
fs.rmSync(OUT, {recursive:true, force:true});
fs.mkdirSync(OUT, {recursive:true});

const modules = {
  'css/base.css': 'styles/base.css',
  'css/mobile.css': 'styles/mobile.css',
  'js/api.js': 'scripts/api.js',
  'js/state.js': 'scripts/state.js',
  'js/app.js': 'scripts/app.js',
  'js/auth.js': 'scripts/auth.js',
  'utils/dom.js': 'scripts/dom.js',
  'constants/config.js': 'scripts/config.js',
  'TaskDelegationForm': 'templates/task-delegation.html',
  'UserAccess': 'templates/user-access.html',
  'MyTask': 'templates/my-task.html',
  'MyTaskjs': 'scripts/my-task.js',
  'Masterindex': 'templates/master-index.html'
};
const read = rel => fs.readFileSync(path.join(SRC, rel), 'utf8');
function divRange(html, start) {
  const open = /<div\b[^>]*>/ig;
  open.lastIndex = start;
  const first = open.exec(html);
  if (!first || first.index !== start) throw new Error(`Could not find opening div at ${start}`);
  let depth = 1;
  const token = /<\/?div\b[^>]*>/ig;
  token.lastIndex = first.index + first[0].length;
  let m;
  while ((m = token.exec(html))) {
    if (/^<div\b/i.test(m[0])) depth++;
    else depth--;
    if (depth === 0) return [start, token.lastIndex];
  }
  throw new Error('Unclosed div while compiling Ver34 template');
}
function removeDivById(html, id) {
  const marker = new RegExp(`<div\\b(?=[^>]*\\bid=["']${id}["'])[^>]*>`,'i');
  const m = marker.exec(html);
  if (!m) return html;
  const [a,b] = divRange(html,m.index);
  return html.slice(0,a)+html.slice(b);
}
function replaceDivByClass(html, className, replacement) {
  const marker = new RegExp(`<div\\b(?=[^>]*\\bclass=["'][^"']*\\b${className}\\b[^"']*["'])[^>]*>`,'i');
  const m = marker.exec(html);
  if (!m) throw new Error(`Missing .${className} element in Ver34 template`);
  const [a,b] = divRange(html,m.index);
  return html.slice(0,a)+replacement+html.slice(b);
}
function replaceIncludes(html) {
  return html.replace(/<\?!=\s*include\(['"]([^'"]+)['"]\);?\s*\?>/g, (_all,name) => {
    const rel = modules[name];
    if (!rel) throw new Error(`Unmapped Ver34 include: ${name}`);
    return read(rel);
  });
}
const demoFormDesktop = `
<div id="demo-login-form" class="demo-login-form">
  <label for="demo-role">Demo role</label>
  <select id="demo-role" class="clean-input" onchange="Auth.selectDemoAccount()">
    <option>User</option><option>Manager</option><option>MDO</option><option>Management</option>
  </select>
  <label for="demo-username">Username</label><input id="demo-username" class="clean-input" autocomplete="username" value="user">
  <label for="demo-password">Password</label><input id="demo-password" class="clean-input" type="password" autocomplete="current-password" value="User@1234">
  <button id="demo-login-button" class="btn-primary" onclick="Auth.loginDemo()">Sign in to Ver34</button>
  <div id="demo-login-status" class="status-msg" aria-live="polite"></div>
  <details class="demo-credentials"><summary>Demo login accounts</summary><p>User: user / User@1234</p><p>Manager: manager / Manager@1234</p><p>MDO: mdo / Mdo@1234</p><p>Management: management / Management@1234</p></details>
  <p class="demo-only-note">Isolated demo workspace. Do not use these credentials for production.</p>
</div>`;
const demoFormMobile = `
<div class="auth-form demo-login-form" id="demo-login-form">
  <label for="demo-role">Demo role</label><select id="demo-role" class="app-input" onchange="Auth.selectDemoAccount()"><option>User</option><option>Manager</option><option>MDO</option><option>Management</option></select>
  <label for="demo-username">Username</label><input id="demo-username" class="app-input" autocomplete="username" value="user">
  <label for="demo-password">Password</label><input id="demo-password" class="app-input" type="password" autocomplete="current-password" value="User@1234">
  <button id="demo-login-button" class="btn-app btn-primary" onclick="Auth.loginDemo()">Sign in to Ver34</button>
  <div id="demo-login-status" class="status-pill" aria-live="polite"></div>
  <details class="demo-credentials"><summary>Demo accounts</summary><p>User: user / User@1234</p><p>Manager: manager / Manager@1234</p><p>MDO: mdo / Mdo@1234</p><p>Management: management / Management@1234</p></details>
  <p class="demo-only-note">Isolated demo only. Do not use these credentials in production.</p>
</div>`;
function injectDesktopLogin(html) {
  // Remove the old email/WhatsApp OTP widgets and the legacy Apps Script bot iframe.
  html = removeDivById(html,'auto-login-section');
  html = removeDivById(html,'step-mobile');
  html = removeDivById(html,'step-otp');
  html = removeDivById(html,'login-status');
  const ifr = /<iframe\b(?=[^>]*\bid=["']otp-bot-iframe["'])[\s\S]*?<\/iframe>/i;
  html = html.replace(ifr,'');
  const marker = /<div\b(?=[^>]*\bclass=["'][^"']*\bauth-header\b[^"']*["'])[^>]*>/i.exec(html);
  if (!marker) throw new Error('Desktop auth header not found');
  const [,end] = divRange(html,marker.index);
  html = html.slice(0,end)+demoFormDesktop+html.slice(end);
  return html;
}
function injectMobileLogin(html) {
  html = replaceDivByClass(html,'auth-form',demoFormMobile);
  html = html.replace(/<iframe\b(?=[^>]*\bid=["']otp-bot-iframe["'])[\s\S]*?<\/iframe>/i,'');
  return html;
}
function finish(html, kind) {
  html = replaceIncludes(html);
  html = html.replace(/<\?!=\s*typeof urlParams !== 'undefined' \? urlParams : '\{\}'\s*\?>/g,'{}');
  html = html.replace(/<\?!=\s*typeof urlParams !== 'undefined' \? urlParams : "\{\}"\s*\?>/g,'{}');
  html = html.replace(/<\?[\s\S]*?\?>/g,'');
  html = html.replace('</head>', `<style>
.demo-login-form{display:block;text-align:left;margin-top:20px;padding:18px;background:rgba(255,255,255,.96);border:1px solid #e2e8f0;border-radius:14px;box-shadow:0 12px 30px rgba(15,23,42,.08)}
.demo-login-form label{display:block;font-weight:700;font-size:13px;color:#475569;margin:8px 0 5px}
.demo-login-form input,.demo-login-form select{width:100%;box-sizing:border-box;margin:0 0 8px}
.demo-login-form button{width:100%;margin-top:8px}
.demo-credentials{margin-top:14px;font-size:12px;color:#475569}.demo-credentials summary{cursor:pointer;font-weight:700}.demo-credentials p{margin:5px 0}
.demo-only-note{font-size:11px!important;color:#64748b!important;margin-top:10px!important}
#demo-login-status{color:#b91c1c;margin-top:8px;font-size:12px}
@media(max-width:800px){.demo-login-form{width:100%;margin-top:18px;padding:16px}.demo-login-form input,.demo-login-form select{padding:11px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;color:#111827}.demo-login-form label{color:#334155}}
</style></head>`);
  if (kind==='desktop') html=injectDesktopLogin(html); else html=injectMobileLogin(html);
  return html;
}
let desktop = finish(read('templates/desktop.template.html'),'desktop');
let mobile = finish(read('templates/mobile.template.html'),'mobile');
// Mobile build uses the original full task and recurring-task screens too.
const mobileAddon = read('templates/my-task.html')+read('scripts/my-task.js')+read('templates/master-index.html');
mobile = mobile.replace('</body>', mobileAddon+'\n</body>');
// Add a My Tasks tab to the original mobile navigation; the original UI exposed only Home/New Task/Settings.
mobile = mobile.replace('<button class="nav-item" id="nav-delegate-mobile"', '<button class="nav-item" id="nav-mytasks-mobile" onclick="Router.navigate(\'mytasks\')"><span class="nav-icon">📋</span><span class="nav-label">My Tasks</span></button>\n        <button class="nav-item" id="nav-delegate-mobile"');
// Ensure MDO receives its work queue by using the Ver34 team view while keeping its delegate controls hidden.
const myTaskPath = path.join(SRC,'scripts/my-task.js');
let myTaskJs = fs.readFileSync(myTaskPath,'utf8');
myTaskJs = myTaskJs.replace("} else {\n      filterBar.classList.remove('hidden');\n    }", "} else if (user.portalRole === 'MDO') {\n      this.viewMode = 'Team';\n      filterBar.classList.remove('hidden');\n      modeToggle.classList.remove('hidden');\n    } else {\n      filterBar.classList.remove('hidden');\n    }");
fs.writeFileSync(myTaskPath,myTaskJs);
// Recompile includes with patched MyTask source.
desktop = finish(read('templates/desktop.template.html'),'desktop');
mobile = finish(read('templates/mobile.template.html'),'mobile').replace('</body>', read('templates/my-task.html')+myTaskJs+read('templates/master-index.html')+'\n</body>');
mobile = mobile.replace('<button class="nav-item" id="nav-delegate-mobile"', '<button class="nav-item" id="nav-mytasks-mobile" onclick="Router.navigate(\'mytasks\')"><span class="nav-icon">📋</span><span class="nav-label">My Tasks</span></button>\n        <button class="nav-item" id="nav-delegate-mobile"');
// Make the mobile sidebar router keep its My Tasks tab highlighted and hide delegation for User/MDO.
mobile = mobile.replace("if(page === 'delegate') navId = 'nav-delegate-mobile';", "if(page === 'delegate') navId = 'nav-delegate-mobile';\n        if(page === 'mytasks') navId = 'nav-mytasks-mobile';\n        const user = State.getUser(); const del = document.getElementById('nav-delegate-mobile'); if(del) del.style.display = (user && (user.role === 'Admin' || (user.role === 'Manager' && State.data.managerAccess))) ? 'flex' : 'none';");
// Use original desktop template as index; Workers will select the mobile entry from the root redirect.
fs.writeFileSync(path.join(OUT,'desktop.html'),desktop);
fs.writeFileSync(path.join(OUT,'mobile.html'),mobile);
fs.writeFileSync(path.join(OUT,'index.html'),`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>HoseXperts Task Delegation - Ver34</title></head><body><script>location.replace((matchMedia('(max-width: 800px)').matches || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)) ? '/mobile.html' : '/desktop.html');</script><noscript><a href="/desktop.html">Open Ver34 Task Delegation</a></noscript></body></html>`);
console.log('Built Ver34 desktop and mobile application into public/.');