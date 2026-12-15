/* ===== Settings stored locally in browser (never committed to GitHub) ===== */
const STORAGE_KEYS = {
  apiUrl: 'landdata_api_url',
  token: 'landdata_token',
  editPass: 'landdata_edit_pass',
  localRecords: 'landdata_local_records'
};

function getConfig() {
  try {
    return {
      apiUrl: (localStorage.getItem(STORAGE_KEYS.apiUrl) || '').trim(),
      token: (localStorage.getItem(STORAGE_KEYS.token) || '').trim(),
      editPass: (localStorage.getItem(STORAGE_KEYS.editPass) || '').trim()
    };
  } catch (e) {
    return { apiUrl: '', token: '', editPass: '' };
  }
}

function loadLocalRecords() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.localRecords);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

function saveLocalRecords(list) {
  try {
    localStorage.setItem(STORAGE_KEYS.localRecords, JSON.stringify(list.slice(-500)));
  } catch (e) { /* ignore storage quota errors */ }
}

const FIELDS = [
  { key: 'අනු අංකය', group: 'g1', placeholder: 'ස්වයංක්‍රීය', readOnly: true },
  { key: 'මු.පි.', group: 'g1' },
  { key: 'කැබලි අංකය', group: 'g1' },
  { key: 'මුල් හිමිකම් පාන්නා', group: 'g2' },
  { key: 'වර්තමාන හිමිකම් කියන්නා', group: 'g2' },
  { key: '9 වගන්තිය හිමිකම් පරීක්ෂණ', group: 'g3', textarea: true },
  { key: 'ජංගම සේවයට', group: 'g3', textarea: true },
  { key: 'ලබාදුන් ලේඛන', group: 'g3', textarea: true, full: true }
];
const FIXED = FIELDS.map(f => f.key);

const $ = id => document.getElementById(id);
const extras = $('extras'), chipsBox = $('chips'), chipsWrap = $('chipsWrap');
const datalist = $('cols'), emptyNote = $('emptyNote');
const statusEl = $('status'), submitBtn = $('submitBtn');
const searchFieldEl = $('searchField'), searchQueryEl = $('searchQuery');
const searchPassEl = $('searchPass');
const searchBtn = $('searchBtn'), searchClearBtn = $('searchClearBtn');
const searchStatusEl = $('searchStatus'), searchResultsEl = $('searchResults');
const configNoticeEl = $('configNotice');
let extraColumns = [];
let cachedRecords = null;
const sessionRecords = loadLocalRecords();
let statusTimer;

/* ---------- build fixed fields ---------- */
const inputs = [];
FIELDS.forEach((f, i) => {
  const wrap = document.createElement('div');
  wrap.className = 'field' + (f.full ? ' full' : '');
  const id = 'fld' + i;
  const label = document.createElement('label');
  label.htmlFor = id;
  label.textContent = f.key;
  const el = document.createElement(f.textarea ? 'textarea' : 'input');
  if (!f.textarea) el.type = 'text';
  el.id = id;
  el.dataset.key = f.key;
  if (f.placeholder) el.placeholder = f.placeholder;
  if (f.readOnly) {
    el.readOnly = true;
    el.setAttribute('aria-readonly', 'true');
  }
  wrap.append(label, el);
  $(f.group).appendChild(wrap);
  inputs.push(el);
});

/* ---------- status helper ---------- */
function setStatus(msg, type, autoClear) {
  clearTimeout(statusTimer);
  statusEl.textContent = msg;
  statusEl.className = 'status' + (type ? ' ' + type : '');
  if (autoClear) statusTimer = setTimeout(() => setStatus(''), autoClear);
}

/* ---------- extra columns ---------- */
function usedNames() {
  return [...extras.querySelectorAll('.k')].map(i => i.value.trim().toLowerCase());
}

function refreshEmptyNote() {
  emptyNote.style.display = extras.children.length ? 'none' : 'block';
}

function renderChips() {
  const used = usedNames();
  chipsBox.innerHTML = '';
  datalist.innerHTML = '';
  extraColumns.forEach(name => {
    const o = document.createElement('option');
    o.value = name;
    datalist.appendChild(o);

    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.textContent = name;
    b.disabled = used.includes(name.toLowerCase());
    b.onclick = () => addRow(name);
    chipsBox.appendChild(b);
  });
  chipsWrap.classList.toggle('show', extraColumns.length > 0);
}

