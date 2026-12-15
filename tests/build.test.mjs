import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

execFileSync(process.execPath, ['build.mjs'], {stdio:'inherit'});
const desktop=fs.readFileSync('public/desktop.html','utf8');
const mobile=fs.readFileSync('public/mobile.html','utf8');
const index=fs.readFileSync('public/index.html','utf8');

test('build produces the original Ver34 desktop/mobile workspaces',()=>{
  assert.match(desktop,/Streamline Team/);
  assert.match(desktop,/tpl-delegation/);
  assert.match(desktop,/my-tasks-view/);
  assert.match(desktop,/master-view-container/);
  assert.match(mobile,/mobile-app-container/);
  assert.match(mobile,/my-tasks-view/);
  assert.match(index,/mobile\.html/);
});
test('compiled UI contains no Apps Script runtime or OTP bot iframe',()=>{
  for (const html of [desktop,mobile]) {
    assert.match(html,/window\.google = \{script:/);
    assert.doesNotMatch(html,/script\.google\.com\/a\/macros/);
    assert.doesNotMatch(html,/<\?!=/);
  }
});
test('compiled UI bridges original RPC to the Cloudflare API',()=>{
  assert.match(desktop,/ver34RpcCall/);
  assert.match(mobile,/ver34RpcCall/);
  assert.match(desktop,/api\/login/);
});