const encoder = new TextEncoder();
const WORKSPACE = 'ver34-demo';
const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_REQUEST_BYTES = 8 * 1024 * 1024;
let schemaReady = false;

const clean = v => String(v ?? '').trim();
const norm = v => clean(v).toLowerCase();
const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
});
const emptyRow = length => Array.from({length}, () => '');
const isoNow = () => new Date().toISOString();
const formatDate = value => {
  if (!value) return '';
  const d = parseDate(value);
  if (!d) return clean(value);
  const pad = n => String(n).padStart(2, '0');
  return `${pad(d.getDate())}-${pad(d.getMonth()+1)}-${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
function parseDate(value) {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : new Date(value);
  const s = String(value).trim();
  let m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) return new Date(+m[3], +m[2]-1, +m[1], +(m[4]||0), +(m[5]||0), +(m[6]||0));
  m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) return new Date(+m[1], +m[2]-1, +m[3], +(m[4]||0), +(m[5]||0), +(m[6]||0));
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}
function leadMinutes(value) {
  const parts = String(value || '0:0:0').replace(/^'+/, '').split(':').map(Number);
  return (parts[0]||0)*60 + (parts[1]||0) + (parts[2]||0)/60;
}
function shiftParts(employee) {
  const read = (v, fallback) => {
    const [h,m] = String(v || fallback).split(':').map(Number);
    return (h||0)*60 + (m||0);
  };
  return {
    start: read(employee?.shiftStart, '09:00'),
    end: read(employee?.shiftEnd, '18:00'),
    lunch: employee?.lunchStart ? read(employee.lunchStart, '13:00') : null
  };
}
function addWorkingMinutes(startValue, minutes, employee, holidays = [], includeSaturday = false, includeSunday = false) {
  const current = parseDate(startValue) || new Date();
  let remaining = Math.max(0, Number(minutes) || 0);
  const shift = shiftParts(employee);
  let safety = 0;
  while (remaining > 0 && safety++ < 20000) {
    const dayKey = `${current.getFullYear()}-${String(current.getMonth()+1).padStart(2,'0')}-${String(current.getDate()).padStart(2,'0')}`;
    if ((!includeSunday && current.getDay() === 0) || (!includeSaturday && current.getDay() === 6) || holidays.includes(dayKey)) {
      current.setDate(current.getDate()+1); current.setHours(Math.floor(shift.start/60), shift.start%60,0,0); continue;
    }
    let nowMins = current.getHours()*60 + current.getMinutes();
    if (nowMins < shift.start) { current.setHours(Math.floor(shift.start/60), shift.start%60,0,0); nowMins = shift.start; }
    if (nowMins >= shift.end) { current.setDate(current.getDate()+1); current.setHours(Math.floor(shift.start/60), shift.start%60,0,0); continue; }
    const lunchEnd = shift.lunch === null ? null : shift.lunch + 30;
    if (shift.lunch !== null && nowMins >= shift.lunch && nowMins < lunchEnd) {
      current.setHours(Math.floor(lunchEnd/60), lunchEnd%60,0,0); continue;
    }
    const boundary = shift.lunch !== null && nowMins < shift.lunch ? shift.lunch : shift.end;
    const available = Math.max(0, boundary-nowMins);
    const used = Math.min(available, remaining);
    current.setMinutes(current.getMinutes()+used);
    remaining -= used;
  }
  return current;
}
function dateText(d) {
  const p = n => String(n).padStart(2,'0');
  return `${p(d.getDate())}-${p(d.getMonth()+1)}-${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
function bytesToHex(bytes) { return [...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,'0')).join(''); }
function hexToBytes(hex) { return new Uint8Array((hex.match(/.{1,2}/g)||[]).map(x=>parseInt(x,16))); }
function randomHex(size=16) { return bytesToHex(crypto.getRandomValues(new Uint8Array(size))); }
async function passwordHash(password, salt) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const out = await crypto.subtle.deriveBits({name:'PBKDF2', salt:encoder.encode(salt), iterations:160000, hash:'SHA-256'}, key, 256);
  return bytesToHex(out);
}
function safeEqual(a,b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0; for (let i=0;i<a.length;i++) diff |= a.charCodeAt(i)^b.charCodeAt(i); return diff===0;
}
function b64url(bytes) {
  let b=''; for (const x of new Uint8Array(bytes)) b += String.fromCharCode(x);
  return btoa(b).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
}
function fromB64url(value) {
  const s=value.replace(/-/g,'+').replace(/_/g,'/');
  const b=atob(s+'='.repeat((4-s.length%4)%4));
  return Uint8Array.from(b,c=>c.charCodeAt(0));
}
async function signToken(user, env) {
  if (!env.JWT_SECRET || String(env.JWT_SECRET).length < 32) throw new Error('Worker secret JWT_SECRET must be set to at least 32 characters.');
  const payload=b64url(encoder.encode(JSON.stringify({sub:user.username,exp:Date.now()+TOKEN_TTL_MS})));
  const key=await crypto.subtle.importKey('raw',encoder.encode(env.JWT_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const sig=await crypto.subtle.sign('HMAC',key,encoder.encode(payload));
  return `${payload}.${b64url(sig)}`;
}
async function verifyToken(token, env) {
  try {
    if (!env.JWT_SECRET) return null;
    const [payload,signature,...extra]=String(token||'').split('.');
    if (!payload || !signature || extra.length) return null;
    const key=await crypto.subtle.importKey('raw',encoder.encode(env.JWT_SECRET),{name:'HMAC',hash:'SHA-256'},false,['verify']);
    const ok=await crypto.subtle.verify('HMAC',key,fromB64url(signature),encoder.encode(payload));
    if (!ok) return null;
    const data=JSON.parse(new TextDecoder().decode(fromB64url(payload)));
    return data.exp>Date.now()?data.sub:null;
  } catch { return null; }
}
function employeeSeed() {
  return [
    {username:'management',name:'Management Demo',email:'management.demo@example.test',mobile:'9000000004',code:'MGT-001',role:'Admin',portalRole:'Management',team:'Management',manager:'',shiftStart:'09:00',shiftEnd:'18:00',lunchStart:'13:00'},
    {username:'manager',name:'Manager Demo',email:'manager.demo@example.test',mobile:'9000000002',code:'MGR-001',role:'Manager',portalRole:'Manager',team:'Operations',manager:'Management Demo',shiftStart:'09:00',shiftEnd:'18:00',lunchStart:'13:00'},
    {username:'mdo',name:'MDO Demo',email:'mdo.demo@example.test',mobile:'9000000003',code:'MDO-001',role:'User',portalRole:'MDO',team:'MDO',manager:'Management Demo',shiftStart:'09:00',shiftEnd:'18:00',lunchStart:'13:00'},
    {username:'user',name:'User Demo',email:'user.demo@example.test',mobile:'9000000001',code:'USR-001',role:'User',portalRole:'User',team:'Operations',manager:'Manager Demo',shiftStart:'09:00',shiftEnd:'18:00',lunchStart:'13:00'}
  ];
}
function makeTask(id, title, desc, team, doer, validator, status, start, lead, masterId='') {
  const row=emptyRow(36);
  const user=employeeSeed().find(e=>e.name===doer) || employeeSeed()[3];
  const end=addWorkingMinutes(start,lead,user,[]);
  row[0]=String(id); row[1]=isoNow(); row[2]='One-Time'; row[3]=title; row[4]=desc;
  row[5]=dateText(parseDate(start)||new Date()); row[6]=`${String(Math.floor(lead/60)).padStart(3,'0')}:${String(Math.floor(lead%60)).padStart(2,'0')}:00`;
  row[7]=dateText(end); row[8]=team; row[9]=doer; row[10]=validator; row[11]=''; row[12]=''; row[13]=status;
  row[14]=`20261215${id}`; row[15]=''; row[16]=''; row[17]=status==='To be Validated'?'To be Validated':''; row[18]=''; row[19]=''; row[35]=String(masterId||'');
  return row;
}
async function seedState() {
  const raw=employeeSeed();
  for (const u of raw) { u.salt=randomHex(); u.passwordHash=await passwordHash(({user:'User@1234',manager:'Manager@1234',mdo:'Mdo@1234',management:'Management@1234'})[u.username],u.salt); }
  const now=new Date();
  const tasks=[
    makeTask(1001,'Prepare daily operations update','Update and submit the daily operations summary.','Operations','User Demo','Manager Demo','Scope of Work',new Date(now.getTime()-3600000),120),
    makeTask(1002,'Review MDO master-data exceptions','Review open master-data exceptions and prepare the resolution notes.','MDO','MDO Demo','Management Demo','Pending',new Date(now.getTime()-7200000),180),
    makeTask(1003,'Review team task allocation','Confirm priorities and balance the operations workload.','Operations','Manager Demo','Management Demo','Planned',new Date(now.getTime()+3600000),90),
    makeTask(1004,'Validate MDO correction batch','Verify the submitted MDO correction batch.','MDO','MDO Demo','Manager Demo','Done',new Date(now.getTime()-86400000),60)
  ];
  tasks[3][17]='To be Validated';
  const records=[];
  const masterRow=emptyRow(21); masterRow[0]=1; masterRow[1]=isoNow(); masterRow[2]='Recurring'; masterRow[3]='Daily MDO exception review'; masterRow[4]='Check the MDO exception queue each business day.'; masterRow[5]='1'; masterRow[6]='Day'; masterRow[7]='False'; masterRow[8]='False'; masterRow[11]=dateText(now); masterRow[12]='000:45:00'; masterRow[13]=''; masterRow[14]='MDO'; masterRow[15]='MDO Demo'; masterRow[16]='Management Demo'; masterRow[19]='Active'; records.push(masterRow);
  return {employees:raw,tasks,taskRecords:records,comments:[],holidays:[],managerAccess:true,nextTaskId:1005,nextMasterId:2,nextAskId:1000,nextThreadId:1,uploads:{},createdAt:isoNow()};
}
async function ensureSchema(env) {
  if (!env.DB) throw new Error('Missing D1 binding DB.');
  if (schemaReady) return;
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS ver34_demo_workspace (workspace_id TEXT PRIMARY KEY, revision INTEGER NOT NULL, payload TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)').run();
  schemaReady=true;
}
async function loadState(env) {
  await ensureSchema(env);
  let row=await env.DB.prepare('SELECT revision,payload FROM ver34_demo_workspace WHERE workspace_id=?').bind(WORKSPACE).first();
  if (!row) {
    const initial=await seedState();
    await env.DB.prepare('INSERT OR IGNORE INTO ver34_demo_workspace (workspace_id,revision,payload) VALUES (?,?,?)').bind(WORKSPACE,1,JSON.stringify(initial)).run();
    row=await env.DB.prepare('SELECT revision,payload FROM ver34_demo_workspace WHERE workspace_id=?').bind(WORKSPACE).first();
  }
  const state=JSON.parse(row.payload); state._revision=Number(row.revision); return state;
}
async function saveState(env, current, next) {
  const revision=current._revision+1;
  const payload={...next}; delete payload._revision;
  const result=await env.DB.prepare('UPDATE ver34_demo_workspace SET revision=?,payload=?,updated_at=CURRENT_TIMESTAMP WHERE workspace_id=? AND revision=?').bind(revision,JSON.stringify(payload),WORKSPACE,current._revision).run();
  if (!result.success || !result.meta || result.meta.changes!==1) return null;
  next._revision=revision; return revision;
}
function publicUser(user) {
  return {name:user.name,email:user.email,code:user.code,role:user.role,portalRole:user.portalRole,displayRole:user.portalRole,displayName:`${user.name} (${user.code})`,team:user.team,manager:user.manager,mobile:user.mobile};
}
async function authenticate(request, env, state) {
  const header=request.headers.get('authorization')||'';
  const username=await verifyToken(header.startsWith('Bearer ')?header.slice(7):'',env);
  return username?state.employees.find(e=>norm(e.username)===norm(username))||null:null;
}
function isManagement(user) { return user && ['Management','Admin'].includes(user.portalRole || user.role); }
function directReports(state,user) { return state.employees.filter(e=>norm(e.manager)===norm(user.name)); }
function canSeeTask(state,user,row,mode='Me') {
  if (isManagement(user)) return true;
  const doer=norm(row[9]),validator=norm(row[10]),me=norm(user.name);
  const related=doer===me||validator===me;
  const portal=user.portalRole||user.role;
  if (portal==='Manager') {
    const reports=new Set(directReports(state,user).map(e=>norm(e.name)));
    if (String(mode).toLowerCase().includes('team')) return related||reports.has(doer)||reports.has(validator);
    return related;
  }
  if (portal==='MDO') return related || norm(row[8])==='mdo';
  return related;
}
function safeEmployees(state,user) {
  let list=state.employees;
  if (isManagement(user)) return list;
  if (user.portalRole==='Manager') list=list.filter(e=>norm(e.name)===norm(user.name)||norm(e.manager)===norm(user.name)||['Admin','Management','Manager'].includes(e.role));
  else if (user.portalRole==='MDO') list=list.filter(e=>norm(e.team)==='mdo'||norm(e.name)===norm(user.name)||isManagement(e));
  else list=list.filter(e=>norm(e.name)===norm(user.name)||norm(e.name)===norm(user.manager)||['Manager','Admin'].includes(e.role));
  return list.map(e=>({name:e.name,manager:e.manager,shiftStart:e.shiftStart||'09:00',shiftEnd:e.shiftEnd||'18:00',lunchStart:e.lunchStart||'',team:e.team}));
}
function formData(state,user) {
  const employees=safeEmployees(state,user);
  return {employees,uniqueManagers:[...new Set(employees.map(e=>e.manager).filter(Boolean))].sort(),holidays:state.holidays||[],managerAccess:!!state.managerAccess};
}
function taskObject(row,state) {
  const title=norm(row[3]);
  const master=state.taskRecords.find(r=>norm(r[3])===title);
  return {
    id:String(row[0]),taskType:String(row[2]||''),title:String(row[3]||'').trim(),desc:String(row[4]||''),
    startDateTime:formatDate(row[5]),leadTime:String(row[6]||''),expectedEnd:formatDate(row[7]),team:String(row[8]||''),
    doer:String(row[9]||''),validator:String(row[10]||''),fileUrl:String(row[11]||''),audioUrl:String(row[12]||''),
    status:String(row[13]||''),doerAttachments:String(row[15]||''),doerRemarks:String(row[16]||''),
    validationStatus:String(row[17]||''),validatorRemarks:String(row[19]||''),
    doerDoneTimestamp:formatDate(row[25]),doneTimestamp:formatDate(row[26]),performance:null,
    frequency:master?String(master[6]||'One-Time'):'One-Time',commentId:String(row[14]||row[0]).replace(/["'\s]/g,''),masterId:String(row[35]||'')
  };
}
function taskById(state,id) { return state.tasks.find(r=>String(r[0])===String(id)); }
function canDelegate(state,user,form) {
  if (isManagement(user)) return true;
  if (user.portalRole!=='Manager'||!state.managerAccess) return false;
  const target=state.employees.find(e=>norm(e.name)===norm(form.employee));
  return target && norm(target.manager)===norm(user.name) && norm(form.validator)===norm(user.name);
}
function attachmentData(file) {
  if (!file || !file.data) return '';
  const mime=clean(file.mimeType)||'application/octet-stream';
  return `data:${mime};base64,${String(file.data).replace(/^data:[^,]*,/, '')}`;
}
function appendRemarks(oldText, label, id, text) {
  if (!text) return oldText||'';
  return oldText ? `${oldText}\n\n--- ${label} (${id}) ---\n${text}` : `--- ${label} (${id}) ---\n${text}`;
}
function rpcError(message,status=400) { const e=new Error(message); e.status=status; return e; }

async function rpc(functionName,args,state,user,env) {
  const next=structuredClone(state); delete next._revision;
  const now=isoNow();
  const hasChanges=true;
  switch (functionName) {
    case 'getFormData': return formData(state,user);
    case 'getActiveUserEmail': return user.email;
    case 'verifyEmailLogin': {
      const match=state.employees.find(e=>norm(e.email)===norm(args[0]));
      return match?{success:true,user:publicUser(match)}:{success:false,message:'Email not authorized.'};
    }
    case 'verifyMobileAutoLogin': {
      const match=state.employees.find(e=>clean(e.mobile)===clean(args[0]));
      return match?{success:true,user:publicUser(match)}:{success:false,message:'Mobile number not found.'};
    }
    case 'requestOtp': return {success:false,message:'WhatsApp OTP delivery is not configured in the isolated Cloudflare demo. Use the demo role login.'};
    case 'verifyOtp': return {success:false,message:'OTP is not enabled in this demo. Use the demo role login.'};
    case 'setManagerAccess': {
      if (!isManagement(user)) throw rpcError('Management access required.',403);
      next.managerAccess=String(args[0])==='true'||args[0]===true;
      break;
    }
    case 'getEmployeeMasterData': {
      if (!isManagement(user)) throw rpcError('Management access required.',403);
      return state.employees.map(e=>({doer:e.name,email:e.email,validator:e.manager,team:e.team}));
    }
    case 'getMyTasks': {
      const requestUser=args[0]||{}; const mode=requestUser.viewMode||'Me'; const search=norm(requestUser.searchId||'');
      const result=state.tasks.filter(row=>{
        const status=norm(row[13]), validation=norm(row[17]);
        if (['re-open','re-opened','invalid'].includes(status)||validation==='invalid') return false;
        if (search && !(norm(row[0])===search||norm(row[0]).startsWith(search+'-'))) return false;
        return canSeeTask(state,user,row,mode);
      }).map(row=>taskObject(row,state)).reverse();
      return {success:true,tasks:result};
    }
    case 'getSimilarTasks': {
      const words=norm(args[0]).split(/\s+/).filter(w=>w.length>3);
      if (!words.length) return [];
      return state.tasks.filter(r=>norm(r[3])!==norm(args[0])&&norm(r[13])!=='invalid'&&words.filter(w=>norm(r[3]).includes(w)).length>=Math.min(2,words.length)).slice(0,4).map(r=>`• #${r[0]} - ${r[3]} (${r[13]})`);
    }
    case 'submitTask': {
      const form=args[0]||{}; if (!clean(form.taskTitle)) throw rpcError('Task title is required.');
      if (!canDelegate(state,user,form)) throw rpcError('This role cannot delegate to the selected employee/validator.',403);
      const employee=state.employees.find(e=>norm(e.name)===norm(form.employee));
      if (!employee) throw rpcError('Selected employee does not exist.');
      const masterId=next.nextMasterId++;
      const fileUrls=(Array.isArray(args[1])?args[1]:args[1]?[args[1]]:[]).map((f,i)=>attachmentData(f)).filter(Boolean);
      const audio=args[2]?`data:${clean(args[3])||'audio/webm'};base64,${String(args[2]).replace(/^data:[^,]*,/,'')}`:'';
      const start=form.colStartDate||now;
      const lead=clean(form.colLeadTime)||'001:00:00';
      const end=dateText(addWorkingMinutes(start,leadMinutes(lead),employee,next.holidays,!!form.colNoSat,!!form.colNoSun));
      const master=emptyRow(21); master[0]=masterId; master[1]=now; master[2]=form.taskType||'One-Time'; master[3]=form.taskTitle; master[4]=form.taskDesc||''; master[5]=form.colEvery||''; master[6]=form.colFreq||''; master[7]=String(!!form.colNoSat); master[8]=String(!!form.colNoSun); master[9]=form.colWeekMode||''; master[10]=form.colSelectData||''; master[11]=start; master[12]=lead; master[13]=end; master[14]=form.team||employee.team; master[15]=employee.name; master[16]=form.validator||''; master[17]=fileUrls.join(','); master[18]=audio; master[19]='Active'; master[20]=''; next.taskRecords.push(master);
      if (form.taskType==='One-Time') {
        const id=Math.max(1000,...next.tasks.map(r=>Number(r[0])||0))+1;
        const row=makeTask(id,form.taskTitle,form.taskDesc||'',form.team||employee.team,employee.name,form.validator||'', 'Scope of Work',start,leadMinutes(lead),masterId);
        row[6]=lead; row[7]=end; row[11]=fileUrls.join(','); row[12]=audio; row[14]=`${String(parseDate(start).getFullYear())}${String(parseDate(start).getMonth()+1).padStart(2,'0')}${String(parseDate(start).getDate()).padStart(2,'0')}${masterId}`;
        next.tasks.push(row); next.nextTaskId=Math.max(next.nextTaskId||1,id+1);
      } else if (form.taskType==='Recurring') {
        const base=parseDate(start)||new Date();
        const every=Math.max(1,Number(form.colEvery)||1);
        for(let offset=0;offset<=45;offset++) {
          const date=new Date(base); date.setDate(base.getDate()+offset);
          const freq=String(form.colFreq||'Day');
          let due=false;
          if(freq==='Day') due=offset%every===0;
          else if(freq==='Week') due=Math.floor(offset/7)%every===0&&date.getDay()===base.getDay();
          else if(freq==='Month') due=date.getDate()===base.getDate()&&Math.floor(offset/28)%every===0;
          else if(freq==='Year') due=date.getMonth()===base.getMonth()&&date.getDate()===base.getDate()&&Math.floor(offset/365)%every===0;
          const key=`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
          if(!due||(!form.colNoSat&&date.getDay()===6)||(!form.colNoSun&&date.getDay()===0)||(next.holidays||[]).includes(key)) continue;
          const id=Math.max(1000,...next.tasks.map(r=>Number(r[0])||0))+1;
          const row=makeTask(id,form.taskTitle,form.taskDesc||'',form.team||employee.team,employee.name,form.validator||'','Scope of Work',date,leadMinutes(lead),masterId);
          row[6]=lead; row[7]=dateText(addWorkingMinutes(date,leadMinutes(lead),employee,next.holidays,!!form.colNoSat,!!form.colNoSun));
          row[11]=fileUrls.join(','); row[12]=audio; row[35]=String(masterId); next.tasks.push(row);
        }
      }
      break;
    }
    case 'generateAndAppendRecurringTasks': {
      // The master is retained in D1; generated child instances are produced through the same D1 task schema.
      const form=args[0]||{}; if (!canDelegate(state,user,form)) throw rpcError('Delegation is not permitted.',403);
      const employee=state.employees.find(e=>norm(e.name)===norm(form.employee)); if (!employee) throw rpcError('Employee not found.');
      const days=Math.min(90,Math.max(1,Number(args[3])||45)); const every=Math.max(1,Number(form.colEvery)||1);
      const masterId=next.nextMasterId++;
      const master=emptyRow(21); master[0]=masterId; master[1]=now; master[2]='Recurring'; master[3]=form.taskTitle||''; master[4]=form.taskDesc||''; master[5]=every; master[6]=form.colFreq||'Day'; master[7]=String(!!form.colNoSat); master[8]=String(!!form.colNoSun); master[9]=form.colWeekMode||''; master[10]=form.colSelectData||''; master[11]=form.colStartDate||now; master[12]=form.colLeadTime||'001:00:00'; master[14]=form.team||employee.team; master[15]=employee.name; master[16]=form.validator||''; master[17]=args[1]||''; master[18]=args[2]||''; master[19]='Active'; next.taskRecords.push(master);
      const base=parseDate(form.colStartDate)||new Date();
      for(let offset=0;offset<=days;offset++) {
        const date=new Date(base); date.setDate(base.getDate()+offset);
        const freq=String(form.colFreq||'Day');
        let due=false;
        if(freq==='Day') due=offset%every===0;
        else if(freq==='Week') due=Math.floor(offset/7)%every===0&&date.getDay()===base.getDay();
        else if(freq==='Month') due=date.getDate()===base.getDate()&&Math.floor(offset/28)%every===0;
        else if(freq==='Year') due=date.getMonth()===base.getMonth()&&date.getDate()===base.getDate()&&Math.floor(offset/365)%every===0;
        const key=`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
        if (!due || (!form.colNoSat&&date.getDay()===6)||(!form.colNoSun&&date.getDay()===0)||(next.holidays||[]).includes(key)) continue;
        const id=Math.max(1000,...next.tasks.map(r=>Number(r[0])||0))+1;
        const row=makeTask(id,form.taskTitle,form.taskDesc||'',form.team||employee.team,employee.name,form.validator||'','Scope of Work',date,leadMinutes(form.colLeadTime),masterId);
        row[35]=String(masterId); next.tasks.push(row);
      }
      break;
    }
    case 'markTaskInvalid': {
      const row=taskById(next,args[0]); if (!row) throw rpcError('Task not found.',404);
      if (!isManagement(user)&&norm(row[10])!==norm(user.name)) throw rpcError('Only the validator or Management can invalidate this task.',403);
      row[13]='Invalid'; row[17]='Invalid'; row[32]=`Invalidated on: ${now}`; break;
    }
    case 'updateTaskStatus': {
      const [id,status,remarks,files]=args; const row=taskById(next,id); if (!row) throw rpcError(`Task ID ${id} not found.`,404);
      if (!isManagement(user)&&norm(row[9])!==norm(user.name)) throw rpcError('Only the assigned doer can update task progress.',403);
      const allowed={ 'Scope of Work':['Planned'], 'Planned':['Pending'], 'Pending':['Done'], 'Done':[] };
      if (!isManagement(user) && !(allowed[row[13]]||[]).includes(status)) throw rpcError('This task status transition is not allowed.',403);
      row[13]=status;
      if (status==='Done') { row[25]=dateText(new Date()); row[17]='To be Validated'; }
      row[16]=appendRemarks(row[16],'Update',id,remarks);
      const incoming=Array.isArray(files)?files:[];
      const newFiles=incoming.map(attachmentData).filter(Boolean).join(',');
      if (newFiles) row[15]=row[15]?`${row[15]},${newFiles}`:newFiles;
      break;
    }
    case 'validateTask': {
      const [id,decision,remarks,files,minutes]=args; const row=taskById(next,id); if (!row) throw rpcError('Task not found.',404);
      if (!isManagement(user)&&norm(row[10])!==norm(user.name)) throw rpcError('Only the validator or Management can validate this task.',403);
      if (['Complete','Completed'].includes(decision)) { row[17]='Complete'; row[19]=appendRemarks(row[19],'Completed',id,remarks); row[26]=dateText(new Date()); }
      else if (['Re-Open','Pending'].includes(decision)) {
        row[13]='Re-Opened'; row[17]='Re-Opened'; row[19]=appendRemarks(row[19],'RE-OPENED',id,remarks);
        const base=String(id).split('-')[0]; const suffixes=next.tasks.map(r=>String(r[0])).filter(x=>x===base||x.startsWith(base+'-')).map(x=>x.split('-')[1]||'').filter(x=>/^[A-Z]$/.test(x)).sort();
        const nextSuffix=suffixes.length?String.fromCharCode(suffixes[suffixes.length-1].charCodeAt(0)+1):'A';
        const clone=[...row]; clone[0]=`${base}-${nextSuffix}`; clone[1]=now; clone[5]=dateText(new Date()); clone[6]=`${String(Math.floor((Number(minutes)||60)/60)).padStart(3,'0')}:${String((Number(minutes)||60)%60).padStart(2,'0')}:00`; clone[7]=dateText(addWorkingMinutes(new Date(),Number(minutes)||60,next.employees.find(e=>norm(e.name)===norm(row[9]))||{},next.holidays)); clone[13]='Planned'; clone[17]=''; clone[18]=''; clone[19]=row[19]; clone[20]=''; clone[21]=''; clone[23]=''; clone[24]=''; clone[25]=''; clone[26]=''; next.tasks.push(clone);
      } else if (decision==='Invalid') { row[13]='Invalid'; row[17]='Invalid'; row[19]=appendRemarks(row[19],'Invalid',id,remarks); }
      break;
    }
    case 'updateTaskTime': {
      const [id,lead]=args; const row=taskById(next,id); if(!row) throw rpcError('Task not found.',404);
      if (!isManagement(user)&&norm(row[10])!==norm(user.name)) throw rpcError('Only the validator or Management can edit lead time.',403);
      if (!/^\d{3}:\d{2}:\d{2}$/.test(String(lead))) throw rpcError('Lead time must use HHH:MM:SS.');
      const start=parseDate(row[5]); if(!start) throw rpcError('Invalid task start date.');
      row[6]=lead; row[7]=dateText(addWorkingMinutes(start,leadMinutes(lead),next.employees.find(e=>norm(e.name)===norm(row[9]))||{},next.holidays));
      row[19]=appendRemarks(row[19],'Lead Time Updated',id,`Lead Time changed to ${lead}\nNew Expected End: ${row[7]}`); break;
    }
    case 'previewReopenEnd':
    case 'previewEditTimeEnd': {
      const row=taskById(state,args[0]); if(!row) return 'Task Not Found';
      const start=functionName==='previewReopenEnd'?new Date():parseDate(row[5]); if(!start) return 'Invalid Start Date';
      const employee=state.employees.find(e=>norm(e.name)===norm(row[9]))||{};
      return dateText(addWorkingMinutes(start,Number(args[1])||0,employee,state.holidays));
    }
    case 'getCommentsOnly': {
      const id=clean(args[0]).replace(/[\"'\s\u00a0]/g,'').toLowerCase();
      return state.comments.filter(c=>{
        const sameId=clean(c.commentId).replace(/[\"'\s\u00a0]/g,'').toLowerCase()===id;
        const related=state.tasks.some(row=>clean(row[14]||row[0]).replace(/[\"'\s]/g,'').toLowerCase()===id&&canSeeTask(state,user,row,'Me'));
        return sameId&&related;
      }).sort((a,b)=>a.timestamp-b.timestamp);
    }
    case 'getAllUsers': return state.employees.map(e=>({name:e.name,email:e.email,role:e.portalRole||e.role}));
    case 'getPendingAsks': {
      const me=norm(user.name); const comments=state.comments;
      const activeCommentIds=new Set(next.tasks.filter(r=>!['re-open','re-opened','invalid'].includes(norm(r[13]))).map(r=>String(r[14]||r[0]).replace(/["'\s]/g,'')));
      return comments.map((c,i)=>({...c,rowIdx:i+2})).filter(c=>activeCommentIds.has(clean(c.commentId).replace(/["'\s]/g,''))&&c.status==='Unread'&&['Ask','Message','Reply'].includes(c.type)&&(norm(c.receiver).includes(me)||norm(c.receiver).includes(norm(user.email)))).map(c=>({rowIdx:c.rowIdx,commentId:c.commentId,taskId:c.taskId,taskTitle:c.taskTitle,text:c.text,sender:c.sender,receiver:c.receiver,type:c.type,askId:c.askId,timestamp:c.timestamp})).sort((a,b)=>b.timestamp-a.timestamp);
    }
    case 'markCommentAsRead': {
      const idx=Number(args[0])-2; if(idx<0||idx>=next.comments.length) return {success:false,message:'Invalid Row'};
      next.comments[idx].status='Read'; break;
    }
    case 'addNewComment': {
      const payload=args[0]; const entries=Array.isArray(payload)?payload:[payload];
      for (const item of entries) {
        if (!item || !clean(item.text)) continue;
        const targetTask=taskById(state,item.taskId);
        if (!targetTask || !canSeeTask(state,user,targetTask,'Me')) throw rpcError('You cannot comment on this task.',403);
        const thread=item.threadId||`T${next.nextThreadId++}`;
        const askId=item.mentionType==='Ask'?(item.parentAskId||`Ask${++next.nextAskId}`):(item.parentAskId||'');
        const attachments=(item.fileDataArray||[]).map(attachmentData).filter(Boolean).join(',');
        next.comments.push({id:`item-${crypto.randomUUID()}`,commentId:item.commentId,taskId:item.taskId,taskTitle:item.taskTitle||'',taskDesc:item.taskDesc||'',text:item.text,attachment:attachments,timestamp:Date.now(),sender:user.email,receiver:item.receiver||'',type:item.mentionType||'Message',askId,status:'Unread',uniqueId:`item-${crypto.randomUUID()}`,threadId:thread,threadColor:item.threadColor||'#E2E8F0'});
      }
      break;
    }
    case 'postReply': {
      const [parentAskId,text,type,receiver,sender,fileData]=args;
      const parent=[...next.comments].reverse().find(c=>String(c.askId)===String(parentAskId));
      if(!parent) throw rpcError('Parent thread not found.',404);
      const targetTask=taskById(state,parent.taskId);
      if(!targetTask || !canSeeTask(state,user,targetTask,'Me')) throw rpcError('You cannot reply to this thread.',403);
      parent.status='Read';
      const attachments=(fileData||[]).map(attachmentData).filter(Boolean).join(',');
      next.comments.push({id:`item-${crypto.randomUUID()}`,commentId:parent.commentId,taskId:parent.taskId,taskTitle:parent.taskTitle,taskDesc:parent.taskDesc,text,attachment:attachments,timestamp:Date.now(),sender:user.email,receiver:receiver||'',type:type||'Reply',askId:type==='Ask'?`${parentAskId}-1`:parentAskId,status:'Unread',uniqueId:`item-${crypto.randomUUID()}`,threadId:parent.threadId,threadColor:parent.threadColor});
      break;
    }
    case 'getMasterRecords': {
      if(!isManagement(user)) throw rpcError('Management access required.',403);
      return state.taskRecords;
    }
    case 'getEmployeeMasterData':
      if(!isManagement(user)) throw rpcError('Management access required.',403);
      return state.employees.map(e=>({doer:e.name,email:e.email,validator:e.manager,team:e.team}));
    case 'updateMasterRecord': {
      if(!isManagement(user)) throw rpcError('Management access required.',403);
      const [index,data]=args; const row=next.taskRecords[Number(index)]; if(!row) throw rpcError('Master record not found.',404);
      next.taskRecords[Number(index)]=Array.from({length:21},(_,i)=>data[i]??''); next.taskRecords[Number(index)][20]='Edited';
      const masterId=String(data[0]); const lead=String(data[12]||'');
      next.tasks.forEach(task=>{ if(task[35]===masterId&&task[13]==='Scope of Work') { task[6]=lead; const emp=next.employees.find(e=>norm(e.name)===norm(task[9]))||{}; task[7]=dateText(addWorkingMinutes(task[5],leadMinutes(lead),emp,next.holidays)); }});
      break;
    }
    case 'cascadeLeadTimeFromMaster': {
      if(!isManagement(user)) throw rpcError('Management access required.',403);
      const [masterId,lead]=args; let count=0;
      next.tasks.forEach(task=>{ if(task[13]==='Scope of Work'&&task[35]===String(masterId)) { task[6]=lead; const emp=next.employees.find(e=>norm(e.name)===norm(task[9]))||{}; task[7]=dateText(addWorkingMinutes(task[5],leadMinutes(lead),emp,next.holidays)); count++; }});
      return {success:true,message:`Updated ${count} matching tasks.`};
    }
    case 'markTaskInactive': {
      if(!isManagement(user)) throw rpcError('Management access required.',403);
      const row=next.taskRecords[Number(args[0])]; if(!row) throw rpcError('Master record not found.',404); row[19]='Inactive'; break;
    }
    case 'uploadToDrive': {
      const [filename,mimeType,base64]=args;
      const id=crypto.randomUUID(); const data=`data:${clean(mimeType)||'application/octet-stream'};base64,${String(base64||'')}`;
      next.uploads[id]={filename:clean(filename)||'attachment',data,createdAt:now};
      const revision=await saveState(env,state,next);
      if(!revision) throw rpcError('Workspace changed elsewhere. Retry.',409);
      return data;
    }
    default: throw rpcError(`Ver34 API method not migrated: ${functionName}`,501);
  }
  if (hasChanges) {
    const revision=await saveState(env,state,next);
    if(!revision) throw rpcError('Workspace changed elsewhere. Refresh and try again.',409);
  }
  if (functionName==='submitTask') return {success:true,message:'Task Assigned successfully!'};
  if (functionName==='updateTaskStatus') {
    const old=taskById(state,args[0]), changed=taskById(next,args[0]);
    return {success:true,newRemarks:changed?.[16]||'',newAttachments:changed?.[15]||''};
  }
  if (functionName==='validateTask') return {success:true};
  if (functionName==='updateTaskTime') return {success:true,newLeadTime:args[1],newExpectedEnd:taskById(next,args[0])?.[7]||''};
  if (functionName==='markTaskInvalid'||functionName==='markCommentAsRead'||functionName==='setManagerAccess'||functionName==='updateMasterRecord'||functionName==='markTaskInactive'||functionName==='addNewComment'||functionName==='postReply') return {success:true};
  return {success:true};
}

async function handleApi(request,env) {
  const url=new URL(request.url);
  if (request.method==='GET'&&url.pathname==='/api/status') {
    const state=await loadState(env);
    return json({ok:true,app:'HoseXperts Task Delegation Ver34',storage:'Cloudflare D1',demo:true,seeded:state.employees.length>0});
  }
  if (request.method==='POST'&&url.pathname==='/api/login') {
    const raw=await request.text(); if(raw.length>MAX_REQUEST_BYTES) return json({error:'Request too large.'},413);
    const body=raw?JSON.parse(raw):{}; const state=await loadState(env);
    const user=state.employees.find(e=>norm(e.username)===norm(body.username));
    if(!user||!safeEqual(await passwordHash(String(body.password||''),user.salt),user.passwordHash)) return json({error:'Invalid demo username or password.'},401);
    const expected=String(body.role||'');
    const actual=user.portalRole||user.role;
    if(expected&&expected!==actual) return json({error:'Selected role does not match this demo account.'},403);
    try { return json({success:true,token:await signToken(user,env),user:publicUser(user)}); }
    catch(e) { return json({error:e.message},500); }
  }
  if (request.method==='POST'&&url.pathname==='/api/rpc') {
    const raw=await request.text(); if(raw.length>MAX_REQUEST_BYTES) return json({error:'Request too large.'},413);
    const body=raw?JSON.parse(raw):{}; const state=await loadState(env); const user=await authenticate(request,env,state);
    if(!user) return json({error:'Please sign in again.'},401);
    try { const result=await rpc(String(body.functionName||''),Array.isArray(body.args)?body.args:[],state,user,env); return json({result}); }
    catch(e) { return json({error:e.message||'Server error.'},e.status||500); }
  }
  return json({error:'API route not found.'},404);
}
export default {
  async fetch(request,env) {
    try {
      if (new URL(request.url).pathname.startsWith('/api/')) return await handleApi(request,env);
      return env.ASSETS.fetch(request);
    } catch(error) {
      console.error('Ver34 Worker error:',error);
      return json({error:'Server error. Check Worker logs.'},500);
    }
  }
};