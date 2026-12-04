/* ==========================================================
   BOM MODULE — Independent Sandbox
   ========================================================== */
(function() {
"use strict";

const utils = window.TC_APP.utils || {};
const { parseCSV, decodeResponseTextSmart, fetchDirectFresh, cleanRefId, pickField, esc } = utils;
const fmt = utils.fmt || (n => {
  const num = Number(n);
  if (!Number.isFinite(num)) return '0';
  return Number.isInteger(num) ? String(num) : num.toFixed(3).replace(/\.?0+$/, '');
});
const parseNumSafe = utils.parseNumSafe || (v => {
  const n = parseFloat(String(v ?? '').replace(/,/g, '').trim());
  return Number.isFinite(n) ? n : 0;
});

let BOM_DATA = [];
let BOM_LOAD_ERROR = '';
const BOM_PLAN_QTY_MAP = new Map();

function getBomRefNo(r) {
  return cleanRefId(pickField(r, ['SO/ItemNo', 'SO/Item No', 'SO-ITEM', 'SO ITEM', 'INDEX']));
}

async function loadBomDataFromCSV() {
  BOM_LOAD_ERROR = '';
  try {
    const res = await fetchDirectFresh('bom.csv');
    if (!res.ok) throw new Error(`HTTP ${res.status} loading bom.csv`);
    const text = await decodeResponseTextSmart(res);
    BOM_DATA = parseCSV(text);
    buildBomIndex();
    if (BOM_DATA.length > 0 && allBomKeys.length === 0) {
      const sampleCols = Object.keys(BOM_DATA[0]).slice(0, 4).join(', ');
      BOM_LOAD_ERROR = `Loaded ${BOM_DATA.length} rows, but missing "SO/ItemNo" / "SO-ITEM" column (Found: ${sampleCols})`;
    }
  } catch (err) {
    console.warn('Could not load bom.csv:', err);
    BOM_LOAD_ERROR = `Unable to load bom.csv (${err.message || 'Network/File error'}).`;
  }
}

/* --- BOM MODULE (SO/ItemNo + OPERATION JDM + PLAN/PRD QTY + MATERIAL DISC + JDM BOM QTY + CUSTOMER JDM + SIZE) --- */
const bomMap = new Map();
let allBomKeys = [];
let activeBomJobNo = '';
let selectedBomEntries = []; // Array of { id: `${soKey}::${stage}`, soKey, stage, baseOrderQty, userOrderQty }

function getBomStage(r) {
  return pickField(r, ['OPERATION JDM', 'OPERATION_JDM', 'Operation JDM', 'OPERATION']);
}

function getBomPlanPrdQty(r) {
  return parseNumSafe(pickField(r, ['PLAN/PRD QTY', 'PLAN_PRD_QTY', 'Plan/Prd Qty', 'Order Qty', 'PLAN QTY']));
}

function getBomMaterialDisc(r) {
  return pickField(r, ['MATERIAL DISC', 'MATERIAL_DISC', 'Material Disc', 'Component Description', 'Material Description', 'Component']) || '—';
}

function getBomJdmQty(r) {
  return parseNumSafe(pickField(r, ['JDM BOM QTY', 'JDM_BOM_QTY', 'JDM Bom Qty', 'Component Qty', 'BOM QTY']));
}

function getBomCustomerJdm(r) {
  return pickField(r, ['CUSTOMER JDM', 'CUSTOMER_JDM', 'Customer JDM', 'Customer Name', 'CUSTOMER']) || '—';
}

function getBomSize(r) {
  return pickField(r, ['SIZE', 'Material Description', 'Cable Size', 'Description']) || '—';
}

function buildBomIndex() {
  bomMap.clear();
  for (const r of BOM_DATA) {
    const so = getBomRefNo(r);
    if (!so) continue;
    if (!bomMap.has(so)) bomMap.set(so, []);
    bomMap.get(so).push(r);
  }
  allBomKeys = [...bomMap.keys()].sort();
}

const bomInput = document.getElementById('bomInput'),
      bomSuggestBox = document.getElementById('bomSuggestBox'),
      bomOpSelect = document.getElementById('bomOpSelect'),
      bomOrderQtyInput = document.getElementById('bomOrderQtyInput'),
      bomGrid = document.getElementById('bomGrid'),
      bomResultTitle = document.getElementById('bomResultTitle'),
      bomResultCount = document.getElementById('bomResultCount'),
      bomSelectedPanel = document.getElementById('bomSelectedPanel'),
      bomSelectedTitle = document.getElementById('bomSelectedTitle'),
      bomChipList = document.getElementById('bomChipList'),
      bomDailyTotalContainer = document.getElementById('bomDailyTotalContainer');

function renderBomSuggestions(q) {
  if (BOM_DATA.length === 0) {
    const msg = BOM_LOAD_ERROR || 'Loading bom.csv data... Please wait or click Reload Latest.';
    bomSuggestBox.innerHTML = `<div class="suggest-empty">${esc(msg)}</div>`;
    bomSuggestBox.classList.add('open');
    return;
  }
  const query = cleanRefId(q).toLowerCase();
  if (!query) {
    bomSuggestBox.classList.remove('open');
    return;
  }
  const matches = allBomKeys.filter(so => so.toLowerCase().includes(query)).slice(0, 60);
  if (matches.length === 0) {
    bomSuggestBox.innerHTML = `<div class="suggest-empty">No matching SO/ItemNo found</div>`;
  } else {
    const hint = `<div class="suggest-hint">Select Job Number (SO/ItemNo)</div>`;
    bomSuggestBox.innerHTML = hint + matches.map(so => {
      const rows = bomMap.get(so) || [];
      const stages = [...new Set(rows.map(r => getBomStage(r)).filter(Boolean))];
      return `<div class="suggest-item" data-so="${esc(so)}"><span>${esc(so)}</span><span class="meta">${stages.length} ${stages.length === 1 ? 'stage' : 'stages'}</span></div>`;
    }).join('');
  }
  bomSuggestBox.classList.add('open');
}

function getStageRowsForJob(soKey, stage) {
  const rows = bomMap.get(soKey) || [];
  if (!stage) return rows;
  return rows.filter(r => getBomStage(r) === stage);
}

function getBaseOrderQtyForStage(soKey, stage) {
  const rows = getStageRowsForJob(soKey, stage);
  for (const r of rows) {
    const q = getBomPlanPrdQty(r);
    if (q > 0) return q;
  }
  const allRows = bomMap.get(soKey) || [];
  for (const r of allRows) {
    const q = getBomPlanPrdQty(r);
    if (q > 0) return q;
  }
  return 0;
}

function selectActiveBomJob(soKey) {
  const cleanSo = cleanRefId(soKey);
  if (!cleanSo || !bomMap.has(cleanSo)) return false;

  activeBomJobNo = cleanSo;
  bomInput.value = cleanSo;
  bomSuggestBox.classList.remove('open');

  const rows = bomMap.get(cleanSo) || [];
  const stages = [...new Set(rows.map(r => getBomStage(r)).filter(Boolean))];

  if (stages.length === 0) {
    bomOpSelect.innerHTML = '<option value="">— No Stages Available —</option>';
    bomOpSelect.disabled = true;
    bomOrderQtyInput.value = '';
    bomOrderQtyInput.disabled = true;
    return true;
  }

  bomOpSelect.innerHTML = `<option value="">— Choose Stage (${stages.length}) —</option>` +
    stages.map(st => `<option value="${esc(st)}">${esc(st)}</option>`).join('');
  bomOpSelect.disabled = false;

  const defaultBaseQty = getBaseOrderQtyForStage(cleanSo, '');
  bomOrderQtyInput.value = defaultBaseQty > 0 ? defaultBaseQty : '';
  bomOrderQtyInput.disabled = false;

  if (stages.length === 1) {
    bomOpSelect.value = stages[0];
    onBomStageChanged();
  } else if (selectedBomEntries.length === 0) {
    bomResultTitle.innerHTML = `${esc(cleanSo)} · <span>Choose Stage (OPERATION JDM)</span>`;
    bomResultCount.textContent = '0 materials';
    bomGrid.innerHTML = `<div class="empty"><div class="icon">⚙️</div><p>Job <b>${esc(cleanSo)}</b> selected. Choose a <b>Stage (OPERATION JDM)</b> from the dropdown above.</p></div>`;
    bomOpSelect.focus();
  }
  return true;
}

function upsertBomEntry(soKey, stage, customOrderQty) {
  if (!soKey || !stage || !bomMap.has(soKey)) return;
  const rows = getStageRowsForJob(soKey, stage);
  if (rows.length === 0) return;

  const baseQty = getBaseOrderQtyForStage(soKey, stage);
  const parsedCustom = parseFloat(customOrderQty);
  const effectiveQty = (!isNaN(parsedCustom) && parsedCustom >= 0) ? parsedCustom : baseQty;

  const entryId = `${soKey}::${stage}`;
  const existingIdx = selectedBomEntries.findIndex(e => e.id === entryId);

  if (existingIdx >= 0) {
    selectedBomEntries[existingIdx].baseOrderQty = baseQty;
    selectedBomEntries[existingIdx].userOrderQty = effectiveQty;
  } else {
    selectedBomEntries.push({
      id: entryId,
      soKey,
      stage,
      baseOrderQty: baseQty,
      userOrderQty: effectiveQty
    });
  }

  BOM_PLAN_QTY_MAP.set(entryId, effectiveQty);
  renderBomSelectedChips();
  renderBomResults();
}

function onBomStageChanged() {
  if (!activeBomJobNo || !bomMap.has(activeBomJobNo)) return;
  const stage = bomOpSelect.value;
  if (!stage) {
    if (selectedBomEntries.length === 0) {
      bomResultTitle.innerHTML = `${esc(activeBomJobNo)} · <span>Choose Stage (OPERATION JDM)</span>`;
      bomResultCount.textContent = '0 materials';
      bomGrid.innerHTML = `<div class="empty"><div class="icon">⚙️</div><p>Choose a <b>Stage (OPERATION JDM)</b> from the dropdown above.</p></div>`;
    }
    return;
  }

  const entryId = `${activeBomJobNo}::${stage}`;
  const existing = selectedBomEntries.find(e => e.id === entryId);
  const baseQty = getBaseOrderQtyForStage(activeBomJobNo, stage);
  const targetQty = existing ? existing.userOrderQty : baseQty;

  bomOrderQtyInput.disabled = false;
  bomOrderQtyInput.value = targetQty;

  upsertBomEntry(activeBomJobNo, stage, targetQty);
}

function renderBomSelectedChips() {
  if (selectedBomEntries.length === 0) {
    bomSelectedPanel.style.display = 'none';
    bomChipList.innerHTML = '';
    return;
  }
  bomSelectedPanel.style.display = 'block';
  bomSelectedTitle.textContent = `Selected Job & Stages (${selectedBomEntries.length})`;
  bomChipList.innerHTML = selectedBomEntries.map(entry => `
    <span class="multi-chip">
      <span>${esc(entry.soKey)} · ${esc(entry.stage)}</span>
      <button type="button" class="multi-chip-remove" title="Remove ${esc(entry.soKey)} (${esc(entry.stage)})" onclick="removeSelectedBomEntry('${esc(entry.id)}')">✕</button>
    </span>
  `).join('');
}

window.removeSelectedBomEntry = function(entryId) {
  selectedBomEntries = selectedBomEntries.filter(e => e.id !== entryId);
  BOM_PLAN_QTY_MAP.delete(entryId);
  renderBomSelectedChips();
  if (selectedBomEntries.length === 0) {
    if (activeBomJobNo && bomOpSelect.value === '') {
      renderBomResults();
    } else {
      bomOpSelect.value = '';
      renderBomResults();
    }
    return;
  }
  renderBomResults();
};

function renderBomDailyTotal() {
  if (selectedBomEntries.length <= 1) {
    bomDailyTotalContainer.innerHTML = '';
    return;
  }

  let totalBaseOrderQty = 0;
  let totalUserOrderQty = 0;
  const matTotals = new Map();

  selectedBomEntries.forEach(entry => {
    const rows = getStageRowsForJob(entry.soKey, entry.stage);
    if (rows.length === 0) return;

    totalBaseOrderQty += entry.baseOrderQty;
    totalUserOrderQty += entry.userOrderQty;

    rows.forEach(r => {
      const matName = getBomMaterialDisc(r);
      const baseBomQty = getBomJdmQty(r);
      const calcQty = entry.baseOrderQty > 0
        ? (baseBomQty / entry.baseOrderQty) * entry.userOrderQty
        : baseBomQty;

      if (!matTotals.has(matName)) {
        matTotals.set(matName, { material: matName, qty: 0 });
      }
      matTotals.get(matName).qty += calcQty;
    });
  });

  if (matTotals.size === 0) {
    bomDailyTotalContainer.innerHTML = '';
    return;
  }

  const totalRowsHtml = [...matTotals.values()].map(item => `
    <div class="bom-daily-row">
      <div>${esc(item.material)}</div>
      <div>${fmt(item.qty)}</div>
    </div>
  `).join('');

  bomDailyTotalContainer.innerHTML = `
    <div class="daily-total-card">
      <div class="daily-total-head">
        <h3>📊 Combined BOM Summary</h3>
        <span class="daily-total-badge">${selectedBomEntries.length} Selections</span>
      </div>
      <div class="daily-total-body">
        <div class="daily-total-grid">
          <div class="daily-stat-box">
            <div class="lbl">Selected Stages</div>
            <div class="val">${selectedBomEntries.length}</div>
          </div>
          <div class="daily-stat-box">
            <div class="lbl">Total Plan/Prd Qty</div>
            <div class="val">${fmt(totalBaseOrderQty)}</div>
          </div>
          <div class="daily-stat-box accent">
            <div class="lbl">Total Order Qty</div>
            <div class="val">${fmt(totalUserOrderQty)}</div>
          </div>
        </div>
        <div class="bom-table">
          <div class="bom-daily-table-head">
            <div>Material (MATERIAL DISC)</div>
            <div style="text-align:right;">Total BOM Qty</div>
          </div>
          ${totalRowsHtml}
        </div>
      </div>
    </div>
  `;
}

function renderBomResults() {
  if (selectedBomEntries.length === 0) {
    if (activeBomJobNo) {
      bomResultTitle.innerHTML = `${esc(activeBomJobNo)} · <span>Choose Stage (OPERATION JDM)</span>`;
      bomResultCount.textContent = '0 materials';
      bomGrid.innerHTML = `<div class="empty"><div class="icon">⚙️</div><p>Job <b>${esc(activeBomJobNo)}</b> selected. Choose a <b>Stage (OPERATION JDM)</b> from the dropdown above.</p></div>`;
    } else {
      bomResultTitle.textContent = 'Select Job Number and Stage above';
      bomResultCount.textContent = '0 materials';
      bomGrid.innerHTML = `<div class="empty"><div class="icon">📦</div><p>Search and select a <b>Job Number (SO/ItemNo)</b>, choose a <b>Stage (OPERATION JDM)</b>, and adjust <b>Order Qty (PLAN/PRD QTY)</b> if needed.</p></div>`;
    }
    bomDailyTotalContainer.innerHTML = '';
    return;
  }

  let totalMatchedMaterials = 0;
  const cardsHtml = selectedBomEntries.map(entry => {
    const rows = getStageRowsForJob(entry.soKey, entry.stage);
    if (rows.length === 0) return '';

    totalMatchedMaterials += rows.length;
    const firstRow = rows[0];
    const customerJdm = getBomCustomerJdm(firstRow);
    const cableSize = getBomSize(firstRow);
    const baseOrderQty = entry.baseOrderQty;
    const userOrderQty = entry.userOrderQty;

    const materialRowsHtml = rows.map(r => {
      const matDisc = getBomMaterialDisc(r);
      const baseBomQty = getBomJdmQty(r);
      const calcBomQty = baseOrderQty > 0
        ? (baseBomQty / baseOrderQty) * userOrderQty
        : baseBomQty;

      return `<div class="bom-row">
        <div>${esc(matDisc)}</div>
        <div class="bom-qty-cell" data-entry="${esc(entry.id)}" data-base-qty="${baseBomQty}" data-order-qty="${baseOrderQty}">${fmt(calcBomQty)}</div>
      </div>`;
    }).join('');

    return `<div class="card" style="margin-bottom: 14px;">
      <div class="card-head">
        <h3><span class="bullet"></span>${esc(entry.soKey)}</h3>
        <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
          <span class="op-tag">${esc(entry.stage)}</span>
          <button type="button" class="btn-remove-card no-print" title="Remove" onclick="removeSelectedBomEntry('${esc(entry.id)}')">✕</button>
        </div>
      </div>
      <div style="padding: 14px 16px;">
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 14px;">
          <div style="background: var(--bg-app); border: 1px solid var(--border-light); border-radius: var(--radius-md); padding: 12px; text-align: center;">
            <div style="font-size: 0.66rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: var(--text-muted); margin-bottom: 4px;">Plan/Prd Qty (Base)</div>
            <div style="font-family: 'JetBrains Mono', monospace; font-size: 1.2rem; font-weight: 800; color: var(--text-primary);">${fmt(baseOrderQty)}</div>
          </div>
          <div style="background: var(--accent-soft); border: 1px solid var(--accent-border); border-radius: var(--radius-md); padding: 12px; text-align: center;">
            <div style="font-size: 0.66rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: var(--accent-primary); margin-bottom: 4px;">Order Qty (Editable)</div>
            <input type="number" class="plan-input bom-plan-input" data-entry="${esc(entry.id)}" value="${esc(userOrderQty)}" step="any" inputmode="decimal">
          </div>
        </div>
        <div class="bom-table">
          <div class="bom-table-head">
            <div>Material (MATERIAL DISC)</div>
            <div style="text-align: right;">BOM (JDM BOM QTY)</div>
          </div>
          ${materialRowsHtml}
        </div>
      </div>
      <div class="bom-meta-footer">
        <div class="bom-meta-item">
          <div class="lbl">Customer Name (CUSTOMER JDM)</div>
          <div class="val">${esc(customerJdm)}</div>
        </div>
        <div class="bom-meta-item">
          <div class="lbl">Material Description (SIZE)</div>
          <div class="val">${esc(cableSize)}</div>
        </div>
      </div>
    </div>`;
  }).join('');

  const labelTitle = selectedBomEntries.length === 1
    ? `${esc(selectedBomEntries[0].soKey)} · <span>${esc(selectedBomEntries[0].stage)}</span>`
    : `${selectedBomEntries.length} Job Stages Selected`;

  bomResultTitle.innerHTML = labelTitle;
  bomResultCount.textContent = `${totalMatchedMaterials} ${totalMatchedMaterials === 1 ? 'material' : 'materials'}`;

  if (!cardsHtml.trim()) {
    bomGrid.innerHTML = `<div class="empty"><div class="icon">📭</div><p>No matching materials found for selected job and stage.</p></div>`;
    bomDailyTotalContainer.innerHTML = '';
    return;
  }

  bomGrid.innerHTML = cardsHtml;

  document.querySelectorAll('.bom-plan-input').forEach(inp => {
    inp.addEventListener('input', e => {
      const targetId = e.target.dataset.entry;
      const newQty = parseFloat(e.target.value);
      const validQty = (!isNaN(newQty) && newQty >= 0) ? newQty : 0;

      const entryObj = selectedBomEntries.find(item => item.id === targetId);
      if (entryObj) {
        entryObj.userOrderQty = validQty;
      }
      BOM_PLAN_QTY_MAP.set(targetId, validQty);

      if (activeBomJobNo && bomOpSelect.value && `${activeBomJobNo}::${bomOpSelect.value}` === targetId) {
        bomOrderQtyInput.value = e.target.value;
      }

      document.querySelectorAll(`.bom-qty-cell[data-entry="${CSS.escape(targetId)}"]`).forEach(cell => {
        const bQty = parseFloat(cell.dataset.baseQty) || 0;
        const oQty = parseFloat(cell.dataset.orderQty) || 0;
        cell.textContent = fmt(oQty > 0 ? (bQty / oQty) * validQty : bQty);
      });

      renderBomDailyTotal();
    });
  });

  renderBomDailyTotal();
}

window.resetBomSearch = function() {
  activeBomJobNo = '';
  selectedBomEntries = [];
  BOM_PLAN_QTY_MAP.clear();
  bomInput.value = '';
  bomSuggestBox.classList.remove('open');
  bomOpSelect.innerHTML = '<option value="">— Select Job Number First —</option>';
  bomOpSelect.disabled = true;
  bomOrderQtyInput.value = '';
  bomOrderQtyInput.disabled = true;
  renderBomSelectedChips();
  renderBomResults();
};

bomInput.addEventListener('input', () => {
  const typed = cleanRefId(bomInput.value);
  if (activeBomJobNo && typed !== activeBomJobNo) {
    activeBomJobNo = '';
    bomOpSelect.innerHTML = '<option value="">— Select Job Number First —</option>';
    bomOpSelect.disabled = true;
    bomOrderQtyInput.value = '';
    bomOrderQtyInput.disabled = true;
  }
  renderBomSuggestions(bomInput.value);
});
bomInput.addEventListener('focus', () => {
  if (bomInput.value.trim() !== '') renderBomSuggestions(bomInput.value);
});
bomSuggestBox.addEventListener('click', e => {
  const item = e.target.closest('.suggest-item');
  if (!item) return;
  selectActiveBomJob(item.dataset.so);
});
document.addEventListener('click', e => { if (!document.getElementById('bomField').contains(e.target)) bomSuggestBox.classList.remove('open'); });
bomOpSelect.addEventListener('change', onBomStageChanged);

bomOrderQtyInput.addEventListener('input', () => {
  if (!activeBomJobNo || !bomOpSelect.value) return;
  const entryId = `${activeBomJobNo}::${bomOpSelect.value}`;
  const rawVal = bomOrderQtyInput.value;
  const parsed = parseFloat(rawVal);
  const validQty = (!isNaN(parsed) && parsed >= 0) ? parsed : 0;

  const entryObj = selectedBomEntries.find(item => item.id === entryId);
  if (entryObj) {
    entryObj.userOrderQty = validQty;
    BOM_PLAN_QTY_MAP.set(entryId, validQty);

    const cardInput = document.querySelector(`.bom-plan-input[data-entry="${CSS.escape(entryId)}"]`);
    if (cardInput && cardInput !== document.activeElement) {
      cardInput.value = rawVal;
    }

    document.querySelectorAll(`.bom-qty-cell[data-entry="${CSS.escape(entryId)}"]`).forEach(cell => {
      const bQty = parseFloat(cell.dataset.baseQty) || 0;
      const oQty = parseFloat(cell.dataset.orderQty) || 0;
      cell.textContent = fmt(oQty > 0 ? (bQty / oQty) * validQty : bQty);
    });

    renderBomDailyTotal();
  }
});

document.getElementById('bomSearchBtn').addEventListener('click', async () => {
  if (BOM_DATA.length === 0) await loadBomDataFromCSV();
  const val = cleanRefId(bomInput.value);
  if (!val) {
    renderBomSuggestions('');
    return;
  }

  let matchedJob = '';
  if (bomMap.has(val)) {
    matchedJob = val;
  } else {
    const exactCi = allBomKeys.find(so => so.toLowerCase() === val.toLowerCase());
    if (exactCi) {
      matchedJob = exactCi;
    } else {
      const partialMatches = allBomKeys.filter(so => so.toLowerCase().includes(val.toLowerCase()));
      if (partialMatches.length === 1) {
        matchedJob = partialMatches[0];
      }
    }
  }

  if (!matchedJob) {
    renderBomSuggestions(val);
    return;
  }

  if (activeBomJobNo !== matchedJob) {
    selectActiveBomJob(matchedJob);
  }
  if (bomOpSelect.value) {
    upsertBomEntry(matchedJob, bomOpSelect.value, bomOrderQtyInput.value);
  }
});

document.getElementById('bomResetBtn').addEventListener('click', resetBomSearch);
bomInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') {
    e.preventDefault();
    document.getElementById('bomSearchBtn').click();
  }
});