function addRow(name) {
  name = name || '';
  const row = document.createElement('div');
  row.className = 'extra';
  row.innerHTML =
    '<input type="text" class="k" list="cols" placeholder="තීරුවේ නම (Column name)" aria-label="Column name">' +
    '<input type="text" class="v" placeholder="අගය (Value)" aria-label="Value">' +
    '<button type="button" class="rm" title="Remove" aria-label="Remove field">×</button>';
  const k = row.querySelector('.k');
  k.value = name;
  k.addEventListener('input', renderChips);
  row.querySelector('.rm').onclick = () => { row.remove(); renderChips(); refreshEmptyNote(); };
  extras.appendChild(row);
  refreshEmptyNote();
  renderChips();
  (name ? row.querySelector('.v') : k).focus();
}

function buildApiUrl(baseUrl, params) {
  const sep = baseUrl.includes('?') ? '&' : '?';
  const qs = Object.entries(params)
    .map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(v))
    .join('&');
  return baseUrl + sep + qs;
}

async function loadExtraColumns() {
  const { apiUrl, token } = getConfig();
  if (!apiUrl) return;
  try {
    const res = await fetch(buildApiUrl(apiUrl, { token }));
    const out = await res.json();
    if (out.ok) {
      extraColumns = out.extraColumns || [];
      const recs = extractRecordsFromResponse(out);
      if (recs !== null) cachedRecords = recs;
      renderChips();
      renderSearchFields();
    }
  } catch (e) { /* the form still works without suggestions */ }
}

$('addField').onclick = () => addRow('');

/* ---------- clear ---------- */
function clearForm() {
  $('f').reset();
  extras.innerHTML = '';
  refreshEmptyNote();
  renderChips();
}
$('clearBtn').onclick = () => {
  const hasData = inputs.some(i => i.value.trim()) || extras.children.length;
  if (!hasData || confirm('Clear everything you typed?')) { clearForm(); setStatus(''); }
};

/* ---------- submit ---------- */
$('f').addEventListener('submit', async (e) => {
  e.preventDefault();

  const data = {};
  inputs.forEach(i => { data[i.dataset.key] = i.value.trim(); });

  // extra fields
  const seen = new Set();
  for (const row of extras.querySelectorAll('.extra')) {
    const k = row.querySelector('.k').value.trim();
    const v = row.querySelector('.v').value.trim();
    if (!k && !v) continue;
    if (!k) { setStatus('Enter a column name for the extra field.', 'err'); row.querySelector('.k').focus(); return; }
    if (FIXED.includes(k)) { setStatus('"' + k + '" is already a field above.', 'err'); row.querySelector('.k').focus(); return; }
    if (seen.has(k.toLowerCase())) { setStatus('"' + k + '" is added twice.', 'err'); return; }
    seen.add(k.toLowerCase());
    data[k] = v;
  }

  // need at least one real value (the serial number alone doesn't count)
  const hasValue = Object.keys(data).some(k => k !== FIXED[0] && data[k]);
  if (!hasValue) { setStatus('Fill in at least one field before saving.', 'err', 4000); inputs[1].focus(); return; }

  const { apiUrl, token } = getConfig();
  if (!apiUrl) {
    setStatus('API URL is not configured. Please set it in Settings.', 'err');
    return;
  }

  submitBtn.disabled = true;
  submitBtn.innerHTML = '<span class="spinner"></span>Saving…';
  setStatus('');

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25000);
  try {
    const res = await fetch(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ token, hp: $('hp').value, data }),
      signal: ctrl.signal
    });
    const out = await res.json();
    if (out.ok) {
      const saved = { ...data };
      const returnedSerial = out.serial ?? out.serialNo ?? out.id ?? out[FIXED[0]] ?? (out.record && out.record[FIXED[0]]);
      if (!saved[FIXED[0]] && returnedSerial != null && String(returnedSerial).trim()) {
        saved[FIXED[0]] = String(returnedSerial).trim();
      }
      sessionRecords.push(saved);
      saveLocalRecords(sessionRecords);
      cachedRecords = null;
      clearForm();
      setStatus('සාර්ථකව සුරකින ලදී ✔  Saved', 'ok', 5000);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      renderSearchFields();
      loadExtraColumns();
    } else {
      setStatus('Could not save: ' + (out.error || 'unknown error'), 'err');
    }
  } catch (err) {
    setStatus(err.name === 'AbortError'
      ? 'The server took too long. Check the sheet before trying again.'
      : 'Network error. Check your connection and try again.', 'err');
  } finally {
    clearTimeout(timer);
    submitBtn.disabled = false;
    submitBtn.textContent = 'Save record';
  }
});

/* ---------- search ---------- */
function setSearchStatus(msg, type) {
  searchStatusEl.textContent = msg;
  searchStatusEl.className = 'status search-status' + (type ? ' ' + type : '');
}

const recordRowMap = new WeakMap();

