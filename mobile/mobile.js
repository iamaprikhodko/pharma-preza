const els = {
  title: document.getElementById('site-title'),
  list: document.getElementById('doc-list'),
  pages: document.getElementById('pages'),
  currentTitle: document.getElementById('current-title'),
  indicator: document.getElementById('page-indicator'),
  empty: document.getElementById('empty-state'),
};

const state = {
  manifest: null,
  doc: null,
  page: 1,
};

function pageSrc(doc, n) {
  return `../pages-m/${doc.slug}/p-${String(n).padStart(3, '0')}.webp`;
}

function renderList() {
  els.list.innerHTML = '';
  for (const doc of state.manifest.docs) {
    const card = document.createElement('button');
    card.className = 'doc-card';
    card.dataset.slug = doc.slug;

    const img = document.createElement('img');
    img.className = 'doc-thumb';
    img.src = `../${doc.thumb}`;
    img.alt = '';
    img.loading = 'lazy';

    const name = document.createElement('span');
    name.className = 'doc-name';
    name.textContent = doc.title;

    card.append(img, name);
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
    if (active) card.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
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
  const foot = document.createElement('div');
  foot.className = 'pages-foot';
  foot.textContent = 'Материалы не предназначены для пациентов';
  frag.append(foot);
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

async function init() {
  let manifest;
  try {
    const res = await fetch('../manifest.json', { cache: 'no-store' });
    if (!res.ok) throw new Error(res.status);
    manifest = await res.json();
  } catch {
    els.empty.classList.add('visible');
    return;
  }

  state.manifest = manifest;
  document.title = manifest.title;
  els.title.textContent = manifest.title;
  renderList();

  if (!manifest.docs.length) {
    els.empty.classList.add('visible');
    return;
  }

  const fromHash = location.hash.slice(1);
  const initial = manifest.docs.some((d) => d.slug === fromHash) ? fromHash : manifest.docs[0].slug;
  openDoc(initial);
}

document.addEventListener('contextmenu', (e) => {
  if (e.target.closest('.pages, .doc-strip')) e.preventDefault();
});
document.addEventListener('dragstart', (e) => {
  if (e.target.tagName === 'IMG') e.preventDefault();
});

init();
