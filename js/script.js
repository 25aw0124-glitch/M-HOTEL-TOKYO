const toggle = document.querySelector('.header__toggle');
const nav = document.querySelector('.header__nav');
const langSwitchers = document.querySelectorAll('.lang'); // PC用（メニュー内）とスマートフォン用

function setMenu(open) {
  toggle.setAttribute('aria-expanded', open);
  nav.classList.toggle('is-open', open);
  // 画面全体のメニューを開いている間は、後ろのページを動かさない
  document.querySelector('.header').classList.toggle('is-menu-open', open);
  document.documentElement.style.overflow = open ? 'hidden' : '';
}

// 言語選択を開く（switcher を省略するとすべて閉じる）
function setLang(open, switcher) {
  langSwitchers.forEach((el) => {
    el.querySelector('.lang__btn').setAttribute('aria-expanded', open && el === switcher);
  });
}

// ハンバーガーメニュー
toggle.addEventListener('click', () => {
  setMenu(toggle.getAttribute('aria-expanded') !== 'true');
});

nav.addEventListener('click', (e) => {
  if (e.target.closest('a')) setMenu(false);
});

// 言語選択
langSwitchers.forEach((el) => {
  const btn = el.querySelector('.lang__btn');
  btn.addEventListener('click', () => setLang(btn.getAttribute('aria-expanded') !== 'true', el));
});

// メニューの外側をクリック、またはEscで閉じる
document.addEventListener('click', (e) => {
  if (![...langSwitchers].some((el) => el.contains(e.target))) setLang(false);
});

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  setLang(false);
  setMenu(false);
});

// ========== なめらかなスクロール（マウスホイール） ==========
// ホイールの動きをそのまま反映せず、目標の位置へ少しずつ近づけて慣性のある動きにする。
// タッチ操作の端末や「視差効果を減らす」設定の場合は、ブラウザ標準のスクロールのまま。
const smooth = (() => {
  const EASE = 0.14; // 1フレームで目標に近づく割合（小さいほどゆったり）
  const WHEEL_SCALE = 0.85; // ホイール1回で進む距離の倍率（小さいほど進みすぎない）
  const MAX_STEP = 140; // 1回の入力で進む最大の距離（勢いよく回しても飛びすぎないように）
  const enabled = !reduceMotionPref() && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  let current = window.scrollY;
  let target = current;
  let running = false;

  const maxY = () => document.documentElement.scrollHeight - window.innerHeight;
  const clamp = (y) => Math.min(Math.max(y, 0), maxY());

  function tick() {
    current += (target - current) * EASE;
    if (Math.abs(target - current) < 0.5) {
      current = target;
      running = false;
    }
    window.scrollTo({ top: current, behavior: 'instant' });
    if (running) requestAnimationFrame(tick);
  }

  function stop() {
    running = false;
    current = target = window.scrollY;
  }

  // 指定した位置までなめらかに移動する
  function to(y) {
    if (!enabled) {
      window.scrollTo({ top: y, behavior: reduceMotionPref() ? 'auto' : 'smooth' });
      return;
    }
    if (!running) current = window.scrollY;
    target = clamp(y);
    if (!running) {
      running = true;
      requestAnimationFrame(tick);
    }
  }

  // いま向かっている位置（動いていなければ現在位置）
  const position = () => (running ? target : window.scrollY);

  // 中身だけスクロールできる要素の上では、その要素をスクロールさせる
  function insideScrollable(el, dy) {
    for (; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
      const { overflowY } = getComputedStyle(el);
      if ((overflowY === 'auto' || overflowY === 'scroll') && el.scrollHeight > el.clientHeight) {
        if ((dy < 0 && el.scrollTop > 0) || (dy > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 1)) return true;
      }
    }
    return false;
  }

  function onWheel(e) {
    if (e.defaultPrevented || e.ctrlKey || document.documentElement.style.overflow === 'hidden') return;
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; // 横方向はそのまま
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1;
    const raw = e.deltaY * unit * WHEEL_SCALE;
    const dy = Math.sign(raw) * Math.min(Math.abs(raw), MAX_STEP);
    if (insideScrollable(e.target, dy)) return;
    e.preventDefault();
    to(position() + dy);
  }

  if (enabled) {
    window.addEventListener('wheel', onWheel, { passive: false });
    // スクロールバーのドラッグやキー操作など、ほかの方法で動かしたときは追いかけるのをやめる
    window.addEventListener('scroll', () => { if (!running) current = target = window.scrollY; }, { passive: true });
    window.addEventListener('pointerdown', (e) => { if (e.target === document.documentElement) stop(); });
    window.addEventListener('keydown', stop);
    window.addEventListener('resize', () => { target = clamp(target); });

    // ページ内リンク（#about など）も同じ動きで移動する
    document.addEventListener('click', (e) => {
      const link = e.target.closest('a[href^="#"]');
      if (!link || e.defaultPrevented) return;
      const id = link.getAttribute('href').slice(1);
      const dest = id ? document.getElementById(id) : document.body;
      if (!dest) return;
      e.preventDefault();
      const offset = id ? parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0 : 0;
      to(id ? dest.getBoundingClientRect().top + window.scrollY - offset : 0);
      history.pushState(null, '', `#${id}`);
    });
  }

  return { enabled, to, stop, position };
})();