function rowArrayToRecord(headers, values, rowNumber) {
  const obj = {};
  let hasAny = false;
  headers.forEach((h, idx) => {
    const key = String(h ?? '').trim();
    if (!key) return;
    const val = values[idx] == null ? '' : String(values[idx]);
    if (val.trim()) hasAny = true;
    obj[key] = val;
  });
  if (!hasAny) return null;
  if (rowNumber != null) recordRowMap.set(obj, rowNumber);
  return obj;
}

function normalizeRecords(raw, headers) {
  if (!Array.isArray(raw)) return [];
  if (raw.length > 0 && Array.isArray(raw[0])) {
    const cols = raw[0].map(h => String(h ?? '').trim());
    const rows = [];
    for (let i = 1; i < raw.length; i++) {
      if (!Array.isArray(raw[i])) continue;
      const obj = rowArrayToRecord(cols, raw[i], i + 1);
      if (obj) rows.push(obj);
    }
    return rows;
  }
  const cols = Array.isArray(headers) ? headers.map(h => String(h ?? '').trim()) : null;
  return raw
    .filter(item => item && typeof item === 'object')
    .map(item => {
      if (Array.isArray(item.v) && cols) {
        return rowArrayToRecord(cols, item.v, item.r);
      }
      const inner = item.data ?? item.fields ?? item.record;
      return inner && typeof inner === 'object' && !Array.isArray(inner) ? inner : item;
    })
    .filter(Boolean);
}

function extractRecordsFromResponse(out) {
  if (Array.isArray(out)) return normalizeRecords(out);
  if (!out || typeof out !== 'object') return null;
  const headers = Array.isArray(out.headers) ? out.headers : null;
  const nested = out.data && typeof out.data === 'object' && !Array.isArray(out.data)
    ? [out.data.records, out.data.rows, out.data.results, out.data.items, out.data.values]
    : [];
  const candidates = [
    out.records, out.rows, out.results, out.items, out.values, out.list, out.data,
    ...nested
  ];
  const found = candidates.find(Array.isArray);
  return found ? normalizeRecords(found, headers) : null;
}

function getAllSearchFieldNames() {
  const seen = new Set();
  const names = [];
  const add = name => {
    const clean = String(name || '').trim();
    const key = clean.toLowerCase();
    if (!clean || seen.has(key)) return;
    seen.add(key);
    names.push(clean);
  };
  FIXED.forEach(add);
  extraColumns.forEach(add);
  (cachedRecords || sessionRecords).forEach(rec => Object.keys(rec).forEach(add));
  return names;
}

function renderSearchFields() {
  const prev = searchFieldEl.value;
  searchFieldEl.innerHTML = '';
  const allOpt = document.createElement('option');
  allOpt.value = '';
  allOpt.textContent = 'සියලුම තීරු (All fields)';
  searchFieldEl.appendChild(allOpt);

  getAllSearchFieldNames().forEach(name => {
    const opt = document.createElement('option');
    opt.value = name;
    opt.textContent = name;
    searchFieldEl.appendChild(opt);
  });

  if ([...searchFieldEl.options].some(o => o.value === prev)) {
    searchFieldEl.value = prev;
  }
}

function getFieldValue(record, field) {
  if (Object.prototype.hasOwnProperty.call(record, field)) return record[field];
  const target = field.trim().toLowerCase();
  const matchKey = Object.keys(record).find(k => k.trim().toLowerCase() === target);
  return matchKey !== undefined ? record[matchKey] : '';
}

function filterRecords(records, query, field) {
  const q = String(query || '').trim().toLowerCase();
  const targetField = String(field || '').trim();
  if (!q && !targetField) return records.slice();

  return records.filter(rec => {
    if (targetField) {
      const val = String(getFieldValue(rec, targetField) ?? '');
      return q ? val.toLowerCase().includes(q) : val.trim() !== '';
    }
    return Object.values(rec).some(val => String(val ?? '').toLowerCase().includes(q));
  });
}

function renderSearchResults(matches) {
  searchResultsEl.innerHTML = '';
  matches.forEach(rec => {
    const item = document.createElement('article');
    item.className = 'result-item';
    const grid = document.createElement('div');
    grid.className = 'result-grid';

    const orderedKeys = [];
    const seen = new Set();
    const pushKey = k => {
      const low = k.trim().toLowerCase();
      if (seen.has(low)) return;
      seen.add(low);
      orderedKeys.push(k);
    };
    FIXED.forEach(k => {
      if (Object.keys(rec).some(rk => rk.trim().toLowerCase() === k.toLowerCase())) pushKey(k);
    });
    Object.keys(rec).forEach(pushKey);

    orderedKeys.forEach(key => {
      const rawVal = getFieldValue(rec, key);
      const val = rawVal == null ? '' : String(rawVal).trim();
      if (!val) return;
      const pair = document.createElement('div');
      pair.className = 'result-pair';
      const kEl = document.createElement('div');
      kEl.className = 'result-key';
      kEl.textContent = key;
      const vEl = document.createElement('div');
      vEl.className = 'result-val';
      vEl.textContent = val;
      pair.append(kEl, vEl);
      grid.appendChild(pair);
    });

    if (grid.children.length) {
      item.appendChild(grid);
      searchResultsEl.appendChild(item);
    }
  });
}

