/* ==========================================================
   DRUM REQ MODULE — Independent Sandbox
   ========================================================== */
(function() {
"use strict";

const utils = window.TC_APP.utils || {};
const { decodeResponseTextSmart, fetchDirectFresh, cleanRefId, pickField, parseExcelBuffer, esc } = utils;
const fmt = utils.fmt || (n => {
  const num = Number(n);
  if (!Number.isFinite(num)) return '0';
  return Number.isInteger(num) ? String(num) : num.toFixed(3).replace(/\.?0+$/, '');
});
const parseNumSafe = utils.parseNumSafe || (v => {
  const n = parseFloat(String(v ?? '').replace(/,/g, '').trim());
  return Number.isFinite(n) ? n : 0;
});

let DRUM_DATA = [];
let DRUM_LOAD_ERROR = '';

/* RFC-4180 2D CSV parser to preserve duplicate column headers (Drum Size-Category / Qty x5) */
function parseCsvMatrix(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  const s = String(text || '').replace(/^\uFEFF/, '');

  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inQuotes) {
      if (ch === '"') {
        if (s[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (s[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function parseDrumsCsvWithMultiSlots(csvText) {
  const matrix = parseCsvMatrix(csvText);
  const headerIdx = matrix.findIndex(r =>
    r.some(cell => {
      const up = String(cell || '').trim().toUpperCase();
      return up === 'JOB NO / ITEM NO' || up === 'JOB NO' || up === 'SO-ITEM';
    })
  );
  if (headerIdx === -1) return [];

  const headers = matrix[headerIdx].map(h => String(h || '').trim());
  const findCol = (aliases) => {
    const targets = aliases.map(a => a.toLowerCase());
    return headers.findIndex(h => targets.includes(h.toLowerCase()));
  };

  const jobCol = findCol(['Job No / Item No', 'Job No', 'SO-ITEM', 'SO/ItemNo']);
  const orderCol = findCol(['Order', 'SO', 'Sales Order']);
  const itemCol = findCol(['Item', 'Item No']);
  const custCol = findCol(['Customer Name', 'Customer', 'Client']);
  const descCol = findCol(['Description', 'Cable Size', 'Size', 'Cable Description']);
  const totalQtyCol = findCol(['TOTAL QTY', 'Total Qty', 'Sale Order QTY', 'Order Qty', 'Qty']);
  const totalDrumCol = findCol(['Total Drum Req', 'Drums Qty', 'Total Drums']);

  // Detect all repeated (Drum Size-Category, Qty) column pairs
  const drumSlots = [];
  for (let c = 0; c < headers.length; c++) {
    const hLow = headers[c].toLowerCase();
    if (hLow.startsWith('drum size') || hLow === 'drum') {
      let qtyCol = -1;
      for (let k = c + 1; k < Math.min(c + 4, headers.length); k++) {
        if (headers[k].toLowerCase() === 'qty' || headers[k].toLowerCase() === 'drums qty') {
          qtyCol = k;
          break;
        }
      }
      if (qtyCol !== -1) {
        drumSlots.push({ sizeCol: c, qtyCol });
      }
    }
  }

  const out = [];
  for (let rIdx = headerIdx + 1; rIdx < matrix.length; rIdx++) {
    const r = matrix[rIdx];
    if (!r || r.length === 0) continue;

    let jobNo = jobCol >= 0 ? cleanRefId(r[jobCol]) : '';
    if (!jobNo && orderCol >= 0) {
      const ord = cleanRefId(r[orderCol]);
      const itm = itemCol >= 0 ? cleanRefId(r[itemCol]) : '';
      jobNo = ord && itm ? `${ord}-${itm}` : ord;
    }
    if (!jobNo) continue;

    const customer = custCol >= 0 ? String(r[custCol] || '').trim() : '';
    const cableSize = descCol >= 0 ? String(r[descCol] || '').trim() : '';
    const orderQty = totalQtyCol >= 0 ? String(r[totalQtyCol] || '').trim() : '';
    const fallbackTotalDrums = totalDrumCol >= 0 ? String(r[totalDrumCol] || '').trim() : '';

    let addedSlotForRow = false;
    for (const slot of drumSlots) {
      const dSize = String(r[slot.sizeCol] || '').trim();
      const dQtyRaw = String(r[slot.qtyCol] || '').trim();
      if (!dSize || dSize === '-' || !dQtyRaw || dQtyRaw === '-') continue;
      if (parseNumSafe(dQtyRaw) <= 0) continue;

      out.push({
        'Job No / Item No': jobNo,
        'Customer Name': customer,
        'Cable Size': cableSize,
        'Order Qty': orderQty,
        'Drum Size': dSize,
        'Drums Qty': dQtyRaw
      });
      addedSlotForRow = true;
    }

    if (!addedSlotForRow && fallbackTotalDrums && fallbackTotalDrums !== '-' && parseNumSafe(fallbackTotalDrums) > 0) {
      out.push({
        'Job No / Item No': jobNo,
        'Customer Name': customer,
        'Cable Size': cableSize,
        'Order Qty': orderQty,
        'Drum Size': 'Standard Drum',
        'Drums Qty': fallbackTotalDrums
      });
    }
  }
  return out;
}

function getDrumRefNo(r) {
  return cleanRefId(pickField(r, ['Job No / Item No', 'JOB NO / ITEM NO', 'Job No', 'JOB NO', 'Item No', 'SO-ITEM', 'SO/ItemNo']));
}

function normalizeDrumRow(raw) {
  return {
    'Job No / Item No': getDrumRefNo(raw),
    'Customer Name':    pickField(raw, ['Customer Name', 'Customer', 'Client', 'Party Name']),
    'Cable Size':       pickField(raw, ['Cable Size', 'Description', 'Size', 'Cable Description', 'Item Description']),
    'Order Qty':        pickField(raw, ['Order Qty', 'TOTAL QTY', 'Sale Order QTY', 'OrderQty', 'Qty', 'Quantity']),
    'Drum Size':        pickField(raw, ['Drum Size', 'Drum Size-Category', 'DrumSize', 'Drum', 'Drum Type']),
    'Drums Qty':        pickField(raw, ['Drums Qty', 'Total Drum Req', 'DrumsQty', 'Drum Qty', 'No of Drums', 'Drums', 'Qty'])
  };
}

async function loadDrumDataFromFile() {
  DRUM_LOAD_ERROR = '';
  const candidates = ['drums.csv', 'D.Xlsx', 'd.xlsx', 'drums.xlsx', 'drum.csv'];
  let loadedRows = null;
  let lastErr = '';

  for (const fileName of candidates) {
    try {
      const res = await fetchDirectFresh(fileName);
      if (!res.ok) {
        lastErr = `HTTP ${res.status} (${fileName})`;
        continue;
      }
      if (fileName.toLowerCase().endsWith('.xlsx')) {
        const buf = await res.arrayBuffer();
        const rows = parseExcelBuffer(buf);
        if (rows && rows.length > 0) {
          loadedRows = rows.map(normalizeDrumRow);
          break;
        }
      } else {
        const text = await decodeResponseTextSmart(res);
        if (text && !text.trim().startsWith('<!DOCTYPE') && !text.trim().startsWith('<html')) {
          const parsed = parseDrumsCsvWithMultiSlots(text);
          if (parsed && parsed.length > 0) {
            loadedRows = parsed;
            break;
          }
        }
      }
    } catch (err) {
      lastErr = err.message || 'Network error';
    }
  }

  if (loadedRows && loadedRows.length > 0) {
    DRUM_DATA = loadedRows;
    buildDrumIndex();
    if (allDrumJobs.length === 0) {
      DRUM_LOAD_ERROR = `Loaded ${loadedRows.length} rows, but no valid "Job No / Item No" values were found.`;
    }
  } else {
    DRUM_DATA = [];
    buildDrumIndex();
    DRUM_LOAD_ERROR = `Unable to load Drum Req file (drums.csv / D.Xlsx). ${lastErr}`;
  }
}

/* --- DRUM REQ MODULE (Job No / Item No AS JOB NUMBER + MULTI-JOB + DAILY TOTAL) --- */
const drumMap = new Map();
let allDrumJobs = [];
let selectedDrumList = [];

function buildDrumIndex() {
  drumMap.clear();
  for (const r of DRUM_DATA) {
    const j = getDrumRefNo(r);
    if (!j) continue;
    if (!drumMap.has(j)) drumMap.set(j, []);
    drumMap.get(j).push(r);
  }
  allDrumJobs = [...drumMap.keys()].sort();
}

const drumInput = document.getElementById('drumInput'),
      drumSuggestBox = document.getElementById('drumSuggestBox'),
      drumGrid = document.getElementById('drumGrid'),
      drumResultTitle = document.getElementById('drumResultTitle'),
      drumResultCount = document.getElementById('drumResultCount'),
      drumSelectedPanel = document.getElementById('drumSelectedPanel'),
      drumSelectedTitle = document.getElementById('drumSelectedTitle'),
      drumChipList = document.getElementById('drumChipList'),
      drumDailyTotalContainer = document.getElementById('drumDailyTotalContainer');

function renderDrumSuggestions(q) {
  if (DRUM_DATA.length === 0) {
    const msg = DRUM_LOAD_ERROR || 'Loading Drum Req data... Please wait or click Reload Latest.';
    drumSuggestBox.innerHTML = `<div class="suggest-empty">${esc(msg)}</div>`;
    drumSuggestBox.classList.add('open');
    return;
  }
  const query = cleanRefId(q).toLowerCase();
  const matches = query
    ? allDrumJobs.filter(j => j.toLowerCase().includes(query)).slice(0, 60)
    : allDrumJobs.slice(0, 40);

  if (matches.length === 0) {
    const sample = allDrumJobs.slice(0, 3).join(', ');
    drumSuggestBox.innerHTML = `<div class="suggest-empty">No matching Job No / Item No found (${allDrumJobs.length} jobs loaded${sample ? `, e.g. ${esc(sample)}` : ''})</div>`;
  } else {
    const hint = `<div class="suggest-hint">${query ? 'Click to add to Drum Req' : `Available Jobs (${allDrumJobs.length} total)`}</div>`;
    drumSuggestBox.innerHTML = hint + matches.map(j => {
      const rows = drumMap.get(j) || [];
      const totalDrums = rows.reduce((sum, r) => sum + parseNumSafe(r['Drums Qty']), 0);
      const alreadyAdded = selectedDrumList.includes(j);
      return `<div class="suggest-item" data-drumjob="${esc(j)}"><span>${esc(j)}</span><span class="meta">${alreadyAdded ? '✓ Added' : `${fmt(totalDrums)} ${totalDrums === 1 ? 'drum' : 'drums'}`}</span></div>`;
    }).join('');
  }
  drumSuggestBox.classList.add('open');
}

function renderDrumSelectedChips() {
  if (selectedDrumList.length === 0) {
    drumSelectedPanel.style.display = 'none';
    drumChipList.innerHTML = '';
    return;
  }
  drumSelectedPanel.style.display = 'block';
  drumSelectedTitle.textContent = `Selected Jobs (${selectedDrumList.length})`;
  drumChipList.innerHTML = selectedDrumList.map(j => `
    <span class="multi-chip">
      <span>${esc(j)}</span>
      <button type="button" class="multi-chip-remove" title="Remove ${esc(j)}" onclick="removeSelectedDrumJob('${esc(j)}')">✕</button>
    </span>
  `).join('');
}

function addDrumJobToSelection(jobNo) {
  const cleanJob = cleanRefId(jobNo);
  if (!cleanJob || !drumMap.has(cleanJob)) return false;
  if (!selectedDrumList.includes(cleanJob)) {
    selectedDrumList.push(cleanJob);
  }
  drumInput.value = '';
  drumSuggestBox.classList.remove('open');
  renderDrumSelectedChips();
  renderDrumResults();
  return true;
}

window.removeSelectedDrumJob = function(jobNo) {
  selectedDrumList = selectedDrumList.filter(j => j !== jobNo);
  renderDrumSelectedChips();
  if (selectedDrumList.length === 0) {
    resetDrumSearch();
    return;
  }
  renderDrumResults();
};

function renderDrumDailyTotal() {
  if (selectedDrumList.length === 0) {
    drumDailyTotalContainer.innerHTML = '';
    return;
  }

  let grandTotalOrderQty = 0;
  let grandTotalDrums = 0;
  const drumSizeBreakdown = new Map();

  selectedDrumList.forEach(jobNo => {
    const rows = drumMap.get(jobNo) || [];
    if (rows.length === 0) return;

    const firstRow = rows[0];
    grandTotalOrderQty += parseNumSafe(firstRow['Order Qty']);

    rows.forEach(r => {
      const dSize = (r['Drum Size'] || 'Standard Drum').trim() || 'Standard Drum';
      const dQty = parseNumSafe(r['Drums Qty']);
      grandTotalDrums += dQty;
      drumSizeBreakdown.set(dSize, (drumSizeBreakdown.get(dSize) || 0) + dQty);
    });
  });

  if (drumSizeBreakdown.size === 0) {
    drumDailyTotalContainer.innerHTML = '';
    return;
  }

  const sizeRowsHtml = [...drumSizeBreakdown.entries()].map(([size, qty]) => `
    <div class="drum-req-row">
      <div>${esc(size)}</div>
      <div>${fmt(qty)}</div>
    </div>
  `).join('');

  drumDailyTotalContainer.innerHTML = `
    <div class="daily-total-card">
      <div class="daily-total-head">
        <h3>📊 Daily Total — Drum Requirement</h3>
        <span class="daily-total-badge">${selectedDrumList.length} Job(s)</span>
      </div>
      <div class="daily-total-body">
        <div class="daily-total-grid">
          <div class="daily-stat-box">
            <div class="lbl">Selected Jobs</div>
            <div class="val">${selectedDrumList.length}</div>
          </div>
          <div class="daily-stat-box">
            <div class="lbl">Total Order Qty</div>
            <div class="val">${fmt(grandTotalOrderQty)}</div>
          </div>
          <div class="daily-stat-box accent">
            <div class="lbl">Total Drums</div>
            <div class="val">${fmt(grandTotalDrums)}</div>
          </div>
        </div>
        <div class="drum-req-table">
          <div class="drum-req-head">
            <div>Drum Size</div>
            <div>Total Drums Qty</div>
          </div>
          ${sizeRowsHtml}
        </div>
      </div>
    </div>
  `;
}

function renderDrumResults() {
  if (selectedDrumList.length === 0) {
    drumResultTitle.textContent = 'Enter Job No / Item No above';
    drumResultCount.textContent = '0 records';
    drumGrid.innerHTML = `<div class="empty"><div class="icon">🥁</div><p>Start typing a <b>Job No / Item No</b> above to add one or multiple jobs.</p></div>`;
    drumDailyTotalContainer.innerHTML = '';
    return;
  }

  let totalRecords = 0;
  const cardsHtml = selectedDrumList.map(jobNo => {
    const rows = drumMap.get(jobNo) || [];
    if (rows.length === 0) return '';
    totalRecords += rows.length;

    const firstRow = rows[0];
    const customerName = firstRow['Customer Name'] || '—';
    const cableSize = firstRow['Cable Size'] || '—';
    const orderQty = firstRow['Order Qty'] || '—';

    let totalDrums = 0;
    const drumRowsHtml = rows.map(r => {
      const dSize = r['Drum Size'] || 'Standard Drum';
      const dQtyNum = parseNumSafe(r['Drums Qty']);
      totalDrums += dQtyNum;
      return `
        <div class="drum-req-row">
          <div>${esc(dSize)}</div>
          <div>${esc(fmt(dQtyNum))}</div>
        </div>
      `;
    }).join('');

    return `
      <div class="card" style="margin-bottom: 14px;">
        <div class="card-head">
          <h3><span class="bullet"></span>${esc(jobNo)}</h3>
          <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
            <span class="op-tag">DRUM REQUIREMENT</span>
            <button type="button" class="btn-remove-card no-print" title="Remove ${esc(jobNo)}" onclick="removeSelectedDrumJob('${esc(jobNo)}')">✕</button>
          </div>
        </div>
        <div style="padding: 14px 16px;">
          <div class="drum-summary-boxes">
            <div class="drum-info-box">
              <div class="lbl">Customer Name</div>
              <div class="val">${esc(customerName)}</div>
            </div>
            <div class="drum-info-box">
              <div class="lbl">Cable Size</div>
              <div class="val">${esc(cableSize)}</div>
            </div>
            <div class="drum-info-box highlight">
              <div class="lbl">Order Qty</div>
              <div class="val">${esc(orderQty)}</div>
            </div>
          </div>

          <div class="drum-req-table">
            <div class="drum-req-head">
              <div>Drum Size</div>
              <div>Drums Qty</div>
            </div>
            ${drumRowsHtml}
          </div>
        </div>
        <div class="drum-total-foot">
          <span>Total Drums Required</span>
          <span class="total-val">${fmt(totalDrums)}</span>
        </div>
      </div>
    `;
  }).join('');

  const labelTitle = selectedDrumList.length === 1
    ? esc(selectedDrumList[0])
    : `${selectedDrumList.length} Jobs (${selectedDrumList.map(esc).join(', ')})`;

  drumResultTitle.innerHTML = labelTitle;
  drumResultCount.textContent = `${totalRecords} ${totalRecords === 1 ? 'record' : 'records'}`;

  if (!cardsHtml.trim()) {
    drumGrid.innerHTML = `<div class="empty"><div class="icon">📭</div><p>No matching Drum Requirement found.</p></div>`;
    drumDailyTotalContainer.innerHTML = '';
    return;
  }

  drumGrid.innerHTML = cardsHtml;
  renderDrumDailyTotal();
}

window.resetDrumSearch = function() {
  selectedDrumList = [];
  drumInput.value = '';
  drumSuggestBox.classList.remove('open');
  renderDrumSelectedChips();
  renderDrumResults();
};

drumInput.addEventListener('input', () => {
  renderDrumSuggestions(drumInput.value);
});
drumInput.addEventListener('focus', () => {
  renderDrumSuggestions(drumInput.value);
});
drumSuggestBox.addEventListener('click', e => {
  const item = e.target.closest('.suggest-item');
  if (!item) return;
  addDrumJobToSelection(item.dataset.drumjob);
});
document.addEventListener('click', e => { if (!document.getElementById('drumField').contains(e.target)) drumSuggestBox.classList.remove('open'); });

document.getElementById('drumSearchBtn').addEventListener('click', async () => {
  if (DRUM_DATA.length === 0) await loadDrumDataFromFile();
  const val = cleanRefId(drumInput.value);
  if (!val) {
    if (selectedDrumList.length > 0) renderDrumResults();
    else renderDrumSuggestions('');
    return;
  }
  if (drumMap.has(val)) {
    addDrumJobToSelection(val);
    return;
  }
  const exactCi = allDrumJobs.find(j => j.toLowerCase() === val.toLowerCase());
  if (exactCi) {
    addDrumJobToSelection(exactCi);
    return;
  }
  const partialMatches = allDrumJobs.filter(j => j.toLowerCase().includes(val.toLowerCase()));
  if (partialMatches.length === 1) {
    addDrumJobToSelection(partialMatches[0]);
    return;
  }
  renderDrumSuggestions(val);
});

document.getElementById('drumResetBtn').addEventListener('click', resetDrumSearch);
drumInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') {
    e.preventDefault();
    document.getElementById('drumSearchBtn').click();
  }
});


window.TC_APP.registerModule('drumreq', {
  label: 'Drum Req Module',
  navId: 'nav-drumreq',
  viewId: 'view-drumreq',
  noticeId: 'drumreqMaintenanceNotice',
  wrapId: 'drumreqContentWrap',
  onInit(app) {
    app.on('auth:login', ({ allowedViews, isAdmin }) => {
      if ((allowedViews.includes('drumreq') || isAdmin) && DRUM_DATA.length === 0) {
        loadDrumDataFromFile();
      }
    });
    app.on('auth:updated', ({ allowedViews, prevViews }) => {
      if (!prevViews.includes('drumreq') && allowedViews.includes('drumreq') && DRUM_DATA.length === 0) {
        loadDrumDataFromFile();
      }
    });
    app.on('admin:userSaved', ({ views }) => {
      if (views && views.includes('drumreq') && DRUM_DATA.length === 0) {
        loadDrumDataFromFile();
      }
    });
  },
  onActivate() {
    if (DRUM_DATA.length === 0) {
      loadDrumDataFromFile();
    }
  },
  onPrint() {
    const els = [drumGrid];
    if (drumDailyTotalContainer && drumDailyTotalContainer.innerHTML.trim() !== '') {
      els.push(drumDailyTotalContainer);
    }
    return {
      title: 'DRUM REQUIREMENT SHEET',
      subtitle: `Drum Req (${selectedDrumList.length} Selected)`,
      printElements: els
    };
  }
});

})();