// 観光地の横スクロール（前へ・次へ）
const sightList = document.getElementById('sight-list');
const [sightPrev, sightNext] = document.querySelectorAll('.sight-nav__btn');
const sightSection = document.getElementById('sightseeing');
const header = document.querySelector('.header');
let sightPin = null; // 固定中は { start: 固定が始まる縦位置, distance: 横に動く距離, range: 固定中の縦の長さ, stops: 止まる縦位置 }
const PIN_SPEED = 1.2; // カードを1px動かすのに必要な縦スクロール量（大きいほどゆっくり）

// 1ページ分の横幅（表示中のカード4枚＋すき間）
function sightPageWidth() {
  return sightList.clientWidth + parseFloat(getComputedStyle(sightList).columnGap);
}

function updateSightNav() {
  if (!sightList) return;
  sightPrev.disabled = sightList.scrollLeft <= 1;
  sightNext.disabled = sightList.scrollLeft + sightList.clientWidth >= sightList.scrollWidth - 1;
}

// PCで画面に収まるときだけ、縦スクロールの間は段落を固定してカードを横に動かす
function setupSightPin() {
  sightSection.classList.remove('is-pinned');
  sightSection.style.height = '';
  sightPin = null;

  const inner = sightSection.querySelector('.sightseeing__inner');
  const avail = window.innerHeight - header.offsetHeight;
  const distance = sightList.scrollWidth - sightList.clientWidth;

  if (window.innerWidth >= 1280 && !reduceMotionPref() && distance > 0 && inner.offsetHeight <= avail) {
    const padTop = parseFloat(getComputedStyle(sightSection).paddingTop);
    sightSection.classList.add('is-pinned');
    const range = distance * PIN_SPEED;
    const start = sightSection.getBoundingClientRect().top + window.scrollY + padTop - header.offsetHeight;
    // 1ページ（4枚）ごとに止まる位置。最初と最後も含む
    const stops = [];
    for (let left = 0; left < distance; left += sightPageWidth()) stops.push(start + left * PIN_SPEED);
    stops.push(start + range);

    sightSection.style.height = `${padTop + avail + range}px`;
    sightPin = { start, distance, range, stops };
  }
  syncSightPin();
}

// 固定中のスクロール操作
// ・外から入ってきたときだけ、固定の始まり／終わりで一度止める（勢いで通り過ぎないように）
// ・固定中は縦でも横（トラックパッドの左右）でも、止まらずになめらかに動かせる
// ・手を止めると、いちばん近いカードの位置へそっと合わせる
let entryLocked = false;
let entryTimer;
let snapTimer;

function sightCardStep() {
  const first = [...sightList.children].find((li) => !li.hidden);
  return first ? first.offsetWidth * PIN_SPEED + parseFloat(getComputedStyle(sightList).columnGap) * PIN_SPEED : 0;
}

function snapSightLater() {
  clearTimeout(snapTimer);
  snapTimer = setTimeout(() => {
    if (!sightPin) return;
    const { start, range } = sightPin;
    const y = smooth.position();
    if (y <= start + 1 || y >= start + range - 1) return;
    const step = sightCardStep();
    if (!step) return;
    const byCard = Math.min(start + Math.round((y - start) / step) * step, start + range);
    const snapped = Math.abs(start + range - y) < Math.abs(byCard - y) ? start + range : byCard;
    if (Math.abs(snapped - y) > 1) smooth.to(snapped);
  }, 180);
}

