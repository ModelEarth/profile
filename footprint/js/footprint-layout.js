// Loads the footprint layout (profile/footprint/template-footprint.html) into a page, then the scripts that fill it.
// Used by profile/footprint/index.html and engine/index.html. The page loads localsite.js first.
//
//   loadFootprintLayout('footprintLayout');                               // All sections
//   loadFootprintLayout('footprintLayout', { sections: ['matrixSection'] }); // Only the treemap and matrix at first
//
// The menu at the top right (#footprintWidgetList) shows and hides each section, like #widgetList in
// localsite/info/template-charts.html. A hidden section gets the footprint-hidden class, so the page's own
// script can still show and hide the section's contents.
//
// "Impact Map", at the top of the menu, is the world map of js/footprint-map.js (#footprintMap), which isn't one of the
// template's sections: index.html has it in #fullscreen. A page without it (engine/index.html) gets it under the menu
// the first time it's shown, with Leaflet, d3, topojson and ../js/profile-map.js loaded then.
//
//   showFootprintSection('footprintMap');        // Show a section (or the map) and check it in the menu
//   showFootprintSection('matrixSection', false); // Hide one
//
// Location Impacts (FootprintStage, for the talk circle's Locations commands in engine/js/talk-circle.js): the Impact
// Map filling #fullscreen, and the tables in page tabs in front of it (or of the Earth map), with the sections moved in.
// On a page without the layout, the talk circle loads this script, and the first command adds the layout, hidden.
//
//   FootprintStage.showMap();  FootprintStage.hideMap();
//   FootprintStage.showTables('industries');  // industries, impacts, suppliers or factors
//   FootprintStage.hideTables();
(function () {
  // profile/footprint/, from this script's address
  const base = new URL('../', document.currentScript ? document.currentScript.src : window.location.href).href;

  const styles = [
    'https://unpkg.com/tabulator-tables@5.2.7/dist/css/tabulator.min.css',
    base + '../item/css/supporting-industries.css', // Top 10 Industries Supplying Production, shared with the product label
    base + '../../localsite/css/craft.css' // craft-eyebrow and craft-title in the sector and Cornerstone headings, as in codechat
  ];
  // In order: each one uses the ones before it
  const scripts = [
    'https://unpkg.com/tabulator-tables@5.2.7/dist/js/tabulator.min.js',
    'https://cdn.jsdelivr.net/npm/echarts@5.4.3/dist/echarts.min.js',
    base + 'js/useeio.js',
    base + '../trade-viz-links.js', // Buttons linking the trade visualization pages
    base + 'js/config.js',
    base + 'js/commodities-report.js',
    base + '../item/js/supporting-industries.js',
    base + '../../localsite/js/impact-sets.js',
    base + 'js/footprint.js',
    base + 'js/cornerstone-report.js', // Cornerstone emission factors from eeio-data/csv
    base + 'js/footprint-map.js' // World map of those factors, on pages with #footprintMap (index.html)
  ];

  // The Impact Map's files, loaded when it's first shown on a page without #footprintMap. A script is skipped when
  // what it defines is already there (engine/index.html has d3 v5, which the map also works with).
  const MAP_SECTION = 'footprintMap';
  const mapStyles = [
    'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
    base + '../css/profile-map.css',
    base + 'css/footprint-map.css'
  ];
  const mapScripts = [
    ['https://unpkg.com/leaflet@1.9.4/dist/leaflet.js', () => window.L],
    ['https://d3js.org/d3.v7.min.js', () => window.d3],
    ['https://cdn.jsdelivr.net/npm/topojson-client@3', () => window.topojson],
    [base + '../js/profile-map.js', () => window.ProfileMap]
  ];

  // Resolved once the layout's scripts have loaded (footprint-map.js needs cornerstone-report.js)
  let layoutLoaded;
  const layoutReady = new Promise(resolve => { layoutLoaded = resolve; });
  let menuRoot = null; // The holder the layout went in
  let layoutStarted = null; // loadFootprintLayout's promise, once a page has called it

  // Full address with ".." resolved, so a file the page already loads (such as ../trade-viz-links.js) is matched
  const fullUrl = url => new URL(url, window.location.href).href;

  // Resolves when the stylesheet has loaded (at once when the page already has it)
  function addStyle(href) {
    href = fullUrl(href);
    if ([...document.querySelectorAll('link[rel="stylesheet"]')].some(link => link.href === href)) return Promise.resolve();
    return new Promise(resolve => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      link.onload = link.onerror = () => resolve();
      document.head.appendChild(link);
    });
  }

  function addScript(src) {
    src = fullUrl(src);
    return new Promise((resolve, reject) => {
      if ([...document.scripts].some(script => script.src === src)) { resolve(); return; }
      const script = document.createElement('script');
      script.src = src;
      script.onload = resolve;
      script.onerror = () => reject(new Error('footprint-layout could not load ' + src));
      document.body.appendChild(script);
    });
  }

  // ---- Impact Map on pages without one: under the section menu, built once ----
  let mapAdding = null;
  function addMap(root) {
    if (mapAdding) return mapAdding;
    const wrap = document.createElement('div');
    wrap.className = 'footprint-map-wrap footprint-map-inline';
    wrap.innerHTML = '<div id="footprintMap"></div>';
    const menuHolder = root.querySelector('#footprintWidgetHolder');
    if (menuHolder) menuHolder.after(wrap);
    else root.prepend(wrap);
    mapAdding = (async () => {
      await Promise.all(mapStyles.map(addStyle));
      for (const [src, present] of mapScripts) if (!present()) await addScript(src);
      await layoutReady;
      if (window.initFootprintMap) window.initFootprintMap();
    })().catch(error => console.warn('footprint-layout: Impact Map', error));
    return mapAdding;
  }

  // ---- Section menu ----
  function sectionItems(root) {
    return root.querySelectorAll('#footprintWidgetList .menuToggleItem[data-section]');
  }
  // A section is hidden by the menu (footprint-hidden), and the Impact Map also by its map controls' close-X, which
  // closes the map view around it (.mapViewClosed, localsite.js initMapControls())
  const sectionHidden = section => !section || section.classList.contains('footprint-hidden') || !!section.closest('.mapViewClosed');
  function updateSectionMenu(root) {
    let anyHidden = false;
    sectionItems(root).forEach(item => {
      const section = document.getElementById(item.dataset.section);
      const hidden = sectionHidden(section);
      item.classList.toggle('is-active', !hidden);
      if (hidden) anyHidden = true;
    });
    root.querySelector('#footprintWidgetListShowAll').style.display = anyHidden ? '' : 'none';
  }
  function showSection(id, show, root) {
    const section = document.getElementById(id);
    if (!section) {
      if (id === MAP_SECTION && show && root) addMap(root);
      return;
    }
    section.classList.toggle('footprint-hidden', !show);
    // The map view closed by the map's close-X opens again with it
    if (show && section.closest('.mapViewClosed')) window.togglePageMap?.();
    // Charts drawn while hidden have no size, so they redraw at the shown size
    if (show) window.dispatchEvent(new Event('resize'));
  }
  function setupSectionMenu(root, shownSections) {
    const menu = root.querySelector('#footprintWidgetList');
    const toggle = root.querySelector('#footprintWidgetToggle');
    if (shownSections) {
      sectionItems(root).forEach(item => {
        showSection(item.dataset.section, shownSections.includes(item.dataset.section), root);
      });
    }
    let hoverOpened = false, hoverTimer = null;
    const closeMenu = () => { menu.style.display = 'none'; toggle.setAttribute('aria-expanded', 'false'); hoverOpened = false; };
    const openMenu = () => { menu.style.display = ''; toggle.setAttribute('aria-expanded', 'true'); updateSectionMenu(root); };
    toggle.addEventListener('click', event => {
      clearTimeout(hoverTimer);
      const open = menu.style.display === 'none' || hoverOpened; // A click on a list the hover opened keeps it open
      hoverOpened = false;
      if (open) openMenu(); else closeMenu();
      event.stopPropagation();
    });
    // Hovering the icon opens the list too, and leaving the icon and list closes it, unless a click opened it. Where the
    // layout is embedded in another page (engine/index.html) that's at once. On profile/footprint/ (its own page, with
    // the Impact Map filling #fullscreen) the pointer has to rest on the icon for 2 seconds, so passing over it doesn't.
    const holder = root.querySelector('#footprintWidgetHolder');
    const hoverDelay = document.querySelector('#fullscreen.footprint-map-wrap') ? 2000 : 0;
    holder.addEventListener('mouseenter', () => {
      if (menu.style.display !== 'none') return;
      clearTimeout(hoverTimer);
      hoverTimer = setTimeout(() => {
        if (menu.style.display !== 'none' || !toggle.matches(':hover')) return;
        openMenu();
        hoverOpened = true;
      }, hoverDelay);
    });
    toggle.addEventListener('mouseleave', () => clearTimeout(hoverTimer));
    holder.addEventListener('mouseleave', () => {
      clearTimeout(hoverTimer);
      if (hoverOpened) closeMenu();
    });
    toggle.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggle.click(); }
    });
    menu.addEventListener('click', event => {
      const item = event.target.closest('.menuToggleItem');
      if (!item) return;
      if (item.dataset.action === 'show-all') {
        sectionItems(root).forEach(other => showSection(other.dataset.section, true, root));
      } else {
        const section = document.getElementById(item.dataset.section);
        showSection(item.dataset.section, sectionHidden(section), root);
      }
      updateSectionMenu(root);
      closeMenu();
      event.stopPropagation();
    });
    document.addEventListener('click', event => {
      if (!event.target.closest('#footprintWidgetHolder')) closeMenu();
    });
    updateSectionMenu(root);
  }

  // ---- Location Impacts in #fullscreen (the talk circle's Locations commands) ----
  // The Impact Map fills #fullscreen, over the Earth map and under the talk circle and the voice widget's large words.
  // The tables are page tabs (localsite/js/page-tabs.js) in front of #fullscreen, each holding one of the layout's
  // sections, moved there while the tabs are open and put back in the page when they close.
  const STAGE_TABS = [
    ['industries', 'Industries', 'industriesSection'],
    ['impacts', 'Impacts', 'impactsSection'],
    ['suppliers', 'Suppliers and Buyers', 'matrixSection'],
    ['factors', 'Emission Factors', 'cornerstoneSection']
  ];
  const borrowed = new Map(); // Section id: { mark (its place in the page), hidden (whether it was hidden there) }
  let stageTabs = null, mapHome = null;

  // #fullscreen, once the layout is on the page. A page without it (any page with localsite's talk circle) gets it the
  // first time it's needed, hidden at the page's end with every section closed, for the stage to borrow from.
  let offstage = null;
  async function ready() {
    const fs = document.getElementById('fullscreen');
    if (!fs) throw new Error('This page has no #fullscreen for the Location Impacts');
    if (!layoutStarted) {
      offstage ||= (async () => {
        const holder = document.querySelector('.footprint-offstage') || document.createElement('div');
        holder.className = 'footprint-offstage';
        holder.hidden = true;
        if (!holder.isConnected) document.body.append(holder);
        await window.loadFootprintLayout(holder, { sections: [] });
        if (!menuRoot) throw new Error('The footprint layout did not load');
      })();
      offstage.catch(() => { offstage = null; });
    }
    await (offstage || layoutStarted);
    return fs;
  }
  // The Impact Map filling #fullscreen (show), or back where it was, hidden. On profile/footprint/ it's already there,
  // under the Earth map when that's open, which closes for it.
  async function stageMap(show = true) {
    if (!show && !menuRoot) return;
    const fs = await ready();
    let holder = document.getElementById(MAP_SECTION);
    if (!holder && !show) return;
    if (show && holder && fs.contains(holder) && !mapHome && fs.classList.contains('earthShown')) document.getElementById('earthClose')?.click();
    if (!holder) { addMap(menuRoot); holder = document.getElementById(MAP_SECTION); }
    const wrap = holder.parentElement;
    if (show && !fs.contains(holder)) {
      mapHome = document.createComment(MAP_SECTION);
      wrap.before(mapHome);
      wrap.classList.replace('footprint-map-inline', 'footprint-map-stage');
      wrap.setAttribute('data-words-stay', ''); // The large words float over it, without fading it (voice-chat.js)
      wrap.setAttribute('data-staged-background', ''); // Not this page's own: the mini nav pill's first tab brings that back
      fs.append(wrap);
    } else if (!show && mapHome) {
      wrap.classList.replace('footprint-map-stage', 'footprint-map-inline');
      wrap.removeAttribute('data-words-stay');
      wrap.removeAttribute('data-staged-background');
      mapHome.replaceWith(wrap);
      mapHome = null;
    }
    showSection(MAP_SECTION, show, menuRoot);
    updateSectionMenu(menuRoot);
    window.renderMiniNavPill?.(); // Its first tab, the page's own, is current again or not
    await mapAdding;
  }
  // The mini nav pill's tab for this page (localsite.js showPageBackground) puts the map back where it came from.
  document.addEventListener('fullscreen:current', () => { if (mapHome) stageMap(false).catch((e) => console.warn('footprint-layout:', e.message)); });
  function borrow(name) {
    if (!stageTabs) return; // Opened from the hash while being made: stageTables borrows it after
    const tab = STAGE_TABS.find(t => t[0] === name), panel = stageTabs.tab(name)?.panel;
    const section = tab && document.getElementById(tab[2]);
    if (!section || !panel || section.parentElement === panel) return;
    if (!borrowed.has(section.id)) {
      const mark = document.createComment(section.id);
      section.before(mark);
      borrowed.set(section.id, { mark, hidden: section.classList.contains('footprint-hidden') });
    }
    section.classList.remove('footprint-hidden');
    panel.append(section);
    requestAnimationFrame(() => window.dispatchEvent(new Event('resize'))); // Charts and tables redraw at the panel's width
  }
  function giveBack() {
    for (const [id, { mark, hidden }] of borrowed) {
      const section = document.getElementById(id);
      if (section) { mark.replaceWith(section); section.classList.toggle('footprint-hidden', hidden); }
      else mark.remove();
    }
    borrowed.clear();
    if (menuRoot) updateSectionMenu(menuRoot);
    window.dispatchEvent(new Event('resize'));
  }
  // The tables' page tabs, made once. #impacts=industries in the hash opens them on that tab.
  async function stageTables() {
    await ready();
    if (stageTabs) return stageTabs;
    addStyle(base + 'css/footprint-map.css'); // .footprint-stage-tabs
    const tabs = window.PageTabs || (typeof window.loadPageTabs === 'function' ? await window.loadPageTabs() : null);
    if (!tabs) throw new Error('The impact tables need localsite (localsite/js/page-tabs.js)');
    stageTabs = tabs.create({
      id: 'impactTabs', label: 'Location Impacts', hash: 'impacts',
      tabs: STAGE_TABS.map(([name, label]) => ({ name, label })),
      onChange: name => borrow(name),
      onClose: giveBack
    });
    stageTabs.el.classList.add('footprint-stage-tabs');
    if (stageTabs.isOpen()) borrow(stageTabs.selected); // Opened from the hash as it was made
    return stageTabs;
  }

  window.FootprintStage = {
    tabs: STAGE_TABS.map(([name, label]) => ({ name, label })),
    showMap: () => stageMap(true),
    hideMap: () => stageMap(false),
    ready: () => ready().then(() => layoutReady),
    async showTables(tab) { const set = await stageTables(); set.open(tab); return set.selected; },
    hideTables() { stageTabs?.close(); },
    mapShown: () => !!document.querySelector('#fullscreen #' + MAP_SECTION + ':not(.footprint-hidden)'),
    tablesShown: () => !!stageTabs?.isOpen()
  };

  // A link with #impacts=industries (or another tab) opens the tables once the page has loaded, adding the layout if the
  // page hasn't. On a page whose #fullscreen comes later (with the Earth map), the talk circle's commands open them then.
  function tablesFromHash() {
    if (!new URLSearchParams(window.location.hash.slice(1)).get('impacts')) return;
    const open = () => stageTables().catch(error => console.warn('footprint-layout: Location Impacts', error.message));
    if (document.getElementById('fullscreen') || typeof window.waitForElm !== 'function') open();
    else window.waitForElm('#fullscreen').then(open);
  }

  // Show (or hide, with show false) a section by its id, or the Impact Map ('footprintMap'), and update the menu.
  // For the talk circle's commands and other scripts.
  window.showFootprintSection = function (id, show = true) {
    if (!menuRoot) return false;
    showSection(id, show, menuRoot);
    updateSectionMenu(menuRoot);
    return true;
  };

  // holder: an element or its id. options.sections: the section ids shown at first (all when omitted).
  window.loadFootprintLayout = function (holder, options = {}) {
    layoutStarted ||= loadLayout(holder, options);
    return layoutStarted;
  };
  async function loadLayout(holder, options) {
    const holderEl = typeof holder === 'string' ? document.getElementById(holder) : holder;
    if (!holderEl) { console.warn('loadFootprintLayout: no holder', holder); return; }
    styles.forEach(addStyle);
    const response = await fetch(base + 'template-footprint.html');
    if (!response.ok) { console.warn('loadFootprintLayout: template-footprint.html ' + response.status); return; }
    const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
    const template = doc.getElementById('template-footprint');
    holderEl.appendChild(document.importNode(template, true));
    menuRoot = holderEl;
    setupSectionMenu(holderEl, options.sections);
    for (const src of scripts) await addScript(src);
    layoutLoaded();
  }

  // Last, once loadFootprintLayout is defined, for a page that loads this script after its own load (the talk circle's)
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', tablesFromHash);
  else tablesFromHash();
})();
