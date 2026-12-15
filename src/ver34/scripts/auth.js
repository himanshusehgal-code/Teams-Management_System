<script>
const Auth = {
  initEmailDetection: function () {
    const desktop = document.getElementById('auth-container');
    const mobile = document.getElementById('mobile-auth');
    const saved = localStorage.getItem('app_user_session_data');
    const token = localStorage.getItem('ver34_demo_token');
    if (saved && token) {
      try {
        State.setUser(JSON.parse(saved));
        this.launchApp();
        return;
      } catch (_) {
        localStorage.removeItem('app_user_session_data');
        localStorage.removeItem('ver34_demo_token');
      }
    }
    if (desktop) desktop.style.display = 'flex';
    if (mobile) mobile.style.display = 'flex';
  },
  selectDemoAccount: function () {
    const select = document.getElementById('demo-role');
    const username = document.getElementById('demo-username');
    const password = document.getElementById('demo-password');
    if (!select || !username || !password) return;
    const entries = {
      User: ['user','User@1234'], Manager: ['manager','Manager@1234'],
      MDO: ['mdo','Mdo@1234'], Management: ['management','Management@1234']
    };
    const pair = entries[select.value] || entries.User;
    username.value = pair[0]; password.value = pair[1];
  },
  loginDemo: async function () {
    const role = document.getElementById('demo-role')?.value || 'User';
    const username = document.getElementById('demo-username')?.value?.trim() || '';
    const password = document.getElementById('demo-password')?.value || '';
    const message = document.getElementById('demo-login-status');
    const button = document.getElementById('demo-login-button');
    if (!username || !password) { if(message) message.textContent = 'Enter your demo username and password.'; return; }
    if (button) { button.disabled = true; button.textContent = 'Signing in...'; }
    try {
      const response = await fetch('/api/login', {
        method: 'POST', headers: {'content-type':'application/json'},
        body: JSON.stringify({username, password, role})
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || 'Sign-in failed.');
      localStorage.setItem('ver34_demo_token', result.token);
      localStorage.setItem('app_user_session_data', JSON.stringify(result.user));
      State.setUser(result.user);
      this.launchApp();
    } catch (error) {
      if (message) message.textContent = error.message || 'Unable to sign in.';
    } finally {
      if (button) { button.disabled = false; button.textContent = 'Sign in to Ver34'; }
    }
  },
  launchApp: function () {
    const desktop = document.getElementById('auth-container');
    const mobile = document.getElementById('mobile-auth');
    if (desktop) desktop.style.display = 'none';
    if (mobile) mobile.style.display = 'none';
    if (typeof IS_MOBILE_VIEW !== 'undefined' && IS_MOBILE_VIEW && typeof showMobileApp === 'function') {
      showMobileApp();
    } else if (typeof App !== 'undefined') {
      App.init();
    }
  },
  showAuthScreen: function () {
    const desktop = document.getElementById('auth-container');
    const mobile = document.getElementById('mobile-auth');
    if (desktop) desktop.style.display = 'flex';
    if (mobile) mobile.style.display = 'flex';
  },
  logout: function () {
    if (!confirm('Are you sure you want to logout?')) return;
    localStorage.removeItem('app_user_session_data');
    localStorage.removeItem('ver34_demo_token');
    State.setUser(null);
    location.href = '/';
  },
  reset: function () { location.reload(); },
  requestOtp: function () { alert('WhatsApp OTP is not connected in the isolated Cloudflare demo. Use the demo role sign-in.'); },
  verifyOtp: function () { alert('WhatsApp OTP is not connected in the isolated Cloudflare demo. Use the demo role sign-in.'); }
};
document.addEventListener('DOMContentLoaded', () => Auth.initEmailDetection());
</script>