function stopAtSightEdges(e) {
  if (!sightPin || e.ctrlKey) return;
  const { start, range } = sightPin;
  const end = start + range;
  const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1;

  // 入口で止めた後は、その操作（慣性を含む）が終わるまで待つ
  if (entryLocked) {
    e.preventDefault();
    clearTimeout(entryTimer);
    entryTimer = setTimeout(() => { entryLocked = false; }, 120);
    return;
  }

  const y = smooth.position();
  const inside = y >= start - 1 && y <= end + 1;
  const horizontal = Math.abs(e.deltaX) > Math.abs(e.deltaY);

  // トラックパッドで左右に動かしたとき：固定中ならカードを横に動かす
  if (horizontal) {
    if (!inside) return;
    e.preventDefault();
    const next = Math.min(Math.max(y + e.deltaX * unit * PIN_SPEED, start), end);
    smooth.to(next);
    snapSightLater();
    return;
  }

  const next = y + e.deltaY * unit;
  // 上から入るとき・下から戻ってくるときは、固定の端で一度止める
  const edge = e.deltaY > 0 ? (y < start - 1 && next > start ? start : null)
                            : (y > end + 1 && next < end ? end : null);
  if (edge !== null) {
    e.preventDefault();
    smooth.to(edge);
    entryLocked = true;
    clearTimeout(entryTimer);
    entryTimer = setTimeout(() => { entryLocked = false; }, 120);
    return;
  }
  if (inside) snapSightLater();
}

function syncSightPin() {
  if (sightPin) {
    const progress = Math.min(Math.max((window.scrollY - sightPin.start) / sightPin.range, 0), 1);
    sightList.scrollLeft = progress * sightPin.distance;
  }
  updateSightNav();
}

if (sightList) {
  const scrollPage = (dir) => {
    const behavior = reduceMotionPref() ? 'auto' : 'smooth';
    if (sightPin) {
      // 前後の止まる位置（1ページ単位）へ縦スクロールする
      const y = smooth.position();
      const { stops } = sightPin;
      const top = dir > 0 ? stops.find((s) => s > y + 1) : [...stops].reverse().find((s) => s < y - 1);
      if (top !== undefined) smooth.to(top);
    } else {
      sightList.scrollBy({ left: dir * sightPageWidth(), behavior });
    }
  };
  sightPrev.addEventListener('click', () => scrollPage(-1));
  sightNext.addEventListener('click', () => scrollPage(1));
  sightList.addEventListener('scroll', updateSightNav, { passive: true });
  window.addEventListener('scroll', syncSightPin, { passive: true });
  // なめらかなスクロールより先に判定するため、capture で登録する
  window.addEventListener('wheel', stopAtSightEdges, { passive: false, capture: true });
  window.addEventListener('resize', setupSightPin);
  window.addEventListener('load', setupSightPin);
  setupSightPin();
}

function reduceMotionPref() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// 観光地のカテゴリーフィルター
const filterBtns = document.querySelectorAll('.sight-filter__btn');
const sights = document.querySelectorAll('.sights [data-category]');

filterBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const { filter } = btn.dataset;
    filterBtns.forEach((b) => b.setAttribute('aria-pressed', b === btn));
    sights.forEach((item) => {
      item.hidden = filter !== 'all' && item.dataset.category !== filter;
    });
    // 絞り込みでカードの数が変わるので、固定の長さを計算し直して先頭に戻す
    const wasPinned = sightPin && window.scrollY > sightPin.start;
    sightList.scrollLeft = 0;
    setupSightPin();
    if (wasPinned && sightPin) {
      window.scrollTo({ top: sightPin.start, behavior: 'instant' });
      smooth.stop();
    }
  });
});

// 客室タイプの切り替え
const roomTabs = document.querySelectorAll('.room-tabs__btn');

roomTabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    roomTabs.forEach((t) => {
      const selected = t === tab;
      t.setAttribute('aria-selected', selected);
      t.tabIndex = selected ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')).hidden = !selected;
    });
    // 設備の写真も、表示中の客室タイプで選ばれている部屋に合わせる
    const panel = document.getElementById(tab.getAttribute('aria-controls'));
    if (typeof setAmenities === 'function') setAmenities(panel.querySelector('.room-book__btn[aria-pressed="true"]'));
  });

  tab.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const next = roomTabs[(Array.from(roomTabs).indexOf(tab) + 1) % roomTabs.length];
    next.focus();
    next.click();
  });
});

