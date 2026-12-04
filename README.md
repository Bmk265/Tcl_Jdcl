# Thermocables Portal — Modular Architecture

Each module is now completely decoupled into its own CSS and JavaScript sandbox so changes or errors in one module **never affect** any other module or the core app shell.

## Folder Structure

```text
├── index.html               # Lightweight HTML shell + links to core and modules
├── core/
│   ├── core.css             # Theme variables, login, topbar, bottom nav, modals, base print rules
│   └── core.js              # Auth, Firebase sync, maintenance locks, print dispatcher, TC_APP registry
└── modules/
    ├── home.css / .js       # Home dashboard & Industrial Knowledge Hub
    ├── jobcards.css / .js   # Job Cards search, operation filter & barcode generator
    ├── bom.css / .js        # BOM calculator, order qty scaling & combined summary
    ├── drumreq.css / .js    # Drum requirement calculator & daily totals
    ├── qccalc.css / .js     # All 9 QC calculators (CR IPQC/FQC, IR, Cap, HV, Thick, Braid, Tensile, HotSet, Armour)
    └── gatepass.css / .js   # 3x9 A4 Gate Pass generator & print grid
```

## How Isolation Works

1. **Separate Script Execution Contexts:** Every module lives in its own `.js` file wrapped in an IIFE (`(function(){ "use strict"; ... })();`). A syntax error or runtime bug in `modules/bom.js` will not stop `jobcards.js`, `drumreq.js`, `qccalc.js`, `gatepass.js`, or `core.js` from running.
2. **Error Boundaries:** `core.js` wraps every module's `onInit`, `onActivate`, and `onPrint` lifecycle hooks in `try / catch` blocks. If a module crashes, it displays a localized notice inside that tab only.
3. **Decoupled Print & Routing:** `core.js` has zero hardcoded references to module DOM IDs or variables. Each module registers its own `onActivate` and `onPrint` handler via `window.TC_APP.registerModule(...)`.
4. **Scoped Stylesheets:** Each module owns its own `.css` file (`modules/<name>.css`), keeping layout adjustments isolated.