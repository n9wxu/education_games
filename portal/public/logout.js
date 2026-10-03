'use strict';
// Shared "Log out" for every Family Games page, served at /logout.js.
// Each game keeps its own login token in localStorage (sk_token, spell_token,
// gatorToken, …), so logging out means ending ALL of them — otherwise the next
// child at the keyboard is still signed in as someone else in the other games.
(function () {
  const isToken = k => /token$/i.test(k);
  function familyTokens() {
    const out = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (isToken(k) && localStorage.getItem(k)) out.push({ key: k, token: localStorage.getItem(k) });
    }
    return out;
  }

  // Ends every saved session on the server, forgets the tokens, then reloads so
  // the page comes back at its login screen (or goes to `dest` when given).
  async function familyLogout(dest) {
    const saved = familyTokens();
    await Promise.all([...new Set(saved.map(s => s.token))].map(t =>
      fetch('/math/api/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + t } }).catch(() => {})));
    saved.forEach(s => localStorage.removeItem(s.key));
    if (dest) location.href = dest; else location.reload();
  }

  window.familyTokens = familyTokens;
  window.familyLogout = familyLogout;

  // Games with a "← Games" header link get a matching "Log out" link beside it.
  function addHeaderLink() {
    const back = document.querySelector('header a[href="/"]');
    if (!back || document.getElementById('logoutLink')) return;
    const a = document.createElement('a');
    a.id = 'logoutLink'; a.href = '#'; a.textContent = 'Log out';
    a.style.marginLeft = '0';
    a.onclick = e => { e.preventDefault(); familyLogout(); };
    back.after(a);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addHeaderLink);
  else addHeaderLink();
})();
