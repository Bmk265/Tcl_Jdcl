/* ==========================================================
   JOB CARDS MODULE — Independent Sandbox
   ========================================================== */
(function() {
"use strict";

const utils = window.TC_APP.utils || {};
const { parseCSV, decodeResponseTextSmart, fetchDirectFresh, cleanRefId, pickField, esc } = utils;
const normalizeColKey = utils.normalizeColKey || (k => String(k || '').toLowerCase().replace(/[^a-z0-9]/g, ''));

let JOB_DATA = [];
let JOB_LOAD_ERROR = '';

function getJobCardNo(r) {
  return cleanRefId(pickField(r, ['SO-ITEM', 'SO ITEM', 'SO/ItemNo', 'Job No', 'JOB NO', 'Job Number']));
}

function getJobCardOp(r) {
  return pickField(r, ['OPERATION DETAIL', 'OPERATION_DETAIL', 'Operation', 'OPERATION', 'OPERATION_JDM']);
}

async function loadJobDataFromCSV() {
  JOB_LOAD_ERROR = '';
  const sources = ['data.csv', 'ref.csv'];
  let loaded = false;
  let lastErr = '';

  for (const src of sources) {
    try {
      const res = await fetchDirectFresh(src);
      if (!res.ok) {
        lastErr = `HTTP ${res.status} loading ${src}`;
        continue;
      }
      const text = await decodeResponseTextSmart(res);
      if (!text || text.trim().startsWith('<!DOCTYPE') || text.trim().startsWith('<html')) {
        lastErr = `Invalid CSV content in ${src}`;
        continue;
      }
      JOB_DATA = parseCSV(text);
      buildJobIndex();
      loaded = true;
      if (JOB_DATA.length > 0 && allJobNos.length === 0) {
        const sampleCols = Object.keys(JOB_DATA[0]).slice(0, 4).join(', ');
        JOB_LOAD_ERROR = `Loaded ${JOB_DATA.length} rows from ${src}, but missing "SO-ITEM" column (Found: ${sampleCols})`;
      }
      break;
    } catch (err) {
      lastErr = `${src}: ${err.message || 'Network/File error'}`;
    }
  }

  if (!loaded) {
    console.warn('Could not load data.csv / ref.csv:', lastErr);
    JOB_LOAD_ERROR = `Unable to load data.csv or ref.csv (${lastErr}).`;
  }
}

/* --- JOB CARDS MODULE (SINGLE JOB + REQUIRED OPERATION SELECTION) --- */
const jobMap = new Map();
let allJobNos = [];
let selectedJobNo = '';

function buildJobIndex() {
  jobMap.clear();
  for (const r of JOB_DATA) {
    const j = getJobCardNo(r);
    if (!j) continue;
    if (!jobMap.has(j)) jobMap.set(j, []);
    jobMap.get(j).push(r);
  }
  allJobNos = [...jobMap.keys()].sort();
}

const jobInput = document.getElementById('jobInput'),
      suggestBox = document.getElementById('suggestBox'),
      opSelect = document.getElementById('opSelect'),
      jobGrid = document.getElementById('jobGrid'),
      jobResultTitle = document.getElementById('jobResultTitle'),
      jobResultCount = document.getElementById('jobResultCount');

function getFilteredJobRows(rows) {
  let filtered = rows;
  if (window.TC_APP.getAuth().role === 'Outer') {
    filtered = filtered.filter(r => {
      const op = getJobCardOp(r).toUpperCase();
      return op.includes('OUTER') || op.includes('BEDDING');
    });
  } else if (window.TC_APP.getAuth().role === 'Insulation') {
    filtered = filtered.filter(r => {
      const op = getJobCardOp(r).toUpperCase();
      return op.includes('INSULATION');
    });
  }
  return filtered;
}

function renderJobSuggestions(q) {
  if (JOB_DATA.length === 0) {
    const msg = JOB_LOAD_ERROR || 'Loading data.csv / ref.csv... Please wait or click Reload Latest.';
    suggestBox.innerHTML = `<div class="suggest-empty">${esc(msg)}</div>`;
    suggestBox.classList.add('open');
    return;
  }
  const query = cleanRefId(q).toLowerCase();
  if (!query) {
    suggestBox.classList.remove('open');
    return;
  }
  const matches = allJobNos.filter(j => j.toLowerCase().includes(query)).slice(0, 60);
  if (matches.length === 0) {
    suggestBox.innerHTML = `<div class="suggest-empty">No matching SO-ITEM / job found</div>`;
  } else {
    const hint = `<div class="suggest-hint">Select a Job Number</div>`;
    suggestBox.innerHTML = hint + matches.map(j => {
      const count = getFilteredJobRows(jobMap.get(j) || []).length;
      return `<div class="suggest-item" data-job="${esc(j)}"><span>${esc(j)}</span><span class="meta">${count} ops</span></div>`;
    }).join('');
  }
  suggestBox.classList.add('open');
}

function populateOpsForSelectedJob() {
  const prevVal = opSelect.value;
  if (!selectedJobNo || !jobMap.has(selectedJobNo)) {
    opSelect.innerHTML = '<option value="">— Select Job First —</option>';
    opSelect.disabled = true;
    return;
  }
  const rows = getFilteredJobRows(jobMap.get(selectedJobNo) || []);
  const ops = [...new Set(rows.map(r => getJobCardOp(r)).filter(Boolean))];
  if (ops.length === 0) {
    opSelect.innerHTML = '<option value="">— No Operations Available —</option>';
    opSelect.disabled = true;
    return;
  }
  opSelect.innerHTML = `<option value="">— Choose Operation (${ops.length}) —</option>` + ops.map(o => `<option value="${esc(o)}">${esc(o)}</option>`).join('');
  opSelect.disabled = false;
  if (prevVal && ops.includes(prevVal)) {
    opSelect.value = prevVal;
  } else if (ops.length === 1) {
    opSelect.value = ops[0];
  }
}

function selectSingleJob(jobNo, keepOp = false) {
  const cleanJob = cleanRefId(jobNo);
  if (!cleanJob || !jobMap.has(cleanJob)) return false;
  const isSameJob = selectedJobNo === cleanJob;
  selectedJobNo = cleanJob;
  jobInput.value = cleanJob;
  suggestBox.classList.remove('open');
  if (!keepOp || !isSameJob) {
    opSelect.value = '';
  }
  populateOpsForSelectedJob();
  renderJobResults();
  if (!opSelect.value && !opSelect.disabled) {
    opSelect.focus();
  }
  return true;
}

function getJobCardParams(r) {
  const pairs = [];
  const keyMap = new Map();
  Object.keys(r || {}).forEach(k => {
    keyMap.set(normalizeColKey(k), k);
  });

  for (let i = 1; i <= 50; i++) {
    const hKey = keyMap.get(`${i}h`);
    const dKey = keyMap.get(`${i}d`);
    const hVal = hKey ? String(r[hKey] ?? '').trim() : '';
    const dVal = dKey ? String(r[dKey] ?? '').trim() : '';
    if (hVal || dVal) {
      pairs.push({ heading: hVal || `Parameter ${i}`, value: dVal || '—' });
    }
  }
  return pairs;
}

function findMesBarcodeValue(r, side) {
  const aliases = side === 'TOP'
    ? ['MES TOP', 'MES_TOP', 'MES-TOP', 'MES TOP BARCODE', 'MES_TOP_BARCODE', 'TOP BARCODE', 'BARCODE TOP', 'MESTOP']
    : ['MES BOTTOM', 'MES_BOTTOM', 'MES-BOTTOM', 'MES BOTTOM BARCODE', 'MES_BOTTOM_BARCODE', 'BOTTOM BARCODE', 'BARCODE BOTTOM', 'MESBOTTOM'];

  const direct = pickField(r, aliases);
  if (direct) return direct;

  for (const key of Object.keys(r || {})) {
    const up = key.toUpperCase();
    if (up.includes('MES') && up.includes(side)) {
      const val = String(r[key] ?? '').trim();
      if (val) return val;
    }
  }
  return '';
}

function renderJobBarcodes(attempt = 0) {
  const svgs = document.querySelectorAll('.jc-barcode-svg[data-barcode]');
  if (!svgs.length) return;

  if (typeof JsBarcode === 'undefined') {
    if (attempt < 15) {
      setTimeout(() => renderJobBarcodes(attempt + 1), 250);
    }
    return;
  }

  svgs.forEach(svg => {
    const val = (svg.getAttribute('data-barcode') || '').trim();
    if (!val) return;
    try {
      JsBarcode(svg, val, {
        format: 'CODE128',
        width: 1.5,
        height: 36,
        displayValue: true,
        fontSize: 11,
        margin: 2,
        background: '#ffffff',
        lineColor: '#0f172a'
      });
    } catch (err) {
      console.warn('Barcode render error:', err);
    }
  });
}

function renderJobResults() {
  const opVal = opSelect.value;

  if (!selectedJobNo) {
    jobResultTitle.textContent = 'Select a Job Number and Operation';
    jobResultCount.textContent = '0 records';
    jobGrid.innerHTML = `<div class="empty"><div class="icon">🔎</div><p>Search and select a <b>Job Number (SO-ITEM)</b>, then choose an <b>Operation</b> to view the job card.</p></div>`;
    return;
  }

  if (!opVal) {
    jobResultTitle.innerHTML = `${esc(selectedJobNo)} · <span>Choose Operation</span>`;
    jobResultCount.textContent = '0 records';
    jobGrid.innerHTML = `<div class="empty"><div class="icon">⚙️</div><p>Job <b>${esc(selectedJobNo)}</b> selected. Please <b>choose an operation</b> from the dropdown above.</p></div>`;
    return;
  }

  const allRowsForJob = getFilteredJobRows(jobMap.get(selectedJobNo) || []);
  const rows = allRowsForJob.filter(r => getJobCardOp(r) === opVal);

  jobResultTitle.innerHTML = `${esc(selectedJobNo)} · <span>${esc(opVal)}</span>`;
  jobResultCount.textContent = `${rows.length} ${rows.length === 1 ? 'record' : 'records'}`;

  if (rows.length === 0) {
    jobGrid.innerHTML = `<div class="empty"><div class="icon">📭</div><p>No matching record found for <b>${esc(selectedJobNo)}</b> (${esc(opVal)}).</p></div>`;
    return;
  }

  jobGrid.innerHTML = rows.map(r => {
    const jNo = getJobCardNo(r);
    const opDetail = getJobCardOp(r) || '—';
    const customerName = pickField(r, ['CUSTOMER', 'Customer Name', 'Customer']) || '—';
    const materialDesc = pickField(r, ['SIZE', 'Cable Size', 'Material Description', 'Description']) || '—';
    const orderQty = pickField(r, ['QTY', 'Order Qty', 'Plan Qty', 'Quantity']) || '—';
    const currentOp = pickField(r, ['CURRENT OPERATION', 'CURRENT_OPERATION']) || opDetail;
    const nextOp = pickField(r, ['NEXT OPERATION', 'NEXT_OPERATION']) || '—';
    const mesTop = findMesBarcodeValue(r, 'TOP');
    const mesBottom = findMesBarcodeValue(r, 'BOTTOM');

    const paramRows = getJobCardParams(r);
    const paramHtml = paramRows.length > 0
      ? `<div class="jc-spec-table-wrap">
          <table class="jc-spec-table">
            <thead>
              <tr>
                <th>Process Details</th>
                <th>Specification Values</th>
              </tr>
            </thead>
            <tbody>
              ${paramRows.map(p => `
                <tr>
                  <td class="jc-param-h">${esc(p.heading)}</td>
                  <td class="jc-param-d">${esc(p.value)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>`
      : '';

    const hasBarcodes = Boolean(mesTop || mesBottom);
    const hasBothBarcodes = Boolean(mesTop && mesBottom);
    const barcodeFootHtml = hasBarcodes ? `
      <div class="jc-barcode-foot${hasBothBarcodes ? ' dual-mode' : ''}">
        ${mesTop ? `
          <div class="jc-barcode-box${hasBothBarcodes ? ' is-active' : ''}" data-side="TOP" role="${hasBothBarcodes ? 'button' : 'group'}" tabindex="${hasBothBarcodes ? '0' : '-1'}" aria-label="MES TOP Barcode">
            <span class="jc-barcode-lbl">MES TOP ${hasBothBarcodes ? '<span class="jc-scan-badge">READY TO SCAN</span>' : ''}</span>
            <div class="jc-barcode-stage">
              <svg class="jc-barcode-svg" data-barcode="${esc(mesTop)}"></svg>
              ${hasBothBarcodes ? `<div class="jc-barcode-mask"><span>Tap to Unmask &amp; Scan</span></div>` : ''}
            </div>
          </div>
        ` : ''}
        ${mesBottom ? `
          <div class="jc-barcode-box${hasBothBarcodes ? ' is-masked' : ''}" data-side="BOTTOM" role="${hasBothBarcodes ? 'button' : 'group'}" tabindex="${hasBothBarcodes ? '0' : '-1'}" aria-label="MES BOTTOM Barcode">
            <span class="jc-barcode-lbl">MES BOTTOM ${hasBothBarcodes ? '<span class="jc-scan-badge">READY TO SCAN</span>' : ''}</span>
            <div class="jc-barcode-stage">
              <svg class="jc-barcode-svg" data-barcode="${esc(mesBottom)}"></svg>
              ${hasBothBarcodes ? `<div class="jc-barcode-mask"><span>Tap to Unmask &amp; Scan</span></div>` : ''}
            </div>
          </div>
        ` : ''}
      </div>
    ` : '';

    return `<div class="card">
      <div class="card-head">
        <h3><span class="bullet"></span>${esc(jNo)}</h3>
        <span class="op-tag">${esc(opDetail)}</span>
      </div>
      <div class="jc-meta-header">
        <div class="jc-meta-box">
          <div class="lbl">Customer Name</div>
          <div class="val">${esc(customerName)}</div>
        </div>
        <div class="jc-meta-box">
          <div class="lbl">Material Description</div>
          <div class="val">${esc(materialDesc)}</div>
        </div>
        <div class="jc-meta-box qty">
          <div class="lbl">Order Qty</div>
          <div class="val">${esc(orderQty)}</div>
        </div>
      </div>
      <div class="jc-ops-banners">
        <div class="jc-op-banner current">
          <span class="lbl">Current Operation</span>
          <span class="val">${esc(currentOp)}</span>
        </div>
        <div class="jc-op-banner next">
          <span class="lbl">Next Operation</span>
          <span class="val">${esc(nextOp)}</span>
        </div>
      </div>
      ${paramHtml}
      ${barcodeFootHtml}
    </div>`;
  }).join('');

  renderJobBarcodes();
}

/* Toggle active/masked barcode when both MES TOP & MES BOTTOM are present */
jobGrid.addEventListener('click', e => {
  const clickedBox = e.target.closest('.jc-barcode-foot.dual-mode .jc-barcode-box');
  if (!clickedBox) return;
  const foot = clickedBox.closest('.jc-barcode-foot');
  if (!foot) return;

  foot.querySelectorAll('.jc-barcode-box').forEach(box => {
    const isTarget = box === clickedBox;
    box.classList.toggle('is-active', isTarget);
    box.classList.toggle('is-masked', !isTarget);
  });
});

window.resetJobSearch = function() {
  selectedJobNo = '';
  jobInput.value = '';
  suggestBox.classList.remove('open');
  opSelect.innerHTML = '<option value="">— Select Job First —</option>';
  opSelect.disabled = true;
  renderJobResults();
};

jobInput.addEventListener('input', () => {
  const typed = cleanRefId(jobInput.value);
  if (selectedJobNo && typed !== selectedJobNo) {
    selectedJobNo = '';
    opSelect.innerHTML = '<option value="">— Select Job First —</option>';
    opSelect.disabled = true;
    renderJobResults();
  }
  renderJobSuggestions(jobInput.value);
});
jobInput.addEventListener('focus', () => {
  if (jobInput.value.trim() !== '') renderJobSuggestions(jobInput.value);
});
suggestBox.addEventListener('click', e => {
  const item = e.target.closest('.suggest-item');
  if (!item) return;
  selectSingleJob(item.dataset.job);
});
document.addEventListener('click', e => { if (!document.getElementById('jobField').contains(e.target)) suggestBox.classList.remove('open'); });
opSelect.addEventListener('change', () => renderJobResults());

document.getElementById('searchBtn').addEventListener('click', async () => {
  if (JOB_DATA.length === 0) await loadJobDataFromCSV();
  const val = cleanRefId(jobInput.value);
  if (!val) {
    renderJobSuggestions('');
    return;
  }
  if (jobMap.has(val)) {
    selectSingleJob(val, true);
    return;
  }
  const exactCi = allJobNos.find(j => j.toLowerCase() === val.toLowerCase());
  if (exactCi) {
    selectSingleJob(exactCi, true);
    return;
  }
  const partialMatches = allJobNos.filter(j => j.toLowerCase().includes(val.toLowerCase()));
  if (partialMatches.length === 1) {
    selectSingleJob(partialMatches[0], true);
    return;
  }
  renderJobSuggestions(val);
});

document.getElementById('resetBtn').addEventListener('click', resetJobSearch);
jobInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') {
    e.preventDefault();
    document.getElementById('searchBtn').click();
  }
});


window.TC_APP.registerModule('jobcards', {
  label: 'Job Cards Module',
  navId: 'nav-job',
  viewId: 'view-jobcards',
  noticeId: 'jobcardsMaintenanceNotice',
  wrapId: 'jobcardsContentWrap',
  onInit(app) {
    app.on('auth:login', () => {
      if (JOB_DATA.length === 0) loadJobDataFromCSV();
    });
    app.on('auth:updated', ({ role, prevRole }) => {
      if (prevRole !== role && selectedJobNo) {
        populateOpsForSelectedJob();
        renderJobResults();
      }
    });
  },
  onActivate() {
    if (JOB_DATA.length === 0) {
      loadJobDataFromCSV();
    }
  },
  onPrint() {
    return {
      title: 'JOB CARD SPECIFICATION',
      subtitle: selectedJobNo
        ? `${selectedJobNo}${opSelect.value ? ` — ${opSelect.value}` : ''}`
        : 'Job Card',
      printElements: [jobGrid]
    };
  }
});

})();
