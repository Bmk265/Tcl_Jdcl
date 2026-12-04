/* ==========================================================
   HOME MODULE — Independent Sandbox
   ========================================================== */
(function() {
"use strict";

/* --- KNOWLEDGE HUB --- */
const K_CONTENT = {
  '5s': { icon: '🏭', title: 'The 5S Methodology', body: `<p>5S is a systematic workplace organization method that creates a clean, safe, and highly efficient manufacturing environment.</p><h5>1. Seiri (Sort)</h5><p>Remove all unnecessary tools, scrap cables, and clutter from the shop floor.</p><h5>2. Seiton (Set in Order)</h5><p>Arrange necessary tools, dies, and bobbins in designated, clearly labeled locations.</p><h5>3. Seiso (Shine)</h5><p>Clean extruders, bunchers, and testing equipment daily to prevent contamination.</p><h5>4. Seiketsu (Standardize)</h5><p>Create visual SOPs and checklists for every shift.</p><h5>5. Shitsuke (Sustain)</h5><p>Maintain discipline through regular 5S audits and continuous team engagement.</p>` },
  'lean': { icon: '⚙️', title: 'Lean Manufacturing Principles', body: `<p>Lean focuses on maximizing customer value while minimizing waste (Muda).</p><h5>The 8 Wastes (DOWNTIME)</h5><ul><li><b>Defects:</b> Scrap wire, insulation pinholes, CR failures.</li><li><b>Overproduction:</b> Running excess length beyond job card requirements.</li><li><b>Waiting:</b> Machine downtime waiting for compounds or drums.</li><li><b>Non-Utilized Talent:</b> Not engaging operators in problem-solving.</li><li><b>Transportation:</b> Unnecessary movement of heavy drums between bays.</li><li><b>Inventory:</b> Excess raw copper or PVC sitting idle.</li><li><b>Motion:</b> Operators walking far to reach gauges or tools.</li><li><b>Extra Processing:</b> Over-specifying insulation thickness beyond IEC limits.</li></ul>` },
  'standards': { icon: '📜', title: 'IEC Cable Standards', body: `<table><tr><th>Standard</th><th>Application</th></tr><tr><td><b>IEC 60228</b></td><td>Conductors of insulated cables (Class 1, 2, 5, 6 &amp; CR limits at 20°C).</td></tr><tr><td><b>IEC 60502-1</b></td><td>Power cables with extruded insulation for 1 kV to 3 kV.</td></tr><tr><td><b>IEC 60502-2</b></td><td>Medium voltage power cables from 6 kV up to 30 kV.</td></tr><tr><td><b>IEC 60811</b></td><td>Common test methods for insulating and sheathing materials (Tensile, Hot Set).</td></tr><tr><td><b>IEC 60332</b></td><td>Tests on electric cables under fire conditions (Flame propagation).</td></tr></table>` },
  'formulas': { icon: '📐', title: 'Core Engineering Formulas', body: `<h5>1. Conductor Resistance at 20°C</h5><div class="formula-box">R₂₀ = R_obs × (1000 / L) × [ 1 / (1 + α × (T - 20)) ]</div><p>Where α = 0.004 /°C (Testing Register) or 0.00393 (IEC Copper).</p><h5>2. Insulation Resistance Constant (Ki)</h5><div class="formula-box">Ki = (IR_obs × L) / (1000 × log₁₀(D / d))</div><h5>3. Voltage Drop (Three-Phase)</h5><div class="formula-box">Vd = √3 × I × L × (R cosφ + X sinφ)</div>` },
  'construction': { icon: '🔌', title: 'Anatomy of a Power Cable', body: `<ul><li><b>Conductor:</b> Annealed plain or tinned copper / aluminium (Solid, Stranded, or Flexible).</li><li><b>Insulation:</b> XLPE, PVC, or EPR providing dielectric strength.</li><li><b>Inner Sheath / Bedding:</b> Extruded or taped layer protecting cores under armour.</li><li><b>Armouring:</b> Galvanized Steel Wire (GSW) or Strip (GSS) for mechanical protection.</li><li><b>Outer Sheath:</b> UV-resistant, FRLS, or LSZH PVC/PE jacket.</li></ul>` }
};

window.openKnowledge = function(topic) {
  const data = K_CONTENT[topic];
  if (!data) return;
  document.getElementById('modalIcon').textContent = data.icon;
  document.getElementById('modalTitle').textContent = data.title;
  document.getElementById('modalBody').innerHTML = data.body;
  document.getElementById('knowledgeModal').classList.add('open');
};

window.closeKnowledge = function(e) {
  if (e && e.target !== document.getElementById('knowledgeModal') && !e.target.classList.contains('modal-close')) return;
  document.getElementById('knowledgeModal').classList.remove('open');
};


window.TC_APP.registerModule('home', {
  label: 'Home Module',
  navId: 'nav-home',
  viewId: 'view-home',
  noticeId: 'homeMaintenanceNotice',
  wrapId: 'homeContentWrap'
});

})();