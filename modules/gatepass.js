/* ==========================================================
   GATE PASS MODULE — Independent Sandbox
   ========================================================== */
(function() {
"use strict";

const { esc } = window.TC_APP.utils;
const GP_STANDARD_COUNT = 27;

/* ---- Date/time formatting helpers ---- */
function formatDateForDisplay(isoDate) {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}

/* ---- Gate Pass UI: populate dropdowns, defaults, live preview ---- */
function initGatePassUI() {
  const hourSel = document.getElementById('gpHour');
  const minSel = document.getElementById('gpMinute');
  if (!hourSel || !minSel) return;
  if (hourSel.options.length > 0) return;

  for (let h = 1; h <= 12; h++) {
    const v = String(h).padStart(2, '0');
    const opt = document.createElement('option');
    opt.value = v;
    opt.textContent = v;
    hourSel.appendChild(opt);
  }
  for (let m = 0; m < 60; m++) {
    const v = String(m).padStart(2, '0');
    const opt = document.createElement('option');
    opt.value = v;
    opt.textContent = v;
    minSel.appendChild(opt);
  }

  syncGatePassClock();
  syncGatePassDate();

  const deptEl = document.getElementById('gpDept');
  deptEl.value = localStorage.getItem('tc_gp_dept') || localStorage.getItem('tc_dept') || 'PRODUCTION';
  deptEl.addEventListener('input', () => {
    localStorage.setItem('tc_gp_dept', deptEl.value);
    updateGatePassPreview();
  });

  document.getElementById('gpDate').addEventListener('change', updateGatePassPreview);
  document.getElementById('gpDate').addEventListener('input', updateGatePassPreview);
  hourSel.addEventListener('change', updateGatePassPreview);
  minSel.addEventListener('change', updateGatePassPreview);
  document.getElementById('gpAmPm').addEventListener('change', updateGatePassPreview);

  updateGatePassPreview();
}

function syncGatePassClock() {
  const hourSel = document.getElementById('gpHour');
  const minSel = document.getElementById('gpMinute');
  if (!hourSel || !minSel) return;
  const now = new Date();
  let h = now.getHours();
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  hourSel.value = String(h).padStart(2, '0');
  minSel.value = String(now.getMinutes()).padStart(2, '0');
  document.getElementById('gpAmPm').value = ampm;
}

function syncGatePassDate() {
  const dateEl = document.getElementById('gpDate');
  if (!dateEl || dateEl.value) return;
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  dateEl.value = `${yyyy}-${mm}-${dd}`;
}

function updateGatePassPreview() {
  const d = document.getElementById('gpDate').value;
  const h = document.getElementById('gpHour').value;
  const m = document.getElementById('gpMinute').value;
  const ap = document.getElementById('gpAmPm').value;

  const dateOut = document.getElementById('gpPreviewDate');
  const timeOut = document.getElementById('gpPreviewTime');
  const countOut = document.getElementById('gpPreviewCount');

  dateOut.textContent = d ? formatDateForDisplay(d) : 'not set';
  dateOut.classList.toggle('gp-preview-empty', !d);

  timeOut.textContent = (h && m && ap) ? `${h}:${m} ${ap}` : 'not set';
  timeOut.classList.toggle('gp-preview-empty', !(h && m && ap));

  if (countOut) {
    countOut.textContent = `${GP_STANDARD_COUNT} (3×9)`;
    countOut.classList.remove('gp-preview-empty');
  }
}


window.TC_APP.registerModule('gatepass', {
  label: 'Gate Pass Module',
  navId: 'nav-gatepass',
  viewId: 'view-gatepass',
  noticeId: 'gatepassMaintenanceNotice',
  wrapId: 'gatepassContentWrap',
  onInit(app) {
    app.on('auth:login', () => {
      initGatePassUI();
    });
    app.on('settings:deptChanged', (dept) => {
      const gpDeptEl = document.getElementById('gpDept');
      if (gpDeptEl && !localStorage.getItem('tc_gp_dept')) {
        gpDeptEl.value = dept || 'PRODUCTION';
        updateGatePassPreview();
      }
    });
  },
  onActivate() {
    initGatePassUI();
    syncGatePassClock();
    syncGatePassDate();
    updateGatePassPreview();
  },
  onPrint() {
    const deptEl = document.getElementById('gpDept');
    const dateEl = document.getElementById('gpDate');
    const hourEl = document.getElementById('gpHour');
    const minEl = document.getElementById('gpMinute');
    const ampmEl = document.getElementById('gpAmPm');

    [deptEl, dateEl].forEach(el => el.classList.remove('gp-invalid'));
    const rawDept = (deptEl.value || '').trim();
    const rawDate = dateEl.value;
    const hVal = hourEl.value;
    const mVal = minEl.value;
    const apVal = ampmEl.value;

    const missing = [];
    if (!rawDept) { deptEl.classList.add('gp-invalid'); missing.push('Department'); }
    if (!rawDate) { dateEl.classList.add('gp-invalid'); missing.push('Date'); }
    if (!hVal || !mVal || !apVal) { missing.push('Out Time'); }

    if (missing.length > 0) {
      alert(`Please fill in: ${missing.join(', ')}`);
      (missing[0] === 'Department' ? deptEl : dateEl).focus();
      return { handled: true };
    }

    const totalPasses = GP_STANDARD_COUNT;
    const rowCount = Math.ceil(totalPasses / 3);

    const company = esc((localStorage.getItem('tc_company') || 'THERMOCABLES LTD.').toUpperCase());
    const dept = esc(rawDept.toUpperCase());
    const formattedDate = formatDateForDisplay(rawDate);
    const formattedTime = `${hVal}:${mVal} ${apVal}`;

    document.body.classList.add('printing-gatepass');
    const gpArea = document.getElementById('gatePassPrintArea');
    gpArea.style.setProperty('--gp-rows', String(rowCount));
    gpArea.classList.toggle('gp-dense', rowCount > 9);

    let html = '';
    for (let i = 1; i <= totalPasses; i++) {
      html += `
        <div class="gate-pass-card">
          <div>
            <div class="gp-company">${company}</div>
            <div class="gp-dept">${dept}</div>
            <div class="gp-serial">GATE PASS #${String(i).padStart(2, '0')}</div>
            <div class="gp-datetime">
              <span>Date: ${esc(formattedDate)}</span>
              <span>Out: ${esc(formattedTime)}</span>
            </div>
          </div>
          <div class="gp-sig-area">
            <div class="gp-sig-line"></div>
            <div class="gp-sig-label">Authorized Signature</div>
          </div>
        </div>
      `;
    }
    gpArea.innerHTML = html;

    window.addEventListener('afterprint', () => {
      document.body.classList.remove('printing-gatepass');
    }, { once: true });

    setTimeout(() => window.print(), 100);
    return { handled: true };
  }
});

})();