// 写真のスライダー（自動で切り替え、点で選択）
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// 縦長の写真は切り取らず、全体が見えるように表示する
function fitPhoto(img) {
  const check = () => img.closest('.photo')?.classList.toggle('photo--portrait', img.naturalHeight > img.naturalWidth);
  if (img.complete && img.naturalWidth) check();
  else img.addEventListener('load', check, { once: true });
}

document.querySelectorAll('.slider').forEach((slider) => {
  const track = slider.querySelector('.slider__track');
  const dotsWrap = slider.querySelector('.slider__dots');
  const media = slider.closest('.room__media');
  let current = 0;
  let timer;

  const count = () => track.children.length;
  const dots = () => dotsWrap.querySelectorAll('.slider__dot');

  function show(index) {
    const n = count();
    if (!n) return;
    current = (index + n) % n;
    track.style.transform = `translateX(${-100 * current}%)`;
    dots().forEach((dot, i) => dot.setAttribute('aria-current', i === current));
    slider.dispatchEvent(new CustomEvent('slidechange', { detail: current }));
  }

  function start() {
    clearInterval(timer);
    if (reduceMotion || count() < 2) return;
    timer = setInterval(() => {
      if (!slider.closest('[hidden]')) show(current + 1);
    }, 5000);
  }

  dotsWrap.addEventListener('click', (e) => {
    const dot = e.target.closest('.slider__dot');
    if (!dot) return;
    show(Array.from(dots()).indexOf(dot));
    start();
  });

  // 前後の矢印（客室の写真）
  if (media) {
    media.querySelectorAll('[data-slide-dir]').forEach((btn) => {
      btn.addEventListener('click', () => {
        show(current + Number(btn.dataset.slideDir));
        start();
      });
    });
  }

  // 外から指定した写真に切り替える（設備アイコン用）
  slider.goTo = (index) => {
    show(index);
    start();
  };

  // 写真を丸ごと入れ替える（客室の部屋番号ボタン用）
  slider.setPhotos = (srcs, altBase) => {
    const empty = slider.querySelector('.slider__empty');
    track.style.transition = 'none';
    track.style.transform = '';
    track.innerHTML = '';
    dotsWrap.innerHTML = '';
    srcs.forEach((src, i) => {
      const li = document.createElement('li');
      li.className = 'slider__slide';
      const box = document.createElement('div');
      box.className = 'photo';
      const img = document.createElement('img');
      img.src = src;
      img.alt = `${altBase} ${i + 1}`;
      img.decoding = 'async';
      if (i > 0) img.loading = 'lazy';
      box.appendChild(img);
      li.appendChild(box);
      track.appendChild(li);
      fitPhoto(img);

      const dot = document.createElement('button');
      dot.className = 'slider__dot';
      dot.type = 'button';
      dot.setAttribute('aria-label', `${i + 1}`);
      dot.setAttribute('aria-current', i === 0);
      dotsWrap.appendChild(dot);
    });
    if (empty) empty.hidden = srcs.length > 0;
    dotsWrap.hidden = srcs.length < 2;
    if (media) media.classList.toggle('is-single', srcs.length < 2);
    current = 0;
    void track.offsetWidth;
    track.style.transition = '';
    start();
  };

  slider.querySelectorAll('.photo img').forEach(fitPhoto);
  slider.addEventListener('mouseenter', () => clearInterval(timer));
  slider.addEventListener('mouseleave', start);
  slider.addEventListener('focusin', () => clearInterval(timer));
  slider.addEventListener('focusout', start);
  start();
});

// 設備・アメニティの写真を、選んだ部屋のものに入れ替える
function setAmenities(btn) {
  const slider = document.getElementById('amenities-slider');
  if (!slider || !btn) return;
  const srcs = (btn.dataset.amenities || '').split(/\s+/).filter(Boolean);
  const empty = slider.querySelector('.slider__empty');
  slider.querySelectorAll('.slider__slide img').forEach((img, i) => {
    img.hidden = !srcs[i];
    if (srcs[i] && img.getAttribute('src') !== srcs[i]) {
      img.closest('.photo').classList.remove('photo--portrait');
      img.src = srcs[i];
      fitPhoto(img);
    }
  });
  if (empty) empty.hidden = srcs.length > 0;
}

