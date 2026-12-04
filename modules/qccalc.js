/* ==========================================================
   QC CALCULATOR MODULE — Independent Sandbox
   ========================================================== */
(function() {
"use strict";

/* --- QC CALCULATOR --- */
window.switchQcTab = function(tabName, ev) {
  document.querySelectorAll('.qc-tab-btn').forEach(btn => btn.classList.remove('active'));
  if (ev && ev.currentTarget) ev.currentTarget.classList.add('active');
  document.querySelectorAll('.qc-card').forEach(card => card.classList.remove('active'));
  const targetCard = document.getElementById('qc-card-' + tabName);
  if (targetCard) targetCard.classList.add('active');
};

window.switchCrMode = function(mode, ev) {
  if (ev) ev.preventDefault();
  const isIpqc = mode === 'ipqc';
  document.getElementById('btnCrModeIpqc').classList.toggle('active', isIpqc);
  document.getElementById('btnCrModeFqc').classList.toggle('active', !isIpqc);
  document.getElementById('cr-panel-ipqc').classList.toggle('active', isIpqc);
  document.getElementById('cr-panel-fqc').classList.toggle('active', !isIpqc);
};

window.calculateCRIpqc = function() {
  const spec = parseFloat(document.getElementById('ipqcSpecCR').value);
  const max = parseFloat(document.getElementById('ipqcMaxCR').value);
  const min = parseFloat(document.getElementById('ipqcMinCR').value);

  const outUnbal = document.getElementById('ipqcOutUnbalance');
  const outHigh = document.getElementById('ipqcOutHigh');
  const outLow = document.getElementById('ipqcOutLow');

  if (!isNaN(max) && !isNaN(min) && max > 0) {
    outUnbal.textContent = (((max - min) / max) * 100).toFixed(2);
  } else {
    outUnbal.textContent = '—';
  }

  if (!isNaN(spec) && !isNaN(max) && spec > 0) {
    outHigh.textContent = (((max - spec) / spec) * 100).toFixed(2);
  } else {
    outHigh.textContent = '—';
  }

  if (!isNaN(spec) && !isNaN(min) && spec > 0) {
    outLow.textContent = (((spec - min) / spec) * 100).toFixed(2);
  } else {
    outLow.textContent = '—';
  }

  const obs = parseFloat(document.getElementById('ipqcObsCR').value);
  const len = parseFloat(document.getElementById('ipqcLenCR').value);
  const temp = parseFloat(document.getElementById('ipqcTempCR').value);
  const outCal = document.getElementById('ipqcOutCalCR');

  if (!isNaN(obs) && !isNaN(len) && !isNaN(temp) && len > 0) {
    const denom = 1 + 0.004 * (temp - 20);
    if (denom > 0) {
      outCal.textContent = (obs * (1000 / len) * (1 / denom)).toFixed(4);
    } else {
      outCal.textContent = '—';
    }
  } else {
    outCal.textContent = '—';
  }
};

window.calculateCRCombined = function() {
  const alpha = parseFloat(document.getElementById('crMaterial').value) || 0.004;
  const spec = parseFloat(document.getElementById('specCR').value);
  const len = parseFloat(document.getElementById('lenCR').value);
  const minObs = parseFloat(document.getElementById('minCR').value);
  const maxObs = parseFloat(document.getElementById('maxCR').value);
  const temp = parseFloat(document.getElementById('tempCR').value);

  const outCalCR = document.getElementById('outCalCR');
  const outCalCRMin = document.getElementById('outCalCRMin');
  const outCrStatus = document.getElementById('outCrStatus');
  const cardCrStatus = document.getElementById('cardCrStatus');
  const outHighLow = document.getElementById('outHighLow');
  const cardCrHighLow = document.getElementById('cardCrHighLow');
  const outUnbalance = document.getElementById('outUnbalance');

  let calMax = NaN;
  let calMin = NaN;

  if (!isNaN(len) && !isNaN(temp) && len > 0) {
    const tempDenom = 1 + alpha * (temp - 20);
    if (tempDenom > 0) {
      if (!isNaN(maxObs) && maxObs > 0) {
        calMax = (maxObs * 1000) / (len * tempDenom);
      }
      if (!isNaN(minObs) && minObs > 0) {
        calMin = (minObs * 1000) / (len * tempDenom);
      }
    }
  }

  outCalCR.textContent = !isNaN(calMax) ? calMax.toFixed(4) : '—';
  outCalCRMin.textContent = !isNaN(calMin) ? calMin.toFixed(4) : '—';

  if (!isNaN(calMax) && !isNaN(spec) && spec > 0) {
    const diffPct = ((calMax - spec) / spec) * 100;
    const isHigh = calMax > spec;

    outCrStatus.textContent = isHigh ? 'CR HIGH' : 'CR LOW';
    outCrStatus.style.color = isHigh ? 'var(--danger-text)' : 'var(--success-text)';
    cardCrStatus.className = isHigh ? 'result-card warning' : 'result-card success';

    const absPct = Math.abs(diffPct).toFixed(2);
    outHighLow.textContent = isHigh ? `+${absPct}% (High)` : `-${absPct}% (Low)`;
    outHighLow.style.color = isHigh ? 'var(--danger-text)' : 'var(--success-text)';
    cardCrHighLow.className = isHigh ? 'result-card warning' : 'result-card success';
  } else {
    outCrStatus.textContent = '—';
    outCrStatus.style.color = '';
    cardCrStatus.className = 'result-card';
    outHighLow.textContent = '—';
    outHighLow.style.color = '';
    cardCrHighLow.className = 'result-card';
  }

  const refMax = !isNaN(calMax) ? calMax : maxObs;
  const refMin = !isNaN(calMin) ? calMin : minObs;
  if (!isNaN(refMax) && !isNaN(refMin) && refMax > 0) {
    const unbal = ((refMax - refMin) / refMax) * 100;
    outUnbalance.textContent = unbal.toFixed(2);
  } else {
    outUnbalance.textContent = '—';
  }
};

function calculateIR() {
  const irRead = parseFloat(document.getElementById('irReading').value), len = parseFloat(document.getElementById('irLength').value), coreD = parseFloat(document.getElementById('irCoreDia').value), condD = parseFloat(document.getElementById('irCondDia').value);
  const resOut = document.getElementById('irResultOut'), irConstOut = document.getElementById('irConstOut'), vrConstOut = document.getElementById('vrConstOut');
  if (!isNaN(irRead)) resOut.textContent = fmt(irRead * 1000000); else resOut.textContent = '—';
  if (!isNaN(irRead) && !isNaN(len) && !isNaN(coreD) && !isNaN(condD) && coreD > condD && condD > 0) {
    const logVal = Math.log10(coreD / condD);
    if (logVal > 0) { irConstOut.textContent = fmt((irRead * len) / (1000 * logVal)); vrConstOut.textContent = fmt((irRead * 1000000 * len) / (1000 * logVal)); }
    else { irConstOut.textContent = '—'; vrConstOut.textContent = '—'; }
  } else { irConstOut.textContent = '—'; vrConstOut.textContent = '—'; }
}
['irReading', 'irLength', 'irCoreDia', 'irCondDia'].forEach(id => document.getElementById(id).addEventListener('input', calculateIR));

function calculateCapacitance() {
  const capRead = parseFloat(document.getElementById('capReading').value), len = parseFloat(document.getElementById('capLength').value);
  document.getElementById('capResultOut').textContent = (!isNaN(capRead) && !isNaN(len) && len > 0) ? fmt((capRead / len) * 1000) : '—';
}
['capReading', 'capLength'].forEach(id => document.getElementById(id).addEventListener('input', calculateCapacitance));

function calculateHVFail() {
  const len = parseFloat(document.getElementById('hvLength').value), topCr = parseFloat(document.getElementById('hvTopCr').value), botCr = parseFloat(document.getElementById('hvBottomCr').value);
  const totOut = document.getElementById('hvTotalCrOut'), topOut = document.getElementById('hvTopSideOut'), botOut = document.getElementById('hvBottomSideOut');
  if (!isNaN(topCr) && !isNaN(botCr)) {
    const totalCr = topCr + botCr; totOut.textContent = fmt(totalCr);
    if (!isNaN(len) && len > 0 && totalCr > 0) { const f = len / totalCr; topOut.textContent = fmt(f * topCr); botOut.textContent = fmt(f * botCr); }
    else { topOut.textContent = '—'; botOut.textContent = '—'; }
  } else { totOut.textContent = '—'; topOut.textContent = '—'; botOut.textContent = '—'; }
}
['hvLength', 'hvTopCr', 'hvBottomCr'].forEach(id => document.getElementById(id).addEventListener('input', calculateHVFail));

function calculateThickness() {
  const tMin = parseFloat(document.getElementById('thickMin').value), tMax = parseFloat(document.getElementById('thickMax').value);
  if (!isNaN(tMin) && !isNaN(tMax) && tMax > 0) { document.getElementById('thickAvgOut').textContent = fmt((tMin + tMax) / 2); document.getElementById('thickConcOut').textContent = fmt((tMin / tMax) * 100); }
  else { document.getElementById('thickAvgOut').textContent = '—'; document.getElementById('thickConcOut').textContent = '—'; }
}
['thickMin', 'thickMax'].forEach(id => document.getElementById(id).addEventListener('input', calculateThickness));

function calculateBraid() {
  const d = parseFloat(document.getElementById('brD').value), D = parseFloat(document.getElementById('brBigD').value), N = parseFloat(document.getElementById('brN').value), M = parseFloat(document.getElementById('brM').value), L = parseFloat(document.getElementById('brL').value);
  const totOut = document.getElementById('brTotalWiresOut'), fOut = document.getElementById('brFOut'), covOut = document.getElementById('brCovOut');
  if (!isNaN(N) && !isNaN(M)) {
    const totalWires = N * M; totOut.textContent = fmt(totalWires);
    if (!isNaN(d) && !isNaN(D) && !isNaN(L) && L > 0) {
      const denom = 2 * Math.PI * (D + 2 * d);
      if (denom > 0) { const F = (totalWires * d) / (denom * Math.sin(Math.atan(denom / L))); fOut.textContent = fmt(F); covOut.textContent = fmt(((2 * F) - Math.pow(F, 2)) * 100); }
      else { fOut.textContent = '—'; covOut.textContent = '—'; }
    } else { fOut.textContent = '—'; covOut.textContent = '—'; }
  } else { totOut.textContent = '—'; fOut.textContent = '—'; covOut.textContent = '—'; }
}
['brD', 'brBigD', 'brN', 'brM', 'brL'].forEach(id => document.getElementById(id).addEventListener('input', calculateBraid));

const tensileShape = document.getElementById('tensileShape');
tensileShape.addEventListener('change', () => {
  document.getElementById('tubularInputs').style.display = tensileShape.value === 'tubular' ? 'block' : 'none';
  document.getElementById('dumbbellInputs').style.display = tensileShape.value === 'dumbbell' ? 'block' : 'none';
  calculateTensile();
});
function calculateTensile() {
  let area = NaN;
  if (tensileShape.value === 'tubular') { const dia = parseFloat(document.getElementById('tDia').value), thick = parseFloat(document.getElementById('tThick').value); if (!isNaN(dia) && !isNaN(thick)) area = Math.PI * (dia - thick) * thick; }
  else { const w = parseFloat(document.getElementById('dWidth').value), thick = parseFloat(document.getElementById('dThick').value); if (!isNaN(w) && !isNaN(thick)) area = w * thick; }
  const load = parseFloat(document.getElementById('tLoad').value), elong = parseFloat(document.getElementById('tElong').value), init = parseFloat(document.getElementById('tInit').value);
  const areaOut = document.getElementById('tAreaOut'), tsOut = document.getElementById('tTsOut'), elongOut = document.getElementById('tElongOut');
  if (!isNaN(area) && area > 0) { areaOut.textContent = fmt(area); tsOut.textContent = !isNaN(load) ? fmt(load / area) : '—'; }
  else { areaOut.textContent = '—'; tsOut.textContent = '—'; }
  elongOut.textContent = (!isNaN(elong) && !isNaN(init) && init > 0) ? fmt(((elong - init) / init) * 100) : '—';
}
['tDia', 'tThick', 'dWidth', 'dThick', 'tLoad', 'tElong', 'tInit'].forEach(id => document.getElementById(id).addEventListener('input', calculateTensile));

const hotSetShape = document.getElementById('hotSetShape');
hotSetShape.addEventListener('change', () => {
  document.getElementById('tubularHotInputs').style.display = hotSetShape.value === 'tubular' ? 'block' : 'none';
  document.getElementById('dumbbellHotInputs').style.display = hotSetShape.value === 'dumbbell' ? 'block' : 'none';
  calculateHotSet();
});
function calculateHotSet() {
  let weight = NaN;
  if (hotSetShape.value === 'tubular') { const cDia = parseFloat(document.getElementById('hCoreDia').value), condDia = parseFloat(document.getElementById('hCondDia').value); if (!isNaN(cDia) && !isNaN(condDia) && cDia >= condDia) weight = 0.7854 * (Math.pow(cDia, 2) - Math.pow(condDia, 2)) * 20; }
  else { const thick = parseFloat(document.getElementById('hThick').value), w = parseFloat(document.getElementById('hWidth').value); if (!isNaN(thick) && !isNaN(w)) weight = thick * w * 20; }
  const init = parseFloat(document.getElementById('hInit').value), elong = parseFloat(document.getElementById('hElong').value), cool = parseFloat(document.getElementById('hCool').value);
  document.getElementById('hWeightOut').textContent = (!isNaN(weight) && weight >= 0) ? fmt(weight) : '—';
  if (!isNaN(init) && init > 0) { document.getElementById('hHotOut').textContent = !isNaN(elong) ? fmt(((elong - init) / init) * 100) : '—'; document.getElementById('hPermOut').textContent = !isNaN(cool) ? fmt(((cool - init) / init) * 100) : '—'; }
  else { document.getElementById('hHotOut').textContent = '—'; document.getElementById('hPermOut').textContent = '—'; }
}
['hCoreDia', 'hCondDia', 'hThick', 'hWidth', 'hInit', 'hElong', 'hCool'].forEach(id => document.getElementById(id).addEventListener('input', calculateHotSet));

/* --- ARMOUR COVERAGE CALCULATOR --- */
window.calculateArmCov = function() {
  const cableDia = parseFloat(document.getElementById('covCableDia').value);
  const wireDia = parseFloat(document.getElementById('covWireDia').value);
  const lay = parseFloat(document.getElementById('covLay').value);
  const wires = parseFloat(document.getElementById('covWires').value);
  const outCov = document.getElementById('outCov');

  if (!isNaN(cableDia) && !isNaN(wireDia) && !isNaN(lay) && !isNaN(wires) && lay > 0) {
    const pitchCircumference = Math.PI * (cableDia + wireDia);
    const cosAlpha = Math.cos(Math.atan(pitchCircumference / lay));
    const denom = pitchCircumference * cosAlpha;
    if (denom > 0) {
      const cov = ((wireDia * wires) / denom) * 100;
      outCov.textContent = cov.toFixed(2);
    } else {
      outCov.textContent = '—';
    }
  } else {
    outCov.textContent = '—';
  }
};


window.TC_APP.registerModule('qccalc', {
  label: 'QC Calc Module',
  navId: 'nav-qc',
  viewId: 'view-qccalc',
  noticeId: 'qccalcMaintenanceNotice',
  wrapId: 'qccalcContentWrap',
  onPrint() {
    const activeCard = document.querySelector('.qc-card.active');
    if (!activeCard) return { title: 'QUALITY CONTROL TEST REPORT', subtitle: 'QC Report' };

    let testName = '';
    if (activeCard.id === 'qc-card-cr') {
      const isIpqc = document.getElementById('cr-panel-ipqc').classList.contains('active');
      testName = isIpqc ? 'CR Calc & Unbalance (IPQC)' : 'CR Calc & Unbalance (FQC)';
    } else {
      const activeBtn = document.querySelector('.qc-tab-btn.active');
      testName = activeBtn ? activeBtn.textContent : 'QC Test';
    }

    let inputsHtml = '<table class="print-inputs-table"><tr><th>Test Parameter / Input</th><th>Entered Value</th></tr>';
    let hasInputs = false;

    const targetContainer = (activeCard.id === 'qc-card-cr')
      ? activeCard.querySelector('.cr-subpanel.active')
      : activeCard;

    (targetContainer || activeCard).querySelectorAll('.input-group').forEach(grp => {
      if (grp.closest('div[style*="display:none"]')) return;
      const lbl = grp.querySelector('label');
      const inp = grp.querySelector('input, select');
      if (lbl && inp && inp.value.trim() !== '') {
        hasInputs = true;
        const labelClone = lbl.cloneNode(true);
        const hint = labelClone.querySelector('.unit-hint');
        const unitText = hint ? hint.textContent : '';
        if (hint) hint.remove();
        let valText = inp.value;
        if (inp.tagName === 'SELECT') valText = inp.options[inp.selectedIndex].text;
        inputsHtml += `<tr><td>${labelClone.textContent.trim()} ${unitText}</td><td><b>${valText}</b></td></tr>`;
      }
    });
    inputsHtml += '</table>';

    return {
      title: 'QUALITY CONTROL TEST REPORT',
      subtitle: testName,
      inputsHtml: hasInputs ? inputsHtml : ''
    };
  }
});

})();