async function searchRecords(query = searchQueryEl.value, field = searchFieldEl.value, passOverride) {
  const { apiUrl, token, editPass } = getConfig();
  const pass = String(passOverride ?? (searchPassEl ? searchPassEl.value : '') ?? '').trim() || editPass;

  if (apiUrl && !pass) {
    searchResultsEl.innerHTML = '';
    setSearchStatus('මුරපදය ඇතුළත් කරන්න (Enter the search password or save it in Settings).', 'err');
    if (searchPassEl) searchPassEl.focus();
    return [];
  }

  searchBtn.disabled = true;
  searchBtn.innerHTML = '<span class="spinner"></span>Searching…';
  setSearchStatus('');

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25000);
  try {
    let source = null;
    if (apiUrl) {
      const res = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ token, action: 'list', pass }),
        signal: ctrl.signal
      });
      const out = await res.json();
      if (!out.ok) {
        searchResultsEl.innerHTML = '';
        if (out.error === 'wrong password') {
          setSearchStatus('වැරදි මුරපදයකි (Wrong password). Check password or Settings.', 'err');
          if (searchPassEl) searchPassEl.focus();
        } else {
          setSearchStatus('Search failed: ' + (out.error || 'unknown error'), 'err');
        }
        return [];
      }
      if (Array.isArray(out.headers)) {
        extraColumns = out.headers
          .map(h => String(h ?? '').trim())
          .filter(h => h && !FIXED.includes(h));
        renderChips();
      } else if (Array.isArray(out.extraColumns)) {
        extraColumns = out.extraColumns;
        renderChips();
      }
      const serverRecords = extractRecordsFromResponse(out);
      if (serverRecords !== null) {
        cachedRecords = serverRecords;
        source = serverRecords;
      }
    }

    if (source === null) {
      source = cachedRecords !== null ? cachedRecords : sessionRecords;
    }

    renderSearchFields();
    const matches = filterRecords(source, query, field);
    renderSearchResults(matches);

    if (!apiUrl && source.length === 0) {
      setSearchStatus('Configure API URL in Settings first, or save a record in this session.');
    } else if (matches.length === 0) {
      setSearchStatus('වාර්තා හමු නොවීය (No matching records found).');
    } else {
      setSearchStatus('වාර්තා ' + matches.length + 'ක් හමු විය (' + matches.length + ' found).', 'ok');
    }
    return matches;
  } catch (err) {
    if (cachedRecords !== null) {
      const matches = filterRecords(cachedRecords, query, field);
      renderSearchResults(matches);
      setSearchStatus('Offline search: ' + matches.length + ' found.', matches.length ? 'ok' : '');
      return matches;
    }
    searchResultsEl.innerHTML = '';
    setSearchStatus(err.name === 'AbortError'
      ? 'The server took too long while searching.'
      : 'Could not search records. Check your connection and API settings.', 'err');
    return [];
  } finally {
    clearTimeout(timer);
    searchBtn.disabled = false;
    searchBtn.textContent = 'Search';
  }
}

searchBtn.onclick = () => searchRecords();
searchQueryEl.addEventListener('keydown', e => {
  if (e.key === 'Enter') {
    e.preventDefault();
    searchRecords();
  }
});
if (searchPassEl) {
  searchPassEl.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      searchRecords();
    }
  });
}
searchClearBtn.onclick = () => {
  searchFieldEl.value = '';
  searchQueryEl.value = '';
  setSearchStatus('');
  searchResultsEl.innerHTML = '';
};

function syncConfigNotice() {
  const { apiUrl, editPass } = getConfig();
  if (configNoticeEl) configNoticeEl.hidden = Boolean(apiUrl);
  if (searchPassEl && editPass && !searchPassEl.value) {
    searchPassEl.value = editPass;
  }
}

window.addEventListener('storage', e => {
  if (e.key === STORAGE_KEYS.apiUrl || e.key === STORAGE_KEYS.token || e.key === STORAGE_KEYS.editPass) {
    if (e.key === STORAGE_KEYS.editPass && searchPassEl) {
      searchPassEl.value = getConfig().editPass;
    }
    syncConfigNotice();
    loadExtraColumns();
  }
});

window.addEventListener('focus', () => {
  syncConfigNotice();
});

refreshEmptyNote();
syncConfigNotice();
renderSearchFields();
loadExtraColumns();