window.TC_APP.registerModule('bom', {
  label: 'BOM Module',
  navId: 'nav-bom',
  viewId: 'view-bom',
  noticeId: 'bomMaintenanceNotice',
  wrapId: 'bomContentWrap',
  onInit(app) {
    app.on('auth:login', ({ allowedViews, isAdmin }) => {
      if ((allowedViews.includes('bom') || isAdmin) && BOM_DATA.length === 0) {
        loadBomDataFromCSV();
      }
    });
    app.on('auth:updated', ({ allowedViews, prevViews }) => {
      if (!prevViews.includes('bom') && allowedViews.includes('bom') && BOM_DATA.length === 0) {
        loadBomDataFromCSV();
      }
    });
    app.on('admin:userSaved', ({ views }) => {
      if (views && views.includes('bom') && BOM_DATA.length === 0) {
        loadBomDataFromCSV();
      }
    });
  },
  onActivate() {
    if (BOM_DATA.length === 0) {
      loadBomDataFromCSV();
    }
  },
  onPrint() {
    const els = [bomGrid];
    if (bomDailyTotalContainer && bomDailyTotalContainer.innerHTML.trim() !== '') {
      els.push(bomDailyTotalContainer);
    }
    return {
      title: 'BILL OF MATERIALS (BOM)',
      subtitle: `BOM (${selectedBomEntries.length} Selected)`,
      printElements: els
    };
  }
});

})();
