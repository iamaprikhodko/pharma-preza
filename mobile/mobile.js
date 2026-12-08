const els = {
  title: document.getElementById('site-title'),
  chips: document.getElementById('company-chips'),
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

// Первая карточка каждой компании — для прокрутки ленты по тапу на чипс
const firstCards = {};
let activeCompany = null;
// После программной прокрутки (клик по карточке/чипсу) «шпион» ленты временно глушим,
// иначе он перебьёт выбранный чипс компанией карточки у левого края
let suppressSpyUntil = 0;

function scrollStripToCompany(company) {
  const card = firstCards[company];
  if (!card) return;
  suppressSpyUntil = Date.now() + 700;
  setActiveChip(company);
  els.list.scrollTo({ left: Math.max(card.offsetLeft - 12, 0), behavior: 'smooth' });
}

function pageSrc(doc, n) {
  return `../pages-m/${doc.slug}/p-${String(n).padStart(3, '0')}.webp`;
}

function plural(n, forms) {
  const m = n % 10;
  const h = n % 100;
  if (m === 1 && h !== 11) return forms[0];
  if (m >= 2 && m <= 4 && (h < 12 || h > 14)) return forms[1];
  return forms[2];
}

function renderChips() {
  els.chips.innerHTML = '';
  let lastCompany = null;
  for (const doc of state.manifest.docs) {
    const company = doc.company || 'Другие';
    if (company === lastCompany) continue;
    lastCompany = company;

    const chip = document.createElement('button');
    chip.className = 'chip';
    chip.dataset.company = company;
    chip.textContent = company;
    chip.addEventListener('click', () => scrollStripToCompany(company));
    els.chips.append(chip);
  }
}

function setActiveChip(company) {
  activeCompany = company;
  for (const chip of els.chips.querySelectorAll('.chip')) {
    chip.classList.toggle('active', chip.dataset.company === company);
  }
}

// Активным считается чипс компании первой видимой слева карточки.
// Доскролл до конца ленты считаем принадлежностью последней карточки.
function updateChipsFromStrip() {
  if (Date.now() < suppressSpyUntil) return;
  const cards = els.list.querySelectorAll('.doc-card');
  if (!cards.length) return;
  const max = els.list.scrollWidth - els.list.clientWidth;
  const left = els.list.scrollLeft;
  let current;
  if (left >= max - 2) {
    current = cards[cards.length - 1].dataset.company;
  } else {
    current = null;
    for (const card of cards) {
      if (card.offsetLeft - 12 <= left) current = card.dataset.company;
      else break;
    }
  }
  if (current && current !== activeCompany) {
    activeCompany = current;
    for (const chip of els.chips.querySelectorAll('.chip')) {
      chip.classList.toggle('active', chip.dataset.company === current);
    }
  }
}

let stripTick = false;
els.list.addEventListener(
  'scroll',
  () => {
    if (stripTick) return;
    stripTick = true;
    requestAnimationFrame(() => {
      stripTick = false;
      updateChipsFromStrip();
    });
  },
  { passive: true },
);

function renderList() {
  els.list.innerHTML = '';
  for (const doc of state.manifest.docs) {
    const company = doc.company || 'Другие';
    const card = document.createElement('button');
    card.className = 'doc-card';
    card.dataset.slug = doc.slug;
    card.dataset.company = company;
    if (!(company in firstCards)) firstCards[company] = card;

    const img = document.createElement('img');
    img.className = 'doc-thumb';
    img.src = `../${doc.thumb}`;
    img.alt = '';
    img.loading = 'lazy';

    const name = document.createElement('span');
    name.className = 'doc-name';
    name.textContent = doc.title;

    const meta = document.createElement('span');
    meta.className = 'doc-meta';
    const pagesText = `${doc.pages} ${plural(doc.pages, ['страница', 'страницы', 'страниц'])}`;
    meta.textContent = doc.company ? `${doc.company} · ${pagesText}` : pagesText;

    card.append(img, name, meta);
    card.addEventListener('click', () => openDoc(doc.slug));
    els.list.append(card);
  }
}

function openDoc(slug) {
  const doc = state.manifest.docs.find((d) => d.slug === slug);
  if (!doc) return;
  state.doc = doc;
  state.page = 1;
  setActiveChip(doc.company || 'Другие');

  for (const card of els.list.querySelectorAll('.doc-card')) {
    const active = card.dataset.slug === slug;
    card.classList.toggle('active', active);
    if (active) {
      suppressSpyUntil = Date.now() + 700;
      card.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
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
  renderChips();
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
