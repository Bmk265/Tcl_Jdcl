/* ==========================================================
   THERMOCABLES PORTAL — CORE SHELL & MODULE REGISTRY
   Each module registers independently via window.TC_APP.registerModule()
   ========================================================== */
(function() {
"use strict";

/* --- MODULE REGISTRY & EVENT BUS --- */
const MODULES = new Map();
const LISTENERS = new Map();

window.TC_APP = {
  registerModule(key, config) {
    MODULES.set(key, {
      key,
      label: config.label || key,
      navId: config.navId || ('nav-' + key),
      viewId: config.viewId || ('view-' + key),
      noticeId: config.noticeId || (key + 'MaintenanceNotice'),
      wrapId: config.wrapId || (key + 'ContentWrap'),
      onInit: config.onInit || null,
      onActivate: config.onActivate || null,
      onUserChange: config.onUserChange || null,
      onPrint: config.onPrint || null,
      _initialized: false
    });
    // If DOM is already ready, initialize this module safely in isolation
    if (document.readyState !== 'loading') {
      safeInitModule(key);
    }
  },
  getModule(key) {
    return MODULES.get(key);
  },
  getAllModules() {
    return Array.from(MODULES.values());
  },
  on(event, handler) {
    if (!LISTENERS.has(event)) LISTENERS.set(event, []);
    LISTENERS.get(event).push(handler);
  },
  emit(event, payload) {
    const list = LISTENERS.get(event) || [];
    list.forEach(fn => {
      try {
        fn(payload);
      } catch (err) {
        console.error(`[TC_APP event "${event}" handler error]:`, err);
      }
    });
  },
  getAuth() {
    return {
      user: CURRENT_USER,
      role: CURRENT_ROLE,
      allowedViews: [...ALLOWED_VIEWS],
      isAdmin: isAdminUser()
    };
  },
  utils: {
    parseCSV,
    parseCSVLine,
    sanitizeEncodingText,
    decodeResponseTextSmart,
    fetchDirectFresh,
    normalizeColKey,
    cleanRefId,
    pickField,
    parseExcelBuffer,
    esc,
    fmt,
    parseNumSafe
  }
};

function renderModuleCrashBoundary(key, err) {
  const mod = MODULES.get(key);
  const wrapEl = mod ? document.getElementById(mod.wrapId) : document.getElementById(key + 'ContentWrap');
  if (wrapEl) {
    wrapEl.innerHTML = `
      <div class="module-error-box">
        <h4>⚠️ ${esc(mod ? mod.label : key)} encountered an isolated error</h4>
        <p>${esc(err && err.message ? err.message : 'Unexpected module error')}</p>
        <p style="margin-top:6px;font-size:0.75rem;">Other modules remain completely unaffected.</p>
      </div>
    `;
  }
}

function safeInitModule(key) {
  const mod = MODULES.get(key);
  if (!mod || mod._initialized) return;
  mod._initialized = true;
  if (typeof mod.onInit === 'function') {
    try {
      mod.onInit(window.TC_APP);
    } catch (err) {
      console.error(`[Module "${key}" init failed]:`, err);
      renderModuleCrashBoundary(key, err);
    }
  }
}

function safeActivateModule(key) {
  const mod = MODULES.get(key);
  if (!mod) return;
  safeInitModule(key);
  if (typeof mod.onActivate === 'function') {
    try {
      mod.onActivate(window.TC_APP);
    } catch (err) {
      console.error(`[Module "${key}" activate failed]:`, err);
      renderModuleCrashBoundary(key, err);
    }
  }
}

/* --- UNREGISTER ANY LEGACY SERVICE WORKERS & WIPE OFFLINE CACHES --- */
(async function cleanupOfflineCaches() {
  try {
    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      if (registrations.length > 0) {
        await Promise.all(registrations.map(reg => reg.unregister()));
      }
    }
    if ('caches' in window) {
      const keys = await caches.keys();
      if (keys.length > 0) {
        await Promise.all(keys.map(k => caches.delete(k)));
      }
    }
  } catch (err) {
    console.warn('[CacheCleanup] Warning:', err);
  }
})();

/* --- CONTINUOUS SNOWFALL ENGINE --- */
(function initSnowfall() {
  const canvas = document.getElementById('snowfallCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  let width = 0;
  let height = 0;
  let flakes = [];
  let animId = null;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const targetCount = Math.min(85, Math.max(38, Math.floor((width * height) / 14500)));
    while (flakes.length < targetCount) {
      flakes.push(createFlake(true));
    }
    if (flakes.length > targetCount) {
      flakes.length = targetCount;
    }
  }

  function createFlake(randomY) {
    const r = Math.random() * 3.1 + 1.4;
    return {
      x: Math.random() * (width || window.innerWidth),
      y: randomY ? Math.random() * (height || window.innerHeight) : -10,
      r: r,
      vy: 0.45 + (r / 4.5) * 1.15,
      vx: (Math.random() - 0.5) * 0.45,
      phase: Math.random() * Math.PI * 2,
      swayAmp: 0.25 + Math.random() * 0.55,
      swayFreq: 0.012 + Math.random() * 0.018,
      alpha: 0.55 + Math.random() * 0.4
    };
  }

  function step() {
    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.shadowColor = 'rgba(2, 132, 199, 0.35)';
    ctx.shadowBlur = 4;

    for (let i = 0; i < flakes.length; i++) {
      const f = flakes[i];
      f.phase += f.swayFreq;
      f.x += f.vx + Math.sin(f.phase) * f.swayAmp;
      f.y += f.vy;

      if (f.y > height + 8) {
        flakes[i] = createFlake(false);
        continue;
      }
      if (f.x > width + 8) f.x = -8;
      else if (f.x < -8) f.x = width + 8;

      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 255, 255, ${f.alpha.toFixed(2)})`;
      ctx.fill();
    }

    ctx.restore();
    animId = requestAnimationFrame(step);
  }

  window.addEventListener('resize', resize, { passive: true });
  resize();
  if (!animId) step();
})();

function hideGlobalLoader() {
  const loader = document.getElementById('globalLoader');
  if (loader) {
    loader.classList.add('hidden');
    loader.style.display = 'none';
  }
}

window.addEventListener('DOMContentLoaded', () => {
  setTimeout(hideGlobalLoader, 1500);
});

window.addEventListener('load', () => {
  setTimeout(hideGlobalLoader, 1500);
});

/* --- DIRECT NETWORK RELOAD (NO OFFLINE CACHE) --- */
window.forceHardRefresh = async function() {
  const toast = document.getElementById('updateToast');
  const toastText = document.getElementById('updateToastText');
  if (toastText) toastText.textContent = '🔄 Reloading latest version...';
  if (toast) {
    toast.style.display = 'flex';
    toast.classList.add('show');
  }

  try {
    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map(reg => reg.unregister()));
    }
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map(k => caches.delete(k)));
    }
  } catch (err) {
    console.warn('[Reload] Cleanup warning:', err);
  }

  const nextUrl = new URL(window.location.href);
  nextUrl.searchParams.set('v', Date.now());
  window.location.replace(nextUrl.toString());
};

let CURRENT_USER = '', CURRENT_ROLE = '', ALLOWED_VIEWS = [];
let loginStep = 1;

const ALL_MODULE_KEYS = ['home', 'jobcards', 'bom', 'drumreq', 'qccalc', 'gatepass'];

/* --- DEFAULT & PERSISTED USERS STORE --- */
const DEFAULT_USERS = {
  'admin':      { name: 'Administrator', dept: 'Administration', plant: 'Main Plant', phone: '', email: '', pass: 'Admin@Tcl',     role: 'Admin',      views: ['home', 'jobcards', 'bom', 'drumreq', 'qccalc', 'gatepass'] },
  'rakesh':     { name: 'Rakesh',        dept: 'Operations',     plant: 'Main Plant', phone: '', email: '', pass: 'Rakesh@Tcl',    role: 'Manager',    views: ['home', 'jobcards', 'bom', 'drumreq', 'gatepass'] },
  'rasheed':    { name: 'Rasheed',       dept: 'Operations',     plant: 'Main Plant', phone: '', email: '', pass: 'Rasheed@Tcl',   role: 'Manager',    views: ['home', 'jobcards', 'bom', 'drumreq', 'gatepass'] },
  'manikanta':  { name: 'Manikanta',     dept: 'Operations',     plant: 'Main Plant', phone: '', email: '', pass: 'Manikanta@Tcl', role: 'Manager',    views: ['home', 'jobcards', 'bom', 'drumreq', 'gatepass'] },
  'outer':      { name: 'Outer Line',    dept: 'Outer',          plant: 'Main Plant', phone: '', email: '', pass: '',              role: 'Outer',      views: ['home', 'jobcards', 'drumreq', 'gatepass'] },
  'insulation': { name: 'Insulation',    dept: 'Insulation',     plant: 'Main Plant', phone: '', email: '', pass: '',              role: 'Insulation', views: ['home', 'jobcards', 'drumreq', 'gatepass'] },
  'qc':         { name: 'QC Team',       dept: 'QC',             plant: 'Main Plant', phone: '', email: '', pass: '',              role: 'QC',         views: ['home', 'jobcards', 'drumreq', 'qccalc', 'gatepass'] },
  'production': { name: 'Production',    dept: 'Production',     plant: 'Main Plant', phone: '', email: '', pass: '',              role: 'Production', views: ['home', 'jobcards', 'drumreq', 'qccalc', 'gatepass'] }
};

function sanitizeViews(views) {
  if (!Array.isArray(views)) return [];
  return views.filter(v => ALL_MODULE_KEYS.includes(v));
}

function loadUsersStore() {
  const base = {};
  Object.keys(DEFAULT_USERS).forEach(k => {
    base[k] = { ...DEFAULT_USERS[k], views: [...DEFAULT_USERS[k].views] };
  });
  try {
    const saved = JSON.parse(localStorage.getItem('tc_users')) || {};
    Object.keys(saved).forEach(rawKey => {
      const k = String(rawKey || '').trim().toLowerCase();
      if (!k) return;
      const u = saved[rawKey];
      if (!u || typeof u !== 'object') return;
      base[k] = {
        name: u.name || k,
        dept: u.dept || 'General',
        plant: u.plant || 'Main Plant',
        phone: u.phone || '',
        email: u.email || '',
        pass: u.pass !== undefined ? u.pass : '',
        role: u.role !== undefined ? u.role : '',
        views: Array.isArray(u.views) ? sanitizeViews(u.views) : ['home', 'jobcards', 'drumreq', 'gatepass']
      };
    });
  } catch (e) {
    console.warn('Failed to load users:', e);
  }
  return base;
}

function saveUsersStore() {
  try {
    localStorage.setItem('tc_users', JSON.stringify(USERS));
    if (window.fbDB) {
      window.fbDB.ref('tc_users').set(USERS).catch(err => console.warn('Firebase users sync error:', err));
    }
  } catch (e) {
    console.warn('Failed to save users:', e);
  }
}

let USERS = loadUsersStore();

/* --- MAINTENANCE STATE --- */
const MAINT_SCOPES = [
  { key: 'app',      label: 'Whole App' },
  { key: 'home',     label: 'Home' },
  { key: 'jobcards', label: 'Job Cards' },
  { key: 'bom',      label: 'BOM' },
  { key: 'drumreq',  label: 'Drum Req' },
  { key: 'qccalc',   label: 'QC Calc' },
  { key: 'gatepass', label: 'Gate Pass' }
];

function getDefaultMaintenanceState() {
  return {
    app:      { active: false, remark: '' },
    home:     { active: false, remark: '' },
    jobcards: { active: false, remark: '' },
    bom:      { active: false, remark: '' },
    drumreq:  { active: false, remark: '' },
    qccalc:   { active: false, remark: '' },
    gatepass: { active: false, remark: '' }
  };
}

let MAINTENANCE_STATE = loadMaintenanceState();

function loadMaintenanceState() {
  const def = getDefaultMaintenanceState();
  try {
    const saved = JSON.parse(localStorage.getItem('tc_maintenance')) || {};
    MAINT_SCOPES.forEach(({ key }) => {
      if (saved[key] && typeof saved[key] === 'object') {
        def[key] = {
          active: Boolean(saved[key].active),
          remark: String(saved[key].remark || '')
        };
      }
    });
  } catch (e) {
    console.warn('Failed to load maintenance settings:', e);
  }
  return def;
}

function isAdminUser() {
  return CURRENT_ROLE === 'Admin' || CURRENT_USER === 'admin';
}

function renderMaintenanceUI() {
  const listEl = document.getElementById('maintenanceScopeList');
  const saveBtn = document.getElementById('maintSaveBtn');
  const badgeEl = document.getElementById('maintAccessBadge');
  const addWrap = document.getElementById('maintAdminAddWrap');
  const scopeSelect = document.getElementById('maintScopeSelect');

  const canEdit = isAdminUser();
  if (badgeEl) {
    badgeEl.textContent = canEdit ? 'Admin Editable' : 'Active Notices';
  }
  if (saveBtn) {
    saveBtn.style.display = canEdit ? 'block' : 'none';
  }

  const activeScopes = MAINT_SCOPES.filter(({ key }) => Boolean(MAINTENANCE_STATE[key] && MAINTENANCE_STATE[key].active));
  const inactiveScopes = MAINT_SCOPES.filter(({ key }) => !(MAINTENANCE_STATE[key] && MAINTENANCE_STATE[key].active));

  if (addWrap && scopeSelect) {
    if (canEdit && inactiveScopes.length > 0) {
      addWrap.style.display = 'flex';
      scopeSelect.innerHTML = inactiveScopes.map(({ key, label }) => `<option value="${key}">${esc(label)}</option>`).join('');
    } else {
      addWrap.style.display = 'none';
    }
  }

  if (listEl) {
    if (activeScopes.length === 0) {
      listEl.innerHTML = `<div style="font-size:0.8rem;color:var(--text-muted);text-align:center;padding:8px;">No modules currently under maintenance.</div>`;
    } else {
      listEl.innerHTML = activeScopes.map(({ key, label }) => {
        const item = MAINTENANCE_STATE[key] || { active: true, remark: '' };
        const badgeHtml = `<span class="maint-badge on">Maintenance ON</span>`;

        if (canEdit) {
          return `
            <div class="maint-row is-active" id="maint-row-${key}">
              <div class="maint-row-top">
                <div class="maint-scope-title">${esc(label)} ${badgeHtml}</div>
                <button type="button" class="maint-toggle-btn active" id="maint-btn-${key}" onclick="toggleMaintenanceScope('${key}')">
                  Disable
                </button>
              </div>
              <input type="text" class="maint-remark-input" id="maint-remark-${key}" value="${esc(item.remark)}" placeholder="Remarks for ${esc(label)} maintenance (optional)...">
            </div>
          `;
        }

        return `
          <div class="maint-row is-active">
            <div class="maint-row-top">
              <div class="maint-scope-title">${esc(label)} ${badgeHtml}</div>
            </div>
            ${item.remark ? `<div class="maint-remark-readonly">Remark: ${esc(item.remark)}</div>` : `<div class="maint-remark-readonly">Under maintenance</div>`}
          </div>
        `;
      }).join('');
    }
  }

  applyMaintenanceLocks();
}

function syncMaintenanceToFirebase() {
  localStorage.setItem('tc_maintenance', JSON.stringify(MAINTENANCE_STATE));
  if (window.fbDB) {
    window.fbDB.ref('tc_maintenance').set(MAINTENANCE_STATE).catch(err => console.warn('Firebase maintenance sync error:', err));
  }
}

window.enableSelectedMaintenanceScope = function() {
  if (!isAdminUser()) {
    alert('Only Admin can update maintenance mode.');
    return;
  }
  const scopeSelect = document.getElementById('maintScopeSelect');
  const key = scopeSelect ? scopeSelect.value : '';
  if (!key) return;
  if (!MAINTENANCE_STATE[key]) MAINTENANCE_STATE[key] = { active: false, remark: '' };
  MAINTENANCE_STATE[key].active = true;
  syncMaintenanceToFirebase();
  renderMaintenanceUI();
};

window.toggleMaintenanceScope = function(key) {
  if (!isAdminUser()) {
    alert('Only Admin can update maintenance mode.');
    return;
  }
  if (!MAINTENANCE_STATE[key]) MAINTENANCE_STATE[key] = { active: false, remark: '' };
  MAINTENANCE_STATE[key].active = !MAINTENANCE_STATE[key].active;

  const remarkInput = document.getElementById(`maint-remark-${key}`);
  if (remarkInput) {
    MAINTENANCE_STATE[key].remark = remarkInput.value;
  }
  syncMaintenanceToFirebase();
  renderMaintenanceUI();
};

window.saveMaintenanceSettings = function() {
  if (!isAdminUser()) {
    alert('Only Admin can update maintenance mode.');
    return;
  }
  MAINT_SCOPES.forEach(({ key }) => {
    const input = document.getElementById(`maint-remark-${key}`);
    if (!MAINTENANCE_STATE[key]) MAINTENANCE_STATE[key] = { active: false, remark: '' };
    if (input) {
      MAINTENANCE_STATE[key].remark = input.value.trim();
    }
  });
  syncMaintenanceToFirebase();
  renderMaintenanceUI();
  alert('Maintenance settings updated.');
};

function buildMaintenanceNoticeHtml(scopeLabel, remark) {
  const safeRemark = remark && remark.trim()
    ? `<div class="maintenance-remark-box"><b>Remark:</b> ${esc(remark.trim())}</div>`
    : `<div class="maintenance-remark-box">Scheduled maintenance is currently in progress. Please check back shortly.</div>`;
  return `
    <div class="maintenance-notice-card">
      <div class="maintenance-notice-icon">🛠️</div>
      <h3>${esc(scopeLabel)} Under Maintenance</h3>
      <p>This ${esc(scopeLabel.toLowerCase())} is temporarily paused for updates.</p>
      ${safeRemark}
      <div class="maintenance-actions">
        <button type="button" class="btn-reset" onclick="switchMainView('profile')">View Maintenance Status</button>
      </div>
    </div>
  `;
}

function applyMaintenanceLocks() {
  const globalBlock = document.getElementById('globalAppMaintenanceView');
  const appUnderMaint = Boolean(MAINTENANCE_STATE.app && MAINTENANCE_STATE.app.active) && !isAdminUser();

  const viewIds = ['view-home', 'view-jobcards', 'view-bom', 'view-drumreq', 'view-qccalc', 'view-gatepass', 'view-profile'];
  if (globalBlock) {
    if (appUnderMaint) {
      globalBlock.style.display = 'block';
      globalBlock.innerHTML = buildMaintenanceNoticeHtml('Thermocables Portal', MAINTENANCE_STATE.app.remark);
      viewIds.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.style.display = 'none';
      });
    } else {
      globalBlock.style.display = 'none';
      globalBlock.innerHTML = '';
      viewIds.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.style.display = '';
      });
    }
  }

  const moduleMap = [
    { key: 'home',     label: 'Home Module',     noticeId: 'homeMaintenanceNotice',     wrapId: 'homeContentWrap' },
    { key: 'jobcards', label: 'Job Cards Module', noticeId: 'jobcardsMaintenanceNotice', wrapId: 'jobcardsContentWrap' },
    { key: 'bom',      label: 'BOM Module',      noticeId: 'bomMaintenanceNotice',      wrapId: 'bomContentWrap' },
    { key: 'drumreq',  label: 'Drum Req Module', noticeId: 'drumreqMaintenanceNotice',  wrapId: 'drumreqContentWrap' },
    { key: 'qccalc',   label: 'QC Calc Module',  noticeId: 'qccalcMaintenanceNotice',   wrapId: 'qccalcContentWrap' },
    { key: 'gatepass', label: 'Gate Pass Module',noticeId: 'gatepassMaintenanceNotice', wrapId: 'gatepassContentWrap' }
  ];

  moduleMap.forEach(({ key, label, noticeId, wrapId }) => {
    const noticeEl = document.getElementById(noticeId);
    const wrapEl = document.getElementById(wrapId);
    const cfg = MAINTENANCE_STATE[key] || { active: false, remark: '' };
    const blocked = Boolean(cfg.active) && !isAdminUser();

    if (noticeEl && wrapEl) {
      if (blocked) {
        noticeEl.innerHTML = buildMaintenanceNoticeHtml(label, cfg.remark);
        wrapEl.style.display = 'none';
      } else {
        noticeEl.innerHTML = '';
        wrapEl.style.display = '';
      }
    }
  });
}


/* --- MODULE ACCESS & NAVIGATION HELPERS --- */
function getSelectedModuleAccessFromForm() {
  const checked = Array.from(document.querySelectorAll('.adm-mod-cb:checked')).map(cb => cb.value);
  return sanitizeViews(checked);
}

function setModuleAccessFormCheckboxes(views) {
  const allowed = sanitizeViews(views);
  document.querySelectorAll('.adm-mod-cb').forEach(cb => {
    cb.checked = allowed.includes(cb.value);
  });
}

function applyAllowedNavigation() {
  const effectiveViews = isAdminUser() ? ALL_MODULE_KEYS : ALLOWED_VIEWS;
  document.getElementById('nav-home').style.display = effectiveViews.includes('home') ? 'flex' : 'none';
  document.getElementById('nav-job').style.display = effectiveViews.includes('jobcards') ? 'flex' : 'none';
  document.getElementById('nav-bom').style.display = effectiveViews.includes('bom') ? 'flex' : 'none';
  document.getElementById('nav-drumreq').style.display = effectiveViews.includes('drumreq') ? 'flex' : 'none';
  document.getElementById('nav-qc').style.display = effectiveViews.includes('qccalc') ? 'flex' : 'none';
  document.getElementById('nav-gatepass').style.display = effectiveViews.includes('gatepass') ? 'flex' : 'none';

  const activeViewEl = document.querySelector('.view-section.active');
  if (activeViewEl && activeViewEl.id) {
    const activeKey = activeViewEl.id.replace('view-', '');
    if (activeKey !== 'profile' && !effectiveViews.includes(activeKey)) {
      const fallbackView = effectiveViews.includes('home') ? 'home' : (effectiveViews[0] || 'profile');
      switchMainView(fallbackView);
    }
  }
}


/* --- PROFILE CONTACT & ADMIN USER MANAGEMENT --- */
function renderProfileContactCard() {
  const uObj = USERS[CURRENT_USER] || {
    name: CURRENT_USER,
    dept: 'General',
    plant: 'Main Plant',
    phone: '',
    email: '',
    role: CURRENT_ROLE
  };

  const roleDisplay = uObj.role || 'Unassigned';

  document.getElementById('profileUsernameBadge').textContent = `@${CURRENT_USER}`;
  document.getElementById('profInfoName').textContent = uObj.name || CURRENT_USER;
  document.getElementById('profInfoDept').textContent = uObj.dept || '—';
  document.getElementById('profInfoPlant').textContent = uObj.plant || '—';
  document.getElementById('profInfoRole').textContent = roleDisplay;
  document.getElementById('profPhone').value = uObj.phone || '';
  document.getElementById('profEmail').value = uObj.email || '';

  const displayName = uObj.name || (CURRENT_USER.charAt(0).toUpperCase() + CURRENT_USER.slice(1));
  document.getElementById('profileHubAvatar').textContent = displayName.slice(0, 2).toUpperCase();
  document.getElementById('profileHubName').textContent = displayName;
  document.getElementById('profileHubSub').textContent = `${uObj.dept || 'General'} • ${uObj.plant || 'Main Plant'}`;
  document.getElementById('profileHubRole').textContent = roleDisplay;

  const welcomeEl = document.getElementById('welcomeName');
  if (welcomeEl) {
    welcomeEl.textContent = uObj.name || CURRENT_ROLE || CURRENT_USER;
  }
}

window.saveOwnProfileContact = function() {
  if (!CURRENT_USER || !USERS[CURRENT_USER]) return;
  const phone = document.getElementById('profPhone').value.trim();
  const email = document.getElementById('profEmail').value.trim();

  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    alert('Please enter a valid email address.');
    document.getElementById('profEmail').focus();
    return;
  }

  USERS[CURRENT_USER].phone = phone;
  USERS[CURRENT_USER].email = email;
  saveUsersStore();
  renderProfileContactCard();
  if (isAdminUser()) renderAdminUserList();
  alert('Profile contact details updated.');
};

window.resetAdminUserForm = function() {
  document.getElementById('adminEditOriginalUser').value = '';
  document.getElementById('adminUserFormModeTitle').textContent = '+ Create User';
  document.getElementById('adminCancelEditBtn').style.display = 'none';
  document.getElementById('adminSaveUserBtn').textContent = '+ Create User';

  document.getElementById('admUserName').value = '';
  document.getElementById('admUserUsername').value = '';
  document.getElementById('admUserUsername').disabled = false;
  document.getElementById('admUserDept').value = '';
  document.getElementById('admUserPlant').value = '';
  document.getElementById('admUserPhone').value = '';
  document.getElementById('admUserEmail').value = '';
  document.getElementById('admUserRole').value = '';
  document.getElementById('admUserPass').value = '';
  setModuleAccessFormCheckboxes(['home', 'jobcards', 'drumreq', 'gatepass']);
};

window.editAdminUser = function(username) {
  if (!isAdminUser()) return;
  const key = String(username || '').toLowerCase();
  const u = USERS[key];
  if (!u) return;

  document.getElementById('adminEditOriginalUser').value = key;
  document.getElementById('adminUserFormModeTitle').textContent = `Edit User: @${key}`;
  document.getElementById('adminCancelEditBtn').style.display = 'inline-block';
  document.getElementById('adminSaveUserBtn').textContent = 'Save User Changes';

  document.getElementById('admUserName').value = u.name || '';
  document.getElementById('admUserUsername').value = key;
  document.getElementById('admUserUsername').disabled = (key === 'admin');
  document.getElementById('admUserDept').value = u.dept || '';
  document.getElementById('admUserPlant').value = u.plant || '';
  document.getElementById('admUserPhone').value = u.phone || '';
  document.getElementById('admUserEmail').value = u.email || '';
  document.getElementById('admUserRole').value = u.role || '';
  document.getElementById('admUserPass').value = u.pass || '';
  setModuleAccessFormCheckboxes(u.views || []);

  document.getElementById('admUserName').focus();
};

window.deleteAdminUser = function(username) {
  if (!isAdminUser()) return;
  const key = String(username || '').toLowerCase();
  if (key === 'admin') {
    alert('Primary admin account cannot be deleted.');
    return;
  }
  if (key === CURRENT_USER) {
    alert('You cannot delete the currently active logged-in account.');
    return;
  }
  if (!confirm(`Delete user "@${key}"?`)) return;

  delete USERS[key];
  saveUsersStore();
  renderAdminUserList();
};

window.saveAdminUser = function() {
  if (!isAdminUser()) {
    alert('Only Admin can manage users.');
    return;
  }

  const origKey = document.getElementById('adminEditOriginalUser').value.trim().toLowerCase();
  const name = document.getElementById('admUserName').value.trim();
  const username = document.getElementById('admUserUsername').value.trim().toLowerCase();
  const dept = document.getElementById('admUserDept').value.trim() || 'General';
  const plant = document.getElementById('admUserPlant').value.trim() || 'Main Plant';
  const phone = document.getElementById('admUserPhone').value.trim();
  const email = document.getElementById('admUserEmail').value.trim();
  const role = document.getElementById('admUserRole').value;
  const pass = document.getElementById('admUserPass').value;
  const selectedViews = getSelectedModuleAccessFromForm();

  if (!name) {
    alert('Please enter the user\'s Name.');
    document.getElementById('admUserName').focus();
    return;
  }
  if (!username || !/^[a-z0-9_.-]+$/.test(username)) {
    alert('Please enter a valid username (letters, numbers, dot, underscore, hyphen).');
    document.getElementById('admUserUsername').focus();
    return;
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    alert('Please enter a valid email address.');
    document.getElementById('admUserEmail').focus();
    return;
  }
  if (!origKey && USERS[username]) {
    alert(`Username "@${username}" already exists.`);
    return;
  }
  if (origKey && origKey !== username && USERS[username]) {
    alert(`Username "@${username}" already exists.`);
    return;
  }

  const targetKey = origKey || username;
  if (origKey && origKey !== username && origKey !== 'admin') {
    delete USERS[origKey];
  }

  const existing = USERS[targetKey] || {};
  const finalRole = targetKey === 'admin' ? 'Admin' : role;
  const finalViews = targetKey === 'admin' ? [...ALL_MODULE_KEYS] : selectedViews;

  USERS[targetKey] = {
    name,
    dept,
    plant,
    phone,
    email,
    pass: pass !== undefined ? pass : (existing.pass || ''),
    role: finalRole,
    views: finalViews
  };

  saveUsersStore();
  if (targetKey === CURRENT_USER) {
    CURRENT_ROLE = USERS[targetKey].role;
    ALLOWED_VIEWS = [...USERS[targetKey].views];
    applyAllowedNavigation();
    renderProfileContactCard();
  }
  window.TC_APP.emit('admin:userSaved', { username: targetKey, views: finalViews });
  renderAdminUserList();
  resetAdminUserForm();
  alert(origKey ? `User "@${targetKey}" updated.` : `User "@${targetKey}" created.`);
};

function renderAdminUserList() {
  const card = document.getElementById('adminUserMgmtCard');
  const listEl = document.getElementById('adminUserList');
  const badge = document.getElementById('adminUserCountBadge');
  if (!card || !listEl) return;

  if (!isAdminUser()) {
    card.style.display = 'none';
    return;
  }

  card.style.display = 'block';
  const keys = Object.keys(USERS).sort();
  if (badge) badge.textContent = `${keys.length} Users`;

  listEl.innerHTML = keys.map(k => {
    const u = USERS[k];
    const contactBits = [u.phone, u.email].filter(Boolean).join(' • ');
    const modsText = (u.views && u.views.length) ? u.views.join(', ') : 'None';
    const roleText = u.role || 'Unassigned';
    const delBtn = k === 'admin'
      ? ''
      : `<button type="button" class="btn-mini-del" onclick="deleteAdminUser('${esc(k)}')">Delete</button>`;

    return `
      <div class="admin-user-card">
        <div class="admin-user-card-info">
          <div class="admin-user-card-name">
            <span>${esc(u.name || k)}</span>
            <span style="font-size:0.74rem;color:var(--text-muted);font-weight:600;">@${esc(k)}</span>
            <span class="admin-user-role-tag">${esc(roleText)}</span>
          </div>
          <div class="admin-user-card-sub">${esc(u.dept || 'General')} • ${esc(u.plant || 'Main Plant')}</div>
          <div class="admin-user-card-sub">Modules: ${esc(modsText)}</div>
          ${contactBits ? `<div class="admin-user-card-sub">${esc(contactBits)}</div>` : ''}
        </div>
        <div class="admin-user-actions">
          <button type="button" class="btn-mini-edit" onclick="editAdminUser('${esc(k)}')">Edit</button>
          ${delBtn}
        </div>
      </div>
    `;
  }).join('');
}


/* --- BANNER STATE --- */
let BANNERS = JSON.parse(localStorage.getItem('tc_banners')) || [];
let CURRENT_BANNER_IDX = 0;
let BANNER_INTERVAL = null;


/* ---- LOGIN & REGISTRATION ---- */
window.setAuthMode = function(mode) {
  const isReg = mode === 'register';
  document.getElementById('modeLoginBtn').classList.toggle('active', !isReg);
  document.getElementById('modeRegisterBtn').classList.toggle('active', isReg);
  document.getElementById('loginFormWrap').style.display = isReg ? 'none' : 'block';
  document.getElementById('registerFormWrap').style.display = isReg ? 'block' : 'none';
  document.getElementById('authSubtitle').textContent = isReg
    ? 'Register a new account with your plant & department details.'
    : 'Enter your credentials to access your modules.';
  document.getElementById('loginError').style.display = 'none';
  document.getElementById('loginSuccess').style.display = 'none';
};

function resetLoginStep(){
  loginStep = 1;
  document.getElementById('loginPass').style.display = 'none';
  document.getElementById('loginPass').value = '';
  document.getElementById('loginBtn').textContent = 'Next';
  document.getElementById('loginError').style.display = 'none';
}

window.handleLogin = function() {
  const u = document.getElementById('loginUser').value.trim().toLowerCase();
  const p = document.getElementById('loginPass').value;
  const err = document.getElementById('loginError');
  const passInput = document.getElementById('loginPass');

  if (loginStep === 1) {
    if (USERS[u]) {
      if (!USERS[u].pass) {
        completeLogin(u);
      } else {
        passInput.style.display = 'block';
        passInput.focus();
        document.getElementById('loginBtn').textContent = 'Sign In';
        loginStep = 2;
        err.style.display = 'none';
      }
    } else {
      err.textContent = 'Invalid Username';
      err.style.display = 'block';
    }
  } else {
    if (USERS[u] && p === USERS[u].pass) {
      completeLogin(u);
    } else {
      err.textContent = 'Invalid Password';
      err.style.display = 'block';
    }
  }
};

window.handleRegister = function() {
  const name = document.getElementById('regName').value.trim();
  const dept = document.getElementById('regDept').value.trim();
  const plant = document.getElementById('regPlant').value.trim();
  const username = document.getElementById('regUsername').value.trim().toLowerCase();
  const pass = document.getElementById('regPass').value;
  const confirmPass = document.getElementById('regConfirmPass').value;

  const err = document.getElementById('loginError');
  const ok = document.getElementById('loginSuccess');
  err.style.display = 'none';
  ok.style.display = 'none';

  if (!name || !dept || !plant || !username || !pass || !confirmPass) {
    err.textContent = 'Please fill in all registration fields.';
    err.style.display = 'block';
    return;
  }
  if (!/^[a-z0-9_.-]+$/.test(username)) {
    err.textContent = 'Username can only contain letters, numbers, dot, underscore, or hyphen.';
    err.style.display = 'block';
    return;
  }
  if (USERS[username]) {
    err.textContent = 'This username is already taken.';
    err.style.display = 'block';
    return;
  }
  if (pass.length < 4) {
    err.textContent = 'Password must be at least 4 characters.';
    err.style.display = 'block';
    return;
  }
  if (pass !== confirmPass) {
    err.textContent = 'Password and Confirm Password do not match.';
    err.style.display = 'block';
    return;
  }

  USERS[username] = {
    name,
    dept,
    plant,
    phone: '',
    email: '',
    pass,
    role: '',
    views: ['home', 'jobcards', 'drumreq', 'gatepass']
  };
  saveUsersStore();

  document.getElementById('regName').value = '';
  document.getElementById('regDept').value = '';
  document.getElementById('regPlant').value = '';
  document.getElementById('regUsername').value = '';
  document.getElementById('regPass').value = '';
  document.getElementById('regConfirmPass').value = '';

  ok.textContent = `Registration successful for @${username}. Signing you in...`;
  ok.style.display = 'block';
  setTimeout(() => completeLogin(username), 450);
};

/* --- LIVE FIREBASE SYNC LAYER --- */

let FB_SYNC_INITIALIZED = false;
function initFirebaseLiveSync() {
  if (!window.fbDB || FB_SYNC_INITIALIZED) return;
  FB_SYNC_INITIALIZED = true;

  window.fbDB.ref('tc_users').on('value', (snap) => {
    const val = snap.val();
    if (val && typeof val === 'object') {
      localStorage.setItem('tc_users', JSON.stringify(val));
      USERS = loadUsersStore();
      if (CURRENT_USER) {
        if (!USERS[CURRENT_USER]) {
          handleLogout();
          return;
        }
        const prevRole = CURRENT_ROLE;
        const prevViews = [...ALLOWED_VIEWS];
        CURRENT_ROLE = USERS[CURRENT_USER].role || '';
        ALLOWED_VIEWS = sanitizeViews(USERS[CURRENT_USER].views || []);

        if (isAdminUser()) {
          const ap = document.getElementById('adminPanel');
          if (ap) ap.style.display = 'block';
          const pbt = document.getElementById('profileBannerTile');
          if (pbt) pbt.style.display = 'flex';
          loadAdminSettings();
          renderAdminUserList();
        } else {
          const ap = document.getElementById('adminPanel');
          if (ap) ap.style.display = 'none';
          const pbt = document.getElementById('profileBannerTile');
          if (pbt) pbt.style.display = 'none';
          const aumc = document.getElementById('adminUserMgmtCard');
          if (aumc) aumc.style.display = 'none';
        }

        applyAllowedNavigation();
        renderProfileContactCard();
        renderMaintenanceUI();
        window.TC_APP.emit('auth:updated', {
          user: CURRENT_USER,
          role: CURRENT_ROLE,
          prevRole,
          allowedViews: [...ALLOWED_VIEWS],
          prevViews,
          isAdmin: isAdminUser()
        });
      }
    } else {
      window.fbDB.ref('tc_users').set(USERS).catch(() => {});
    }
  });

  window.fbDB.ref('tc_maintenance').on('value', (snap) => {
    const val = snap.val();
    const normalized = getDefaultMaintenanceState();
    if (val && typeof val === 'object') {
      MAINT_SCOPES.forEach(({ key }) => {
        if (val[key] && typeof val[key] === 'object') {
          normalized[key] = {
            active: Boolean(val[key].active),
            remark: String(val[key].remark || '')
          };
        }
      });
    }
    localStorage.setItem('tc_maintenance', JSON.stringify(normalized));
    MAINTENANCE_STATE = normalized;
    renderMaintenanceUI();
  });

  window.fbDB.ref('tc_banners').on('value', (snap) => {
    const rawVal = snap.val();
    let arr = [];
    if (Array.isArray(rawVal)) {
      arr = rawVal.filter(Boolean);
    } else if (rawVal && typeof rawVal === 'object') {
      arr = Object.values(rawVal).filter(Boolean);
    }
    localStorage.setItem('tc_banners', JSON.stringify(arr));
    loadBanners();
    if (isAdminUser()) renderAdminBanners();
  });

  window.fbDB.ref('tc_settings').on('value', (snap) => {
    const val = snap.val();
    if (!val) return;
    if (val.company !== undefined) localStorage.setItem('tc_company', val.company);
    if (val.dept !== undefined) {
      localStorage.setItem('tc_dept', val.dept);
      window.TC_APP.emit('settings:deptChanged', val.dept);
    }
    if (val.prep !== undefined) localStorage.setItem('tc_prep', val.prep);
    if (val.ver !== undefined) localStorage.setItem('tc_ver', val.ver);
    if (isAdminUser()) loadAdminSettings();
  });

  window.fbDB.ref('tc_feedback').on('value', (snap) => {
    const rawVal = snap.val();
    let logs = [];
    if (Array.isArray(rawVal)) {
      logs = rawVal.filter(Boolean);
    } else if (rawVal && typeof rawVal === 'object') {
      logs = Object.values(rawVal).filter(Boolean);
    }
    localStorage.setItem('tc_feedback', JSON.stringify(logs));
    renderFeedbackHistory();
  });
}

function completeLogin(u) {
  CURRENT_USER = u;
  hideGlobalLoader();

  const userRec = USERS[u] || { role: '', views: ['home', 'jobcards', 'gatepass'] };
  CURRENT_ROLE = userRec.role || '';
  ALLOWED_VIEWS = Array.isArray(userRec.views) ? sanitizeViews(userRec.views) : ['home', 'jobcards', 'gatepass'];
  localStorage.setItem('tc_user', u);

  document.getElementById('loginScreen').style.display = 'none';
  document.getElementById('appContainer').style.display = 'block';

  renderProfileContactCard();
  applyAllowedNavigation();

  if (isAdminUser()) {
    const ap = document.getElementById('adminPanel');
    if (ap) ap.style.display = 'block';
    const pbt = document.getElementById('profileBannerTile');
    if (pbt) pbt.style.display = 'flex';
    loadAdminSettings();
    resetAdminUserForm();
    renderAdminUserList();
  } else {
    const ap = document.getElementById('adminPanel');
    if (ap) ap.style.display = 'none';
    const pbt = document.getElementById('profileBannerTile');
    if (pbt) pbt.style.display = 'none';
    const aumc = document.getElementById('adminUserMgmtCard');
    if (aumc) aumc.style.display = 'none';
  }

  renderMaintenanceUI();
  updateDashboardTime();
  loadBanners();

  window.TC_APP.emit('auth:login', {
    user: CURRENT_USER,
    role: CURRENT_ROLE,
    allowedViews: [...ALLOWED_VIEWS],
    isAdmin: isAdminUser()
  });

  if (ALLOWED_VIEWS.includes('home') || isAdminUser()) {
    switchMainView('home');
  } else if (ALLOWED_VIEWS.length > 0) {
    switchMainView(ALLOWED_VIEWS[0]);
  } else {
    switchMainView('profile');
  }

  initFirebaseLiveSync();
}

window.handleLogout = function() {
  localStorage.removeItem('tc_user');
  CURRENT_USER = '';
  CURRENT_ROLE = '';
  ALLOWED_VIEWS = [];
  document.getElementById('appContainer').style.display = 'none';
  document.getElementById('loginScreen').style.display = 'flex';
  document.getElementById('loginUser').value = '';
  setAuthMode('login');
  resetLoginStep();
};

document.getElementById('loginUser').addEventListener('keydown', e => { if (e.key === 'Enter') handleLogin(); });
document.getElementById('loginPass').addEventListener('keydown', e => { if (e.key === 'Enter') handleLogin(); });
document.getElementById('loginUser').addEventListener('input', () => { if (loginStep === 2) resetLoginStep(); });


/* --- PROMOTIONAL BANNERS --- */
function loadBanners() {
  BANNERS = JSON.parse(localStorage.getItem('tc_banners')) || [];
  if (BANNER_INTERVAL) {
    clearInterval(BANNER_INTERVAL);
    BANNER_INTERVAL = null;
  }

  const bannerEl = document.getElementById('promoBanner');
  if (!BANNERS || BANNERS.length === 0) {
    bannerEl.style.display = 'none';
    return;
  }

  if (CURRENT_BANNER_IDX >= BANNERS.length) CURRENT_BANNER_IDX = 0;
  bannerEl.style.display = 'flex';
  renderBannerSlide();

  if (BANNERS.length > 1) {
    BANNER_INTERVAL = setInterval(() => {
      CURRENT_BANNER_IDX = (CURRENT_BANNER_IDX + 1) % BANNERS.length;
      renderBannerSlide();
    }, 3000);
  }
}

function renderBannerSlide() {
  const bannerEl = document.getElementById('promoBanner');
  if (!BANNERS || BANNERS.length === 0) {
    bannerEl.style.display = 'none';
    return;
  }
  const b = BANNERS[CURRENT_BANNER_IDX] || BANNERS[0];
  const hasImage = Boolean(b.image);
  const hasTitle = Boolean(b.title && b.title.trim() !== '');
  const hasLink = Boolean(b.link && b.link.trim() !== '');

  if (hasImage) {
    bannerEl.style.backgroundImage = `url('${b.image}')`;
    bannerEl.style.backgroundSize = 'cover';
    bannerEl.style.backgroundPosition = 'center';
  } else {
    bannerEl.style.backgroundImage = 'linear-gradient(135deg, #0f172a 0%, #0369a1 55%, #0284c7 100%)';
    bannerEl.style.backgroundSize = '';
    bannerEl.style.backgroundPosition = '';
  }

  const overlayHtml = hasTitle ? '<div class="promo-banner-overlay"></div>' : '';
  const titleHtml = hasTitle ? `<div class="promo-banner-content">${esc(b.title)}</div>` : '';
  const linkBadgeHtml = hasLink ? `<div class="promo-banner-link-badge" title="Open Link">↗</div>` : '';

  let dotsHtml = '';
  if (BANNERS.length > 1) {
    dotsHtml = `<div class="promo-banner-dots">` + BANNERS.map((_, i) =>
      `<span class="promo-banner-dot ${i === CURRENT_BANNER_IDX ? 'active' : ''}"></span>`
    ).join('') + `</div>`;
  }

  bannerEl.innerHTML = overlayHtml + titleHtml + linkBadgeHtml + dotsHtml;
  bannerEl.style.cursor = (hasLink || BANNERS.length > 1) ? 'pointer' : 'default';
}

window.handleBannerClick = function() {
  if (!BANNERS || BANNERS.length === 0) return;
  const b = BANNERS[CURRENT_BANNER_IDX] || BANNERS[0];
  if (b.link && b.link.trim() !== '') {
    let url = b.link.trim();
    if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
    window.open(url, '_blank', 'noopener,noreferrer');
  } else if (BANNERS.length > 1) {
    CURRENT_BANNER_IDX = (CURRENT_BANNER_IDX + 1) % BANNERS.length;
    renderBannerSlide();
  }
};

window.openBannerModal = function(e) {
  if (e) e.stopPropagation();
  if (!isAdminUser()) return;
  renderAdminBanners();
  document.getElementById('bannerModal').classList.add('open');
};

window.closeBannerModal = function(e) {
  if (e && e.target !== document.getElementById('bannerModal') && !e.target.classList.contains('modal-close')) return;
  document.getElementById('bannerModal').classList.remove('open');
};

function renderAdminBanners() {
  const listEl = document.getElementById('adminBannerList');
  if (!listEl) return;
  if (BANNERS.length === 0) {
    listEl.innerHTML = '<div style="font-size:0.85rem;color:var(--text-muted);text-align:center;">No active banners.</div>';
    return;
  }
  listEl.innerHTML = BANNERS.map((b, idx) => `
    <div class="admin-banner-item">
      <div style="display:flex;align-items:center;gap:10px;flex:1;min-width:0;padding-right:10px;">
        ${b.image ? `<img src="${b.image}" class="admin-banner-thumb" alt="Banner">` : ''}
        <div style="min-width:0;flex:1;">
          <div style="font-weight:700;color:var(--text-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${b.title ? esc(b.title) : '<span style="color:var(--text-muted);font-style:italic;">Image-Only Banner</span>'}</div>
          ${b.link ? `<div style="font-size:0.75rem;color:var(--accent-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(b.link)}</div>` : ''}
        </div>
      </div>
      <button onclick="removeBanner(${idx})" style="background:var(--danger-bg);color:var(--danger-text);border:1px solid #fecaca;padding:5px 10px;border-radius:8px;font-weight:700;font-size:0.75rem;cursor:pointer;flex-shrink:0;">Delete</button>
    </div>
  `).join('');
}

function compressBannerImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = (ev) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const MAX_W = 1200;
        const MAX_H = 520;
        let w = img.width;
        let h = img.height;
        if (w > MAX_W || h > MAX_H) {
          const ratio = Math.min(MAX_W / w, MAX_H / h);
          w = Math.round(w * ratio);
          h = Math.round(h * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });
}

window.addBanner = async function() {
  const titleEl = document.getElementById('setBannerText');
  const fileEl = document.getElementById('setBannerFile');
  const linkEl = document.getElementById('setBannerLink');

  const title = titleEl.value.trim();
  const link = linkEl.value.trim();
  const file = fileEl.files && fileEl.files[0];

  if (!title && !file) {
    alert('Please provide at least a banner title or upload an image.');
    return;
  }

  let imageData = '';
  if (file) {
    try {
      imageData = await compressBannerImage(file);
    } catch (err) {
      alert('Could not process the selected image. Please try another image.');
      return;
    }
  }

  BANNERS.push({ title, image: imageData, link });
  try {
    localStorage.setItem('tc_banners', JSON.stringify(BANNERS));
    if (window.fbDB) {
      window.fbDB.ref('tc_banners').set(BANNERS).catch(err => console.warn('Firebase banner sync error:', err));
    }
  } catch (e) {
    BANNERS.pop();
    alert('Storage limit reached. Please delete an older banner or upload a smaller image.');
    return;
  }

  titleEl.value = '';
  fileEl.value = '';
  linkEl.value = '';

  CURRENT_BANNER_IDX = BANNERS.length - 1;
  renderAdminBanners();
  loadBanners();
};

window.removeBanner = function(idx) {
  BANNERS.splice(idx, 1);
  localStorage.setItem('tc_banners', JSON.stringify(BANNERS));
  if (window.fbDB) {
    window.fbDB.ref('tc_banners').set(BANNERS).catch(err => console.warn('Firebase banner sync error:', err));
  }
  CURRENT_BANNER_IDX = 0;
  renderAdminBanners();
  loadBanners();
};

/* --- FEEDBACK / ISSUE MODAL --- */
window.openFeedbackModal = function(e) {
  if (e) e.stopPropagation();
  renderFeedbackHistory();
  document.getElementById('feedbackModal').classList.add('open');
};

window.closeFeedbackModal = function(e) {
  if (e && e.target !== document.getElementById('feedbackModal') && !e.target.classList.contains('modal-close')) return;
  document.getElementById('feedbackModal').classList.remove('open');
};

window.submitFeedback = function() {
  const type = document.getElementById('fbType').value;
  const mod = document.getElementById('fbModule').value;
  const msg = document.getElementById('fbMessage').value.trim();

  if (!msg) {
    alert('Please enter details before submitting.');
    return;
  }

  const logs = JSON.parse(localStorage.getItem('tc_feedback')) || [];
  logs.unshift({
    user: CURRENT_USER || 'User',
    role: CURRENT_ROLE || 'Unassigned',
    type,
    module: mod,
    message: msg,
    time: new Date().toLocaleString()
  });

  localStorage.setItem('tc_feedback', JSON.stringify(logs.slice(0, 50)));
  if (window.fbDB) {
    window.fbDB.ref('tc_feedback').set(logs.slice(0, 50)).catch(err => console.warn('Firebase feedback sync error:', err));
  }
  document.getElementById('fbMessage').value = '';
  renderFeedbackHistory();
  alert('Thank you! Your submission has been saved.');
};

function renderFeedbackHistory() {
  const container = document.getElementById('feedbackHistoryList');
  if (!container) return;
  const logs = JSON.parse(localStorage.getItem('tc_feedback')) || [];
  if (logs.length === 0) {
    container.innerHTML = '';
    return;
  }
  container.innerHTML = `<div style="font-size:0.72rem;font-weight:800;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.06em;margin-top:4px;">Recent Submissions</div>` +
    logs.slice(0, 5).map(item => `
      <div class="feedback-log-item">
        <div class="feedback-log-meta">
          <span>${esc(item.type)} • ${esc(item.module)}</span>
          <span>${esc(item.time)}</span>
        </div>
        <div style="color:var(--text-primary);font-weight:500;">${esc(item.message)}</div>
      </div>
    `).join('');
}

/* --- QR MODAL --- */
window.openQrModal = function(e) {
  if (e) e.stopPropagation();
  const modal = document.getElementById('qrModal');
  const img = document.getElementById('qrCodeImage');
  const currentUrl = window.location.href;
  img.src = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(currentUrl)}`;
  modal.classList.add('open');
};

window.closeQrModal = function(e) {
  if (e && e.target !== document.getElementById('qrModal') && !e.target.classList.contains('modal-close')) return;
  document.getElementById('qrModal').classList.remove('open');
};


/* --- DATA LOADING --- */
function parseCSVLine(line) {
  const result = [];
  let cur = '', inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; }
      else { inQuotes = !inQuotes; }
    } else if (ch === ',' && !inQuotes) {
      result.push(cur.trim()); cur = '';
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

function sanitizeEncodingText(str) {
  return String(str ?? '')
    .replace(/\uFFFD/g, '±')
    .replace(/\+\/\-/g, '±');
}

function parseCSV(text) {
  const cleanText = sanitizeEncodingText(String(text || '').replace(/^\uFEFF/, ''));
  const lines = cleanText.split(/\r?\n/).filter(l => l.trim() !== '');
  if (lines.length < 2) return [];
  const headers = parseCSVLine(lines[0]).map(h => h.replace(/^\uFEFF/, '').trim());
  const data = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCSVLine(lines[i]);
    if (cols.length < 2) continue;
    const obj = {};
    headers.forEach((h, idx) => {
      if (h) obj[h] = (cols[idx] !== undefined && cols[idx] !== null) ? sanitizeEncodingText(String(cols[idx]).trim()) : '';
    });
    data.push(obj);
  }
  return data;
}

async function decodeResponseTextSmart(res) {
  const buf = await res.arrayBuffer();
  const utf8Text = new TextDecoder('utf-8', { fatal: false }).decode(buf);
  if (utf8Text.includes('\uFFFD')) {
    try {
      const winText = new TextDecoder('windows-1252').decode(buf);
      if (!winText.includes('\uFFFD')) return sanitizeEncodingText(winText);
    } catch (e) {}
  }
  return sanitizeEncodingText(utf8Text);
}

async function fetchDirectFresh(url) {
  const sep = url.includes('?') ? '&' : '?';
  const freshUrl = `${url}${sep}_t=${Date.now()}`;
  return fetch(freshUrl, {
    cache: 'no-store',
    headers: {
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      'Pragma': 'no-cache'
    }
  });
}

function normalizeColKey(k) {
  return String(k || '').replace(/^\uFEFF/, '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function cleanRefId(val) {
  return String(val ?? '').trim().replace(/^#+|#+$/g, '').trim();
}

function pickField(row, candidates) {
  if (!row || typeof row !== 'object') return '';
  for (const cand of candidates) {
    if (row[cand] !== undefined && row[cand] !== null && String(row[cand]).trim() !== '') {
      return String(row[cand]).trim();
    }
  }
  const normalizedMap = new Map();
  Object.keys(row).forEach(k => {
    normalizedMap.set(normalizeColKey(k), k);
  });
  for (const cand of candidates) {
    const matchedKey = normalizedMap.get(normalizeColKey(cand));
    if (matchedKey && row[matchedKey] !== undefined && row[matchedKey] !== null && String(row[matchedKey]).trim() !== '') {
      return String(row[matchedKey]).trim();
    }
  }
  return '';
}


function parseExcelBuffer(arrayBuffer) {
  if (typeof XLSX === 'undefined') return [];
  const wb = XLSX.read(arrayBuffer, { type: 'array' });
  const firstSheetName = wb.SheetNames[0];
  if (!firstSheetName) return [];
  const sheet = wb.Sheets[firstSheetName];
  return XLSX.utils.sheet_to_json(sheet, { defval: '' });
}


function updateDashboardTime() {
  const now = new Date();
  const hr = now.getHours();
  let greet = 'Good Evening,';
  if (hr < 12) greet = 'Good Morning,';
  else if (hr < 17) greet = 'Good Afternoon,';
  document.getElementById('dashGreeting').textContent = greet;
  document.getElementById('dashDate').textContent = now.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'short', day: 'numeric' });
}


window.switchMainView = function(viewName) {
  const effectiveViews = isAdminUser() ? ALL_MODULE_KEYS : ALLOWED_VIEWS;
  if (viewName !== 'profile' && !effectiveViews.includes(viewName)) {
    return;
  }

  document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
  const mod = MODULES.get(viewName);
  const navId = mod ? mod.navId : (viewName === 'profile' ? 'nav-profile' : 'nav-' + viewName);
  const activeNav = document.getElementById(navId);
  if (activeNav) activeNav.classList.add('active');

  document.querySelectorAll('.view-section').forEach(el => el.classList.remove('active'));
  const viewId = mod ? mod.viewId : ('view-' + viewName);
  const targetSection = document.getElementById(viewId);
  if (targetSection) targetSection.classList.add('active');

  if (viewName === 'profile') {
    renderProfileContactCard();
    if (isAdminUser()) renderAdminUserList();
    renderMaintenanceUI();
  } else {
    safeActivateModule(viewName);
  }

  applyMaintenanceLocks();
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

/* --- ADMIN SETTINGS --- */
function loadAdminSettings() {
  document.getElementById('setCompany').value = localStorage.getItem('tc_company') || 'THERMOCABLES LTD.';
  document.getElementById('setDept').value = localStorage.getItem('tc_dept') || 'QC DEPARTMENT';
  document.getElementById('setPrepBy').value = localStorage.getItem('tc_prep') || '';
  document.getElementById('setVerBy').value = localStorage.getItem('tc_ver') || '';
}

window.saveAdminSettings = function() {
  const settingsObj = {
    company: document.getElementById('setCompany').value.trim(),
    dept: document.getElementById('setDept').value.trim(),
    prep: document.getElementById('setPrepBy').value.trim(),
    ver: document.getElementById('setVerBy').value.trim()
  };
  localStorage.setItem('tc_company', settingsObj.company);
  localStorage.setItem('tc_dept', settingsObj.dept);
  localStorage.setItem('tc_prep', settingsObj.prep);
  localStorage.setItem('tc_ver', settingsObj.ver);
  if (window.fbDB) {
    window.fbDB.ref('tc_settings').set(settingsObj).catch(err => console.warn('Firebase settings sync error:', err));
  }
  alert('Settings Saved!');
};

function esc(s) {
  return sanitizeEncodingText(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function fmt(v) {
  if (v === null || v === undefined || isNaN(v)) return '—';
  const r = Number(v.toFixed(4));
  return r.toString();
}

function parseNumSafe(val) {
  if (val === null || val === undefined) return 0;
  const cleaned = String(val).replace(/,/g, '').replace(/[^0-9.-]/g, '');
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}


/* --- DECOUPLED PRINT / SAVE PDF DISPATCHER --- */
window.triggerPrint = function(event, mode) {
  if (event) event.preventDefault();
  document.body.classList.remove('printing-gatepass');
  document.querySelectorAll('.printable-card').forEach(el => el.classList.remove('printable-card'));

  const now = new Date();
  const dateStr = now.toLocaleDateString('en-GB');
  const timeStr = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

  document.getElementById('pCompany').textContent = localStorage.getItem('tc_company') || 'THERMOCABLES LTD.';
  document.getElementById('pDept').textContent = localStorage.getItem('tc_dept') || 'QC DEPARTMENT';
  document.getElementById('pPrepBy').textContent = localStorage.getItem('tc_prep') || '—';
  document.getElementById('pVerBy').textContent = localStorage.getItem('tc_ver') || '—';
  document.getElementById('pDate').textContent = dateStr;
  document.getElementById('pTime').textContent = timeStr;

  const printInputs = document.getElementById('printInputs');
  printInputs.innerHTML = '';

  const modeKeyMap = {
    'job': 'jobcards',
    'jobcards': 'jobcards',
    'bom': 'bom',
    'drumreq': 'drumreq',
    'qc': 'qccalc',
    'qccalc': 'qccalc',
    'gatepass': 'gatepass'
  };
  const targetKey = modeKeyMap[mode] || mode;
  const mod = MODULES.get(targetKey);

  if (mod && typeof mod.onPrint === 'function') {
    try {
      const result = mod.onPrint({ dateStr, timeStr, printInputs });
      if (result === false || (result && result.handled)) {
        return;
      }
      if (result) {
        if (result.title) document.getElementById('pDocTitle').textContent = result.title;
        if (result.subtitle) document.getElementById('pTestType').textContent = result.subtitle;
        if (Array.isArray(result.printElements)) {
          result.printElements.forEach(el => {
            if (el) el.classList.add('printable-card');
          });
        }
        if (result.inputsHtml) {
          printInputs.innerHTML = result.inputsHtml;
        }
      }
    } catch (err) {
      console.error(`[Print error in module "${targetKey}"]:`, err);
      alert('Unable to prepare print layout for this module.');
      return;
    }
  }

  window.addEventListener('afterprint', () => {
    document.querySelectorAll('.printable-card').forEach(el => el.classList.remove('printable-card'));
  }, { once: true });

  setTimeout(() => window.print(), 100);
};

/* --- INITIALIZATION --- */
window.addEventListener('DOMContentLoaded', () => {
  MODULES.forEach((_, key) => safeInitModule(key));
  initFirebaseLiveSync();
  const savedUser = localStorage.getItem('tc_user');
  if (savedUser && USERS[savedUser]) {
    completeLogin(savedUser);
  } else {
    hideGlobalLoader();
  }
});

})();