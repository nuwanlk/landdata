const STORAGE_KEYS = {
  apiUrl: 'landdata_api_url',
  token: 'landdata_token',
  editPass: 'landdata_edit_pass'
};

const $ = id => document.getElementById(id);
const form = $('settingsForm');
const apiUrlEl = $('apiUrl');
const apiTokenEl = $('apiToken');
const editPassEl = $('editPass');
const toggleTokenBtn = $('toggleToken');
const togglePassBtn = $('togglePass');
const testBtn = $('testBtn');
const clearSettingsBtn = $('clearSettingsBtn');
const statusEl = $('settingsStatus');

function setSettingsStatus(msg, type) {
  statusEl.textContent = msg;
  statusEl.className = 'status search-status' + (type ? ' ' + type : '');
}

function loadSettings() {
  try {
    apiUrlEl.value = localStorage.getItem(STORAGE_KEYS.apiUrl) || '';
    apiTokenEl.value = localStorage.getItem(STORAGE_KEYS.token) || '';
    editPassEl.value = localStorage.getItem(STORAGE_KEYS.editPass) || '';
  } catch (e) {
    setSettingsStatus('Browser storage is unavailable in this mode.', 'err');
  }
}

function isValidHttpUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch (e) {
    return false;
  }
}

function bindSecretToggle(inputEl, btnEl, label) {
  btnEl.addEventListener('click', () => {
    const hidden = inputEl.type === 'password';
    inputEl.type = hidden ? 'text' : 'password';
    btnEl.textContent = hidden ? 'Hide' : 'Show';
    btnEl.setAttribute('aria-label', (hidden ? 'Hide ' : 'Show ') + label);
  });
}

bindSecretToggle(apiTokenEl, toggleTokenBtn, 'token');
bindSecretToggle(editPassEl, togglePassBtn, 'password');

form.addEventListener('submit', e => {
  e.preventDefault();
  const apiUrl = apiUrlEl.value.trim();
  const token = apiTokenEl.value.trim();
  const editPass = editPassEl.value.trim();

  if (!apiUrl) {
    setSettingsStatus('Please enter the API URL.', 'err');
    apiUrlEl.focus();
    return;
  }
  if (!isValidHttpUrl(apiUrl)) {
    setSettingsStatus('Enter a valid http:// or https:// URL.', 'err');
    apiUrlEl.focus();
    return;
  }

  try {
    localStorage.setItem(STORAGE_KEYS.apiUrl, apiUrl);
    localStorage.setItem(STORAGE_KEYS.token, token);
    if (editPass) {
      localStorage.setItem(STORAGE_KEYS.editPass, editPass);
    } else {
      localStorage.removeItem(STORAGE_KEYS.editPass);
    }
    apiUrlEl.value = apiUrl;
    apiTokenEl.value = token;
    editPassEl.value = editPass;
    setSettingsStatus('සැකසුම් සුරකින ලදී ✔  Settings saved in this browser.', 'ok');
  } catch (err) {
    setSettingsStatus('Could not save settings to browser storage.', 'err');
  }
});

testBtn.addEventListener('click', async () => {
  const apiUrl = apiUrlEl.value.trim();
  const token = apiTokenEl.value.trim();
  const editPass = editPassEl.value.trim();

  if (!apiUrl || !isValidHttpUrl(apiUrl)) {
    setSettingsStatus('Enter a valid API URL before testing.', 'err');
    apiUrlEl.focus();
    return;
  }

  testBtn.disabled = true;
  testBtn.innerHTML = '<span class="spinner"></span>Testing…';
  setSettingsStatus('');

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(apiUrl + '?token=' + encodeURIComponent(token), { signal: ctrl.signal });
    const out = await res.json();
    if (!out.ok) {
      setSettingsStatus('Server rejected request: ' + (out.error || 'unknown error'), 'err');
      return;
    }

    if (editPass) {
      const listRes = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ token, action: 'list', pass: editPass }),
        signal: ctrl.signal
      });
      const listOut = await listRes.json();
      if (!listOut.ok) {
        setSettingsStatus('Token OK, but search password failed: ' + (listOut.error || 'unknown error'), 'err');
        return;
      }
      const count = Array.isArray(listOut.records) ? listOut.records.length : 0;
      setSettingsStatus('සම්බන්ධතාවය සාර්ථකයි ✔  Connection & password OK (' + count + ' records).', 'ok');
      return;
    }

    setSettingsStatus('සම්බන්ධතාවය සාර්ථකයි ✔  Connection OK.', 'ok');
  } catch (err) {
    setSettingsStatus(err.name === 'AbortError'
      ? 'Connection test timed out.'
      : 'Could not reach the API URL. Check URL and deployment access.', 'err');
  } finally {
    clearTimeout(timer);
    testBtn.disabled = false;
    testBtn.textContent = 'Test connection';
  }
});

clearSettingsBtn.addEventListener('click', () => {
  const hasAny = apiUrlEl.value.trim() || apiTokenEl.value.trim() || editPassEl.value.trim();
  if (hasAny && !confirm('Clear saved API URL, token, and password from this browser?')) return;

  try {
    localStorage.removeItem(STORAGE_KEYS.apiUrl);
    localStorage.removeItem(STORAGE_KEYS.token);
    localStorage.removeItem(STORAGE_KEYS.editPass);
  } catch (e) { /* ignore storage errors */ }
  apiUrlEl.value = '';
  apiTokenEl.value = '';
  editPassEl.value = '';
  setSettingsStatus('Saved settings cleared.', '');
});

loadSettings();