// 客室：部屋番号を押すと、その部屋の写真と予約先に切り替える
document.querySelectorAll('.room').forEach((room) => {
  const buttons = room.querySelectorAll('.room-book__btn');
  const slider = room.querySelector('.slider');
  const reserve = room.querySelector('.room-book__reserve');
  if (!buttons.length || !slider || !slider.setPhotos) return;

  const select = (btn) => {
    buttons.forEach((b) => b.setAttribute('aria-pressed', b === btn));
    if (!room.hidden) setAmenities(btn); // 非表示の客室タイプは設備の写真を変えない
    const photos = (btn.dataset.photos || '').split(/\s+/).filter(Boolean);
    slider.setPhotos(photos, `${btn.dataset.room}`);
    // 部屋ごとに寝具が違う場合は、選んだ部屋の内容だけ表示する
    room.querySelectorAll('[data-bedding]').forEach((el) => { el.hidden = el.dataset.bedding !== btn.dataset.room; });
    if (reserve) {
      reserve.href = btn.dataset.url;
      reserve.querySelector('.room-book__reserve-num').textContent = btn.dataset.room;
    }
  };

  buttons.forEach((btn) => btn.addEventListener('click', () => select(btn)));
  select(room.querySelector('.room-book__btn[aria-pressed="true"]') || buttons[0]);
});

// 設備アイコンを押すと、その写真を表示
document.querySelectorAll('[data-slide]').forEach((btn) => {
  const slider = document.getElementById(btn.getAttribute('aria-controls'));

  btn.addEventListener('click', () => slider.goTo(Number(btn.dataset.slide)));

  slider.addEventListener('slidechange', (e) => {
    btn.setAttribute('aria-pressed', Number(btn.dataset.slide) === e.detail);
  });
});

// ========== 多言語対応 ==========
// 日本語の文章をそのまま見出しにして、js/translations.js の訳に置き換える。
// 訳がない文章（店名など）は日本語のまま表示する。
const LANGUAGES = ['ja', 'en', 'zh-Hant', 'ko', 'th', 'vi'];
const LANGUAGE_CODES = { ja: 'JP', en: 'EN', 'zh-Hant': 'ZH', ko: 'KO', th: 'TH', vi: 'VI' }; // スマートフォンの言語ボタンに出す略称

// 言語ごとに追加で読み込むフォント（日本語用のフォントにない文字を表示するため）
const LANGUAGE_FONTS = {
  en: 'Noto+Serif:wght@400;500;600;700&family=Noto+Sans:wght@400;500',
  vi: 'Noto+Serif:wght@400;500;600;700&family=Noto+Sans:wght@400;500',
  'zh-Hant': 'Noto+Serif+TC:wght@400;500;600;700&family=Noto+Sans+TC:wght@400;500',
  ko: 'Noto+Serif+KR:wght@400;500;600;700&family=Noto+Sans+KR:wght@400;500',
  th: 'Noto+Serif+Thai:wght@400;500;600;700&family=Noto+Sans+Thai:wght@400;500',
};

const TRANSLATED_ATTRS = ['alt', 'aria-label', 'title'];
const originals = { texts: [], attrs: [], blocks: [], title: document.title, description: '' };
const descriptionMeta = document.querySelector('meta[name="description"]');
if (descriptionMeta) originals.description = descriptionMeta.content;

// 翻訳する文字と属性を、最初の日本語のまま記録しておく
(function collectOriginals() {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      if (!node.nodeValue.trim() || parent.closest('script, style, svg, [lang]:not(html), [data-i18n]')) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  while (walker.nextNode()) originals.texts.push({ node: walker.currentNode, text: walker.currentNode.nodeValue });

  // 日本語だけ途中で改行したい文章は data-i18n="元の文章" を付け、訳すときは中身ごと置き換える
  document.querySelectorAll('[data-i18n]').forEach((el) => originals.blocks.push({ el, html: el.innerHTML }));

  document.body.querySelectorAll(TRANSLATED_ATTRS.map((a) => `[${a}]`).join(',')).forEach((el) => {
    TRANSLATED_ATTRS.forEach((name) => {
      if (el.hasAttribute(name)) originals.attrs.push({ el, name, text: el.getAttribute(name) });
    });
  });
}());

