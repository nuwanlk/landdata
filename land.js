/* ===== Settings stored locally in browser (never committed to GitHub) ===== */
const STORAGE_KEYS = {
  apiUrl: 'landdata_api_url',
  token: 'landdata_token',
  localRecords: 'landdata_local_records'
};

function getConfig() {
  try {
    return {
      apiUrl: (localStorage.getItem(STORAGE_KEYS.apiUrl) || '').trim(),
      token: (localStorage.getItem(STORAGE_KEYS.token) || '').trim()
    };
  } catch (e) {
    return { apiUrl: '', token: '' };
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
  { key: 'පිඹුරු අංකය', group: 'g1' },
  { key: 'කැබලි අංකය', group: 'g1' },
  { key: 'ප්‍රමාණය', group: 'g1' },
  { key: 'මුල් හිමිකම් පාන්නා', group: 'g2' },
  { key: 'වර්තමාන හිමිකම් කියන්නා', group: 'g2' },
  { key: '9 වගන්තිය හිමිකම් පරීක්ෂණ', label: '9 වගන්තිය හිමිකම් පරීක්ෂණයට පැමිණියා', group: 'g3', options: ['ඔව්', 'නැත'] },
  { key: 'ජංගම සේවයට', label: 'ජංගම සේවයට පැමිණියා', group: 'g3', options: ['ඔව්', 'නැත'] },
  { key: 'ලබාදුන් ලේඛන', group: 'g3', textarea: true, full: true }
];
const FIXED = FIELDS.map(f => f.key);

const $ = id => document.getElementById(id);
const formEl = $('f'), addFieldBtn = $('addField'), clearBtn = $('clearBtn');
const extras = $('extras'), chipsBox = $('chips'), chipsWrap = $('chipsWrap');
const datalist = $('cols'), emptyNote = $('emptyNote');
const statusEl = $('status'), submitBtn = $('submitBtn');
const searchFieldEl = $('searchField'), searchQueryEl = $('searchQuery');
const searchBtn = $('searchBtn'), searchClearBtn = $('searchClearBtn');
const searchStatusEl = $('searchStatus'), searchResultsEl = $('searchResults');
const configNoticeEl = $('configNotice');
let extraColumns = [];
let cachedRecords = null;
const sessionRecords = loadLocalRecords();
let statusTimer;

/* ---------- radio group helper ---------- */
function createRadioGroup(name, options, selectedValue) {
  const group = document.createElement('div');
  group.className = 'radio-group';
  group.setAttribute('role', 'radiogroup');
  const radios = [];
  options.forEach(opt => {
    const lbl = document.createElement('label');
    lbl.className = 'radio-option';
    const r = document.createElement('input');
    r.type = 'radio';
    r.name = name;
    r.value = opt;
    if (selectedValue === opt) r.checked = true;
    const span = document.createElement('span');
    span.textContent = opt;
    lbl.append(r, span);
    group.appendChild(lbl);
    radios.push(r);
  });
  return {
    group,
    getValue: () => {
      const checked = radios.find(r => r.checked);
      return checked ? checked.value : '';
    },
    focus: () => {
      if (radios[0]) radios[0].focus();
    }
  };
}

/* ---------- build fixed fields ---------- */
const inputs = [];
if (formEl) {
  FIELDS.forEach((f, i) => {
    const groupEl = $(f.group);
    if (!groupEl) return;
    const wrap = document.createElement('div');
    wrap.className = 'field' + (f.full ? ' full' : '');
    const id = 'fld' + i;
    const label = document.createElement('label');
    label.textContent = f.label || f.key;

    if (Array.isArray(f.options)) {
      const rg = createRadioGroup(id, f.options, '');
      wrap.append(label, rg.group);
      groupEl.appendChild(wrap);
      inputs.push({ key: f.key, readOnly: false, getValue: rg.getValue, focus: rg.focus });
    } else {
      label.htmlFor = id;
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
      groupEl.appendChild(wrap);
      inputs.push({ key: f.key, readOnly: Boolean(f.readOnly), getValue: () => el.value.trim(), focus: () => el.focus() });
    }
  });
}

/* ---------- status helper ---------- */
function setStatus(msg, type, autoClear) {
  if (!statusEl) return;
  clearTimeout(statusTimer);
  statusEl.textContent = msg;
  statusEl.className = 'status' + (type ? ' ' + type : '');
  if (autoClear) statusTimer = setTimeout(() => setStatus(''), autoClear);
}

/* ---------- extra columns ---------- */
function usedNames() {
  if (!extras) return [];
  return [...extras.querySelectorAll('.k')].map(i => i.value.trim().toLowerCase());
}

function refreshEmptyNote() {
  if (!emptyNote || !extras) return;
  emptyNote.style.display = extras.children.length ? 'none' : 'block';
}

function renderChips() {
  if (!chipsBox || !datalist || !chipsWrap) return;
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
  if (!extras) return;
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

if (addFieldBtn) addFieldBtn.onclick = () => addRow('');

/* ---------- clear ---------- */
function clearForm() {
  if (!formEl) return;
  formEl.reset();
  if (extras) extras.innerHTML = '';
  refreshEmptyNote();
  renderChips();
}
if (clearBtn) {
  clearBtn.onclick = () => {
    const hasData = inputs.some(i => i.getValue()) || (extras && extras.children.length);
    if (!hasData || confirm('Clear everything you typed?')) { clearForm(); setStatus(''); }
  };
}

/* ---------- submit ---------- */
  if (formEl) {
    formEl.addEventListener('submit', async (e) => {
      e.preventDefault();

      const data = {};
      inputs.forEach(i => { data[i.key] = i.getValue(); });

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
}

/* ---------- search ---------- */
function setSearchStatus(msg, type) {
  if (!searchStatusEl) return;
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
  if (!searchFieldEl) return;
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

function getRecordDisplayKeys(rec, includeEmpty) {
  const orderedKeys = [];
  const seen = new Set();
  const pushKey = k => {
    const clean = String(k || '').trim();
    const low = clean.toLowerCase();
    if (!clean || seen.has(low)) return;
    seen.add(low);
    orderedKeys.push(clean);
  };
  FIXED.forEach(k => {
    if (includeEmpty || Object.keys(rec).some(rk => rk.trim().toLowerCase() === k.toLowerCase())) {
      pushKey(k);
    }
  });
  if (includeEmpty) extraColumns.forEach(pushKey);
  Object.keys(rec).forEach(pushKey);
  return orderedKeys;
}

function replaceStoredRecord(oldRec, newRec) {
  if (Array.isArray(cachedRecords)) {
    const idx = cachedRecords.indexOf(oldRec);
    if (idx > -1) cachedRecords[idx] = newRec;
  }
  const sIdx = sessionRecords.indexOf(oldRec);
  if (sIdx > -1) {
    sessionRecords[sIdx] = newRec;
    saveLocalRecords(sessionRecords);
  }
}

async function saveRecordEdit(item, rec, fieldInputs, saveBtn, cancelBtn, editStatusEl) {
  const changes = {};
  const expected = {};
  fieldInputs.forEach(({ key, readOnly, getValue, origRaw }) => {
    if (readOnly) return;
    const nextVal = getValue();
    if (nextVal !== origRaw.trim()) {
      changes[key] = nextVal;
      expected[key] = origRaw;
    }
  });

  if (Object.keys(changes).length === 0) {
    editStatusEl.textContent = 'වෙනසක් සිදු කර නැත (No changes made).';
    editStatusEl.className = 'status edit-status';
    return;
  }

  const { apiUrl, token } = getConfig();
  if (!apiUrl) {
    const updated = { ...rec, ...changes };
    replaceStoredRecord(rec, updated);
    renderResultView(item, updated, 'සාර්ථකව යාවත්කාලීන කරන ලදී ✔  Updated locally');
    return;
  }

  const row = recordRowMap.get(rec);
  if (!(row >= 2)) {
    editStatusEl.textContent = 'Row reference missing. Please click Search again.';
    editStatusEl.className = 'status edit-status err';
    return;
  }

  saveBtn.disabled = true;
  cancelBtn.disabled = true;
  saveBtn.innerHTML = '<span class="spinner"></span>Saving…';
  editStatusEl.textContent = '';
  editStatusEl.className = 'status edit-status';

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25000);
  try {
    const res = await fetch(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ token, action: 'update', row, expected, changes }),
      signal: ctrl.signal
    });
    const out = await res.json();
    if (!out.ok) {
      if (out.error === 'wrong password') {
        editStatusEl.textContent = 'Apps Script updateRecord_() still checks EDIT_PASSWORD. Remove passOk_() in updateRecord_() and redeploy.';
      } else {
        editStatusEl.textContent = 'Could not update: ' + (out.error || 'unknown error');
      }
      editStatusEl.className = 'status edit-status err';
      return;
    }

    let updatedRec = null;
    if (Array.isArray(out.headers)) {
      extraColumns = out.headers
        .map(h => String(h ?? '').trim())
        .filter(h => h && !FIXED.includes(h));
      renderChips();
      if (out.record && Array.isArray(out.record.v)) {
        updatedRec = rowArrayToRecord(out.headers, out.record.v, out.record.r);
      }
    }
    if (!updatedRec) {
      updatedRec = { ...rec, ...changes };
      recordRowMap.set(updatedRec, row);
    }

    replaceStoredRecord(rec, updatedRec);
    renderSearchFields();
    renderResultView(item, updatedRec, 'සාර්ථකව යාවත්කාලීන කරන ලදී ✔  Updated');
  } catch (err) {
    editStatusEl.textContent = err.name === 'AbortError'
      ? 'The server took too long while updating.'
      : 'Network error while updating. Please try again.';
    editStatusEl.className = 'status edit-status err';
  } finally {
    clearTimeout(timer);
    if (saveBtn.isConnected) {
      saveBtn.disabled = false;
      cancelBtn.disabled = false;
      saveBtn.textContent = 'Save changes';
    }
  }
}

function enterEditMode(item, rec) {
  item.innerHTML = '';
  const head = document.createElement('div');
  head.className = 'result-head';
  const meta = document.createElement('div');
  meta.className = 'result-meta';
  const serial = String(getFieldValue(rec, FIXED[0]) ?? '').trim();
  const rowNum = recordRowMap.get(rec);
  meta.textContent = 'Editing' + (serial ? ' #' + serial : '') + (rowNum ? ' (Row ' + rowNum + ')' : '');
  head.appendChild(meta);

  const editGrid = document.createElement('div');
  editGrid.className = 'edit-grid';

  const fieldInputs = [];
  const keys = getRecordDisplayKeys(rec, true);
  keys.forEach((key, idx) => {
    const fieldDef = FIELDS.find(f => f.key === key);
    const origRaw = String(getFieldValue(rec, key) ?? '');
    const isTextarea = (fieldDef && fieldDef.textarea) || origRaw.includes('\n');
    const isReadOnly = Boolean(fieldDef && fieldDef.readOnly);

    const wrap = document.createElement('div');
    wrap.className = 'field' + ((fieldDef && fieldDef.full) ? ' full' : '');
    const lbl = document.createElement('label');
    const inputId = 'edit-' + (rowNum || 'r') + '-' + idx + '-' + Math.random().toString(36).slice(2, 6);
    lbl.textContent = (fieldDef && fieldDef.label) || key;

    if (fieldDef && Array.isArray(fieldDef.options)) {
      const rg = createRadioGroup(inputId, fieldDef.options, origRaw.trim());
      wrap.append(lbl, rg.group);
      editGrid.appendChild(wrap);
      fieldInputs.push({ key, readOnly: false, getValue: rg.getValue, focus: rg.focus, origRaw });
    } else {
      lbl.htmlFor = inputId;
      const el = document.createElement(isTextarea ? 'textarea' : 'input');
      if (!isTextarea) el.type = 'text';
      el.id = inputId;
      el.value = origRaw;
      if (isReadOnly) {
        el.readOnly = true;
        el.setAttribute('aria-readonly', 'true');
      }

      wrap.append(lbl, el);
      editGrid.appendChild(wrap);
      fieldInputs.push({ key, readOnly: isReadOnly, getValue: () => el.value.trim(), focus: () => el.focus(), origRaw });
    }
  });

  const actions = document.createElement('div');
  actions.className = 'edit-actions';

  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.className = 'btn primary btn-sm';
  saveBtn.textContent = 'Save changes';

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'btn clear btn-sm';
  cancelBtn.textContent = 'Cancel';

  actions.append(saveBtn, cancelBtn);

  const editStatusEl = document.createElement('div');
  editStatusEl.className = 'status edit-status';
  editStatusEl.setAttribute('role', 'status');
  editStatusEl.setAttribute('aria-live', 'polite');

  saveBtn.onclick = () => saveRecordEdit(item, rec, fieldInputs, saveBtn, cancelBtn, editStatusEl);
  cancelBtn.onclick = () => renderResultView(item, rec);

  item.append(head, editGrid, actions, editStatusEl);
  const firstEditable = fieldInputs.find(f => !f.readOnly);
  if (firstEditable) firstEditable.focus();
}

function renderResultView(item, rec, noticeMsg) {
  item.innerHTML = '';

  const head = document.createElement('div');
  head.className = 'result-head';
  const meta = document.createElement('div');
  meta.className = 'result-meta';
  const serial = String(getFieldValue(rec, FIXED[0]) ?? '').trim();
  const rowNum = recordRowMap.get(rec);
  meta.textContent = (serial ? '#' + serial : 'Record') + (rowNum ? ' · Row ' + rowNum : '');

  const editBtn = document.createElement('button');
  editBtn.type = 'button';
  editBtn.className = 'btn clear btn-sm';
  editBtn.textContent = 'Edit';
  editBtn.onclick = () => enterEditMode(item, rec);

  head.append(meta, editBtn);

  const grid = document.createElement('div');
  grid.className = 'result-grid';

  getRecordDisplayKeys(rec, false).forEach(key => {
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

  item.append(head, grid);

  if (noticeMsg) {
    const msgEl = document.createElement('div');
    msgEl.className = 'status edit-status ok';
    msgEl.textContent = noticeMsg;
    item.appendChild(msgEl);
  }
}

function renderSearchResults(matches) {
  searchResultsEl.innerHTML = '';
  matches.forEach(rec => {
    const item = document.createElement('article');
    item.className = 'result-item';
    renderResultView(item, rec);
    if (item.querySelector('.result-grid').children.length) {
      searchResultsEl.appendChild(item);
    }
  });
}

async function searchRecords(query = searchQueryEl.value, field = searchFieldEl.value) {
  const { apiUrl, token } = getConfig();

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
        body: JSON.stringify({ token, action: 'list' }),
        signal: ctrl.signal
      });
      const out = await res.json();
      if (!out.ok) {
        searchResultsEl.innerHTML = '';
        if (out.error === 'wrong password') {
          setSearchStatus('Apps Script listRecords_() still requires EDIT_PASSWORD. Remove the passOk_() check in listRecords_() and redeploy.', 'err');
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

if (searchBtn && searchFieldEl && searchQueryEl && searchClearBtn) {
  searchBtn.onclick = () => searchRecords();
  searchQueryEl.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      searchRecords();
    }
  });
  searchClearBtn.onclick = () => {
    searchFieldEl.value = '';
    searchQueryEl.value = '';
    setSearchStatus('');
    if (searchResultsEl) searchResultsEl.innerHTML = '';
  };
}

function syncConfigNotice() {
  if (configNoticeEl) configNoticeEl.hidden = Boolean(getConfig().apiUrl);
}

window.addEventListener('storage', e => {
  if (e.key === STORAGE_KEYS.apiUrl || e.key === STORAGE_KEYS.token) {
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
