<script>
async function ver34RpcCall(functionName, args) {
  const token = localStorage.getItem('ver34_demo_token');
  const response = await fetch('/api/rpc', {
    method: 'POST',
    headers: {'content-type':'application/json', ...(token ? {authorization: `Bearer ${token}`} : {})},
    body: JSON.stringify({functionName, args})
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.error || `Request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return payload.result;
}
const API = {
  run: function (functionName, ...args) { return ver34RpcCall(functionName, args); }
};
// The original Ver34 UI uses google.script.run in task discussion and master screens.
// This compatibility bridge keeps those screens intact while routing calls to D1-backed RPC.
window.google = {script: {get run() {
  let success = null, failure = null;
  const chain = new Proxy({}, {get(_target, property) {
    if (property === 'withSuccessHandler') return callback => { success = callback; return chain; };
    if (property === 'withFailureHandler') return callback => { failure = callback; return chain; };
    if (property === 'withUserObject') return () => chain;
    if (typeof property !== 'string') return undefined;
    return (...args) => {
      ver34RpcCall(property, args).then(value => { if (success) success(value); }).catch(error => {
        if (failure) failure(error); else console.error(`Ver34 RPC ${property} failed`, error);
      });
    };
  }});
  return chain;
}}};
</script>