function translate(text, language) {
  const key = text.trim();
  const entry = language !== 'ja' && window.TRANSLATIONS && window.TRANSLATIONS[key];
  return entry && entry[language] ? text.replace(key, entry[language]) : text;
}

function loadLanguageFont(language) {
  const family = LANGUAGE_FONTS[language];
  if (!family || document.querySelector(`link[data-font="${language}"]`)) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${family}&display=swap`;
  link.dataset.font = language;
  document.head.appendChild(link);
}

function applyLanguage(language) {
  loadLanguageFont(language);
  document.documentElement.lang = language;
  originals.texts.forEach(({ node, text }) => { node.nodeValue = translate(text, language); });
  originals.attrs.forEach(({ el, name, text }) => el.setAttribute(name, translate(text, language)));
  originals.blocks.forEach(({ el, html }) => {
    const translated = translate(el.dataset.i18n, language);
    if (translated === el.dataset.i18n) el.innerHTML = html;
    else el.textContent = translated;
  });
  document.title = translate(originals.title, language);
  if (descriptionMeta) descriptionMeta.content = translate(originals.description, language);

  document.querySelectorAll('.lang__menu a').forEach((a) => {
    if (a.lang === language) a.setAttribute('aria-current', 'true');
    else a.removeAttribute('aria-current');
  });
  document.querySelectorAll('.lang__code').forEach((el) => { el.textContent = LANGUAGE_CODES[language]; });

  // 文章の長さが変わると、観光地の固定スクロールの長さも変わる
  if (sightList) setupSightPin();
}

function savedLanguage() {
  try {
    return localStorage.getItem('lang');
  } catch (e) {
    return null;
  }
}

function saveLanguage(language) {
  try {
    localStorage.setItem('lang', language);
  } catch (e) {
    // 保存できない環境では、このページだけ切り替える
  }
}

const params = new URLSearchParams(window.location.search);
const initialLanguage = [params.get('lang'), savedLanguage()].find((l) => LANGUAGES.includes(l)) || 'ja';
applyLanguage(initialLanguage);

document.querySelectorAll('.lang__menu a').forEach((a) => {
  a.addEventListener('click', (e) => {
    e.preventDefault();
    applyLanguage(a.lang);
    saveLanguage(a.lang);
    const url = new URL(window.location.href);
    if (a.lang === 'ja') url.searchParams.delete('lang');
    else url.searchParams.set('lang', a.lang);
    window.history.replaceState(null, '', url);
    setLang(false);
    setMenu(false);
  });
});

// 飲食店・買い物のカード（スマートフォンでは1枚ずつ横に並ぶ）を矢印で切り替える
document.querySelectorAll('.shops-wrap').forEach((wrap) => {
  const list = wrap.querySelector('.shops');
  const cards = [...list.children];
  wrap.querySelectorAll('[data-dir]').forEach((btn) => {
    btn.addEventListener('click', () => {
      // 今いちばん左に見えているカードから、前後のカードへ（端では反対側へ回る）
      const offsets = cards.map((card) => card.offsetLeft - cards[0].offsetLeft);
      const current = offsets.reduce((best, x, i) => (Math.abs(x - list.scrollLeft) < Math.abs(offsets[best] - list.scrollLeft) ? i : best), 0);
      const next = (current + Number(btn.dataset.dir) + cards.length) % cards.length;
      list.scrollTo({ left: offsets[next], behavior: reduceMotionPref() ? 'auto' : 'smooth' });
    });
  });
});


// ========== スクロールで段落をふわっと表示 ==========
// 画面に入った要素に .is-in を付け、CSS で少し下から浮かび上がるように表示する。
// 並んだカードなどは、左から順に少しずつ遅らせる。
(function setupReveal() {
  if (reduceMotionPref() || !('IntersectionObserver' in window)) return;

  const selectors = [
    '.heading-row', '.heading', '.lead',
    '.about__text', '.about__photo', '.features__title', '.features > li', '.cards > li',
    '.rooms__photo', '.rooms__text',
    '.room-tabs__lead', '.room-tabs', '.room__text', '.room__media', '.amenities__body > *',
    '.location__inner', '.steps > li', '.shops-wrap', '.night', '.transport > li',
    '.sight-bar', '.sights',
    '.faq__title', '.faq__group',
    '.reservation__inner', '.footer__inner > *',
  ];
  const found = [...document.querySelectorAll(selectors.join(','))];
  // 入れ子になったものは外側だけを動かす
  const items = found.filter((el) => !found.some((other) => other !== el && other.contains(el)));

  items.forEach((el) => el.classList.add('reveal'));

  // 同時に画面に入ったものは、上から順に少しずつ遅らせて表示する（見出し→文章→カードの順に現れる）
  const STAGGER = 0.18; // 秒
  const observer = new IntersectionObserver((entries) => {
    entries
      .filter((entry) => entry.isIntersecting)
      .forEach((entry, i) => {
        entry.target.style.setProperty('--reveal-delay', `${Math.min(i, 6) * STAGGER}s`);
        entry.target.classList.add('is-in');
        observer.unobserve(entry.target);
      });
  }, { rootMargin: '0px 0px -18% 0px' }); // 画面の下から2割ほど入ってから表示し、淡入を目で追えるようにする

  document.documentElement.classList.add('has-reveal');
  items.forEach((el) => observer.observe(el));

  // ページの一番下に着いたら、下端の近くで判定ラインに届かない要素（フッターなど）も表示する
  const revealRest = () => {
    if (window.innerHeight + window.scrollY < document.documentElement.scrollHeight - 2) return;
    items.filter((el) => !el.classList.contains('is-in')).forEach((el, i) => {
      el.style.setProperty('--reveal-delay', `${Math.min(i, 6) * STAGGER}s`);
      el.classList.add('is-in');
      observer.unobserve(el);
    });
  };
  window.addEventListener('scroll', revealRest, { passive: true });
  revealRest();
})();

/* ---------- 最初の画面の本文：スクロールに合わせて少しずつ現れる ---------- */
(function setupHeroTextFade() {
  const text = document.querySelector('.hero__text');
  if (!text || reduceMotionPref()) return;
  text.classList.add('is-scroll-fade');
  const START = 0.05; // 画面の高さの 5% スクロールしたところから現れ始め
  const END = 0.9;    // 90% で完全に表示
  const FOLLOW = 0.035; // 表示が目標に追いつく速さ（小さいほどゆっくり）
  let shown = 0;
  let running = false;
  const target = () => {
    const vh = window.innerHeight;
    const p = Math.min(Math.max((window.scrollY - vh * START) / (vh * (END - START)), 0), 1);
    return p * p * (3 - 2 * p);
  };
  const step = () => {
    const goal = target();
    shown += (goal - shown) * FOLLOW;
    if (Math.abs(goal - shown) < 0.002) shown = goal;
    text.style.setProperty('--scroll-fade', shown.toFixed(3));
    text.style.setProperty('--scroll-shift', ((1 - shown) * 24).toFixed(1) + 'px');
    if (shown !== goal) requestAnimationFrame(step);
    else running = false;
  };
  const kick = () => {
    if (!running) { running = true; requestAnimationFrame(step); }
  };
  window.addEventListener('scroll', kick, { passive: true });
  window.addEventListener('resize', kick);
  shown = target();
  text.style.setProperty('--scroll-fade', shown.toFixed(3));
  text.style.setProperty('--scroll-shift', ((1 - shown) * 24).toFixed(1) + 'px');
})();

// ========== メインビジュアル：客室の写真 → 街の写真 ==========
// 一番上では数秒ごとに入れ替え、スクロールしたら街の写真にする（街を紹介する文章に合わせる）
(() => {
  const hero = document.querySelector('.hero');
  if (!hero || !hero.querySelector('.hero__room')) return;

  const INTERVAL = 6000; // 1枚を表示する時間（ミリ秒）
  let town = false;
  let scrolled = false;
  let timer;

  const show = () => hero.classList.toggle('is-town', scrolled || town);
  const start = () => {
    clearInterval(timer);
    if (reduceMotion) return; // 動きを減らす設定の人には自動で切り替えない
    timer = setInterval(() => { town = !town; show(); }, INTERVAL);
  };
  const onScroll = () => {
    const next = window.scrollY > window.innerHeight * 0.25;
    if (next === scrolled) return;
    scrolled = next;
    if (scrolled) clearInterval(timer);
    else { town = false; start(); } // 上に戻ったら客室の写真から
    show();
  };

  window.addEventListener('scroll', onScroll, { passive: true });
  start();
  onScroll();
})();
