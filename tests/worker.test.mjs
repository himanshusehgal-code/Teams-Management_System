import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker.js';

function createD1() {
  let row = null;
  return {
    prepare(sql) {
      let values=[];
      return {
        bind(...args) { values=args; return this; },
        async run() {
          if (sql.startsWith('CREATE TABLE')) return {success:true,meta:{changes:0}};
          if (sql.startsWith('INSERT OR IGNORE')) {
            if (!row) row={workspace_id:values[0],revision:values[1],payload:values[2]};
            return {success:true,meta:{changes:1}};
          }
          if (sql.startsWith('UPDATE ver34_demo_workspace')) {
            if (row && row.workspace_id===values[2] && row.revision===values[3]) {
              row={workspace_id:values[2],revision:values[0],payload:values[1]};
              return {success:true,meta:{changes:1}};
            }
            return {success:true,meta:{changes:0}};
          }
          return {success:true,meta:{changes:0}};
        },
        async first() {
          if (sql.startsWith('SELECT revision,payload')) return row ? {revision:row.revision,payload:row.payload} : null;
          return null;
        }
      };
    }
  };
}
async function call(env,path,method='GET',body,token) {
  const headers={};
  if (body!==undefined) headers['content-type']='application/json';
  if (token) headers.authorization=`Bearer ${token}`;
  const request=new Request(`https://example.test${path}`,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});
  const response=await worker.fetch(request,env);
  return {status:response.status,body:await response.json()};
}

test('D1 initializes isolated Ver34 workspace and four role logins',async()=>{
  const env={DB:createD1(),JWT_SECRET:'test-secret-for-ver34-demo-only-0123456789'};
  const status=await call(env,'/api/status');
  assert.equal(status.status,200);
  assert.equal(status.body.app,'HoseXperts Task Delegation Ver34');
  const accounts=[
    ['user','User@1234','User'],['manager','Manager@1234','Manager'],
    ['mdo','Mdo@1234','MDO'],['management','Management@1234','Management']
  ];
  for (const [username,password,role] of accounts) {
    const login=await call(env,'/api/login','POST',{username,password,role});
    assert.equal(login.status,200,`${role} login succeeds`);
    assert.equal(login.body.user.displayRole,role);
    assert.ok(login.body.token);
  }
});

test('D1 RPC keeps task visibility role-scoped',async()=>{
  const env={DB:createD1(),JWT_SECRET:'test-secret-for-ver34-demo-only-0123456789'};
  await call(env,'/api/status');
  const user=(await call(env,'/api/login','POST',{username:'user',password:'User@1234',role:'User'})).body;
  const manager=(await call(env,'/api/login','POST',{username:'manager',password:'Manager@1234',role:'Manager'})).body;
  const mdo=(await call(env,'/api/login','POST',{username:'mdo',password:'Mdo@1234',role:'MDO'})).body;
  const admin=(await call(env,'/api/login','POST',{username:'management',password:'Management@1234',role:'Management'})).body;
  const userTasks=await call(env,'/api/rpc','POST',{functionName:'getMyTasks',args:[{name:'User Demo',role:'User',viewMode:'Me'}]},user.token);
  const managerTasks=await call(env,'/api/rpc','POST',{functionName:'getMyTasks',args:[{name:'Manager Demo',role:'Manager',viewMode:'Team'}]},manager.token);
  const mdoTasks=await call(env,'/api/rpc','POST',{functionName:'getMyTasks',args:[{name:'MDO Demo',role:'User',viewMode:'Team'}]},mdo.token);
  const allTasks=await call(env,'/api/rpc','POST',{functionName:'getMyTasks',args:[{name:'Management Demo',role:'Admin',viewMode:'Me'}]},admin.token);
  assert.equal(userTasks.status,200);
  assert.ok(userTasks.body.result.tasks.every(t=>t.doer==='User Demo'||t.validator==='User Demo'));
  assert.ok(managerTasks.body.result.tasks.some(t=>t.doer==='User Demo'));
  assert.ok(mdoTasks.body.result.tasks.every(t=>t.team==='MDO'||t.doer==='MDO Demo'||t.validator==='MDO Demo'));
  assert.equal(allTasks.body.result.tasks.length,4);
});

test('Only permitted Manager can delegate and User cannot create tasks',async()=>{
  const env={DB:createD1(),JWT_SECRET:'test-secret-for-ver34-demo-only-0123456789'};
  await call(env,'/api/status');
  const manager=(await call(env,'/api/login','POST',{username:'manager',password:'Manager@1234',role:'Manager'})).body;
  const user=(await call(env,'/api/login','POST',{username:'user',password:'User@1234',role:'User'})).body;
  const form={taskType:'One-Time',taskTitle:'Manager assigned task',taskDesc:'Scope checked',employee:'User Demo',validator:'Manager Demo',team:'Operations',colStartDate:'2026-12-15 10:00',colLeadTime:'001:00:00'};
  const accepted=await call(env,'/api/rpc','POST',{functionName:'submitTask',args:[form,[],null,null]},manager.token);
  assert.equal(accepted.status,200, JSON.stringify(accepted.body));
  const denied=await call(env,'/api/rpc','POST',{functionName:'submitTask',args:[{...form,taskTitle:'Not allowed'},[],null,null]},user.token);
  assert.equal(denied.status,403);
});