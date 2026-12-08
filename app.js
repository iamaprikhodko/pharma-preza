const els = {
  title: document.getElementById('site-title'),
  subtitle: document.getElementById('site-subtitle'),
  list: document.getElementById('doc-list'),
  viewer: document.getElementById('viewer'),
  pages: document.getElementById('pages'),
  currentTitle: document.getElementById('current-title'),
  indicator: document.getElementById('page-indicator'),
  zoomIn: document.getElementById('zoom-in'),
  zoomOut: document.getElementById('zoom-out'),
  fullscreen: document.getElementById('fullscreen'),
  empty: document.getElementById('empty-state'),
};

const ZOOM_LEVELS = [0.75, 1, 1.25, 1.5, 2];

const state = {
  manifest: null,
  doc: null,
  page: 1,
  zoomIndex: 1,
};

function pageSrc(doc, n) {
  return `pages/${doc.slug}/p-${String(n).padStart(3, '0')}.webp`;
}

function plural(n, forms) {
  const m = n % 10;
  const h = n % 100;
  if (m === 1 && h !== 11) return forms[0];
  if (m >= 2 && m <= 4 && (h < 12 || h > 14)) return forms[1];
  return forms[2];
}

function renderList() {
  els.list.innerHTML = '';
  let lastCompany = null;
  for (const doc of state.manifest.docs) {
    const company = doc.company || 'Другие';
    if (company !== lastCompany) {
      const group = document.createElement('div');
      group.className = 'doc-group';
      group.textContent = company;
      els.list.append(group);
      lastCompany = company;
    }

    const card = document.createElement('button');
    card.className = 'doc-card';
    card.dataset.slug = doc.slug;

    const img = document.createElement('img');
    img.className = 'doc-thumb';
    img.src = doc.thumb;
    img.alt = '';
    img.loading = 'lazy';

    const info = document.createElement('span');
    info.className = 'doc-info';
    const name = document.createElement('span');
    name.className = 'doc-name';
    name.textContent = doc.title;
    const meta = document.createElement('span');
    meta.className = 'doc-meta';
    const pagesText = `${doc.pages} ${plural(doc.pages, ['страница', 'страницы', 'страниц'])}`;
    meta.textContent = doc.company ? `${doc.company} · ${pagesText}` : pagesText;
    info.append(name, meta);

    card.append(img, info);
    card.addEventListener('click', () => openDoc(doc.slug));
    els.list.append(card);
  }
}

function openDoc(slug) {
  const doc = state.manifest.docs.find((d) => d.slug === slug);
  if (!doc) return;
  state.doc = doc;
  state.page = 1;

  for (const card of els.list.querySelectorAll('.doc-card')) {
    const active = card.dataset.slug === slug;
    card.classList.toggle('active', active);
    if (active) card.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
  }

  els.currentTitle.textContent = doc.title;
  els.pages.innerHTML = '';
  const frag = document.createDocumentFragment();
  for (let n = 1; n <= doc.pages; n++) {
    const fig = document.createElement('figure');
    fig.className = 'page';
    fig.dataset.page = n;
    if (doc.ar) fig.style.aspectRatio = doc.ar;
    const img = document.createElement('img');
    img.src = pageSrc(doc, n);
    img.alt = `${doc.title} — стр. ${n}`;
    img.loading = n <= 2 ? 'eager' : 'lazy';
    img.draggable = false;
    fig.append(img);
    frag.append(fig);
  }
  els.pages.append(frag);
  els.pages.scrollTo({ top: 0 });

  updateCurrentPage();
  if (location.hash !== `#${slug}`) history.replaceState(null, '', `#${slug}`);
}

// Текущей считается страница, пересекающая «линию чтения» — 35% высоты окна
function updateCurrentPage() {
  if (!state.doc) return;
  const line = els.pages.getBoundingClientRect().top + els.pages.clientHeight * 0.35;
  let current = 1;
  for (const fig of els.pages.querySelectorAll('.page')) {
    if (fig.getBoundingClientRect().top <= line) current = Number(fig.dataset.page);
    else break;
  }
  state.page = current;
  updateIndicator();
}

let scrollTick = false;
els.pages.addEventListener(
  'scroll',
  () => {
    if (scrollTick) return;
    scrollTick = true;
    requestAnimationFrame(() => {
      scrollTick = false;
      updateCurrentPage();
    });
  },
  { passive: true },
);

function updateIndicator() {
  if (!state.doc) {
    els.indicator.textContent = '';
    return;
  }
  els.indicator.textContent = `${state.page} / ${state.doc.pages}`;
}

function scrollToPage(n) {
  if (!state.doc) return;
  const clamped = Math.min(Math.max(n, 1), state.doc.pages);
  const fig = els.pages.querySelector(`.page[data-page="${clamped}"]`);
  if (fig) fig.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function applyZoom() {
  document.documentElement.style.setProperty('--zoom', ZOOM_LEVELS[state.zoomIndex]);
  els.zoomOut.disabled = state.zoomIndex === 0;
  els.zoomIn.disabled = state.zoomIndex === ZOOM_LEVELS.length - 1;
}

async function init() {
  applyZoom();

  let manifest;
  try {
    const res = await fetch('manifest.json', { cache: 'no-store' });
    if (!res.ok) throw new Error(res.status);
    manifest = await res.json();
  } catch {
    els.empty.classList.add('visible');
    return;
  }

  state.manifest = manifest;
  document.title = manifest.title;
  els.title.textContent = manifest.title;
  els.subtitle.textContent = manifest.subtitle || '';
  els.subtitle.hidden = !manifest.subtitle;
  renderList();

  if (!manifest.docs.length) {
    els.empty.classList.add('visible');
    return;
  }

  const fromHash = location.hash.slice(1);
  const initial = manifest.docs.some((d) => d.slug === fromHash) ? fromHash : manifest.docs[0].slug;
  openDoc(initial);
}

els.zoomIn.addEventListener('click', () => {
  if (state.zoomIndex < ZOOM_LEVELS.length - 1) {
    state.zoomIndex++;
    applyZoom();
  }
});
els.zoomOut.addEventListener('click', () => {
  if (state.zoomIndex > 0) {
    state.zoomIndex--;
    applyZoom();
  }
});

els.fullscreen.addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else els.viewer.requestFullscreen();
});

els.pages.addEventListener('keydown', (e) => {
  if (!state.doc) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowRight' || e.key === 'PageDown') {
    e.preventDefault();
    scrollToPage(state.page + 1);
  } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft' || e.key === 'PageUp') {
    e.preventDefault();
    scrollToPage(state.page - 1);
  } else if (e.key === 'Home') {
    e.preventDefault();
    scrollToPage(1);
  } else if (e.key === 'End') {
    e.preventDefault();
    scrollToPage(state.doc.pages);
  }
});

document.addEventListener('contextmenu', (e) => {
  if (e.target.closest('.pages, .doc-list')) e.preventDefault();
});
document.addEventListener('dragstart', (e) => {
  if (e.target.tagName === 'IMG') e.preventDefault();
});

init();
