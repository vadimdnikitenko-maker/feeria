'use strict';

const menu = document.querySelector('.menu');
const nav = document.querySelector('#nav');
function setMenu(open) {
  menu.setAttribute('aria-expanded', String(open));
  nav.classList.toggle('open', open);
}
menu.onclick = () => setMenu(menu.getAttribute('aria-expanded') !== 'true');
nav.onclick = () => setMenu(false);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && nav.classList.contains('open')) {
    setMenu(false);
    menu.focus();
  }
});

function loadGallery(filenames) {
  const note = document.querySelector('#gallery-note');
  const track = document.querySelector('#track');
  const prev = document.querySelector('.prev');
  const next = document.querySelector('.next');
  try {
    const photos = [];
    for (const name of filenames) {
      if (!name || /[/\\]/.test(name) || !/\.(jpe?g|webp|png|gif|avif)$/i.test(name)) continue;
      photos.push({
        title: name.slice(0, name.lastIndexOf('.')),
        url: 'gallery/' + encodeURIComponent(name)
      });
    }
    if (!photos.length) {
      note.textContent = 'Фотографии образов скоро появятся.';
      return;
    }
    for (const photo of photos) {
      const card = document.createElement('figure');
      const img = new Image();
      img.src = photo.url;
      img.loading = 'lazy';
      img.alt = '';
      const caption = document.createElement('figcaption');
      caption.textContent = photo.title;
      card.append(img, caption);
      track.append(card);
    }
    const gallery = track.closest('.gallery');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const count = photos.length;
    const delay = 4000;
    let timer, settle, cycle = 0, index = 0;
    let hover = false, touching = false, visible = true;
    const originals = Array.from(track.children);
    track.style.scrollbarWidth = 'none';
    track.style.overflowAnchor = 'none';

    // Два запасных набора позволяют листать через границу в обе стороны.
    function copySet() {
      return originals.map(card => {
        const copy = card.cloneNode(true);
        copy.setAttribute('aria-hidden', 'true');
        return copy;
      });
    }
    function position(i) {
      return track.children[i].getBoundingClientRect().left -
             track.children[0].getBoundingClientRect().left;
    }
    function schedule() {
      clearTimeout(timer);
      if (cycle && visible && !document.hidden && !hover && !touching &&
          !reduced.matches && !gallery.querySelector(':focus-visible')) {
        timer = setTimeout(() => step(1), delay);
      }
    }
    function refresh() {
      clearTimeout(settle);
      const width = originals[0].getBoundingClientRect().width;
      const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
      const enabled = count > 1 && width > 0 &&
        count * (width + gap) - gap > track.clientWidth + 2;
      prev.hidden = next.hidden = !enabled;
      if (enabled) {
        if (!cycle) {
          track.prepend(...copySet());
          track.append(...copySet());
        }
        cycle = position(count);
        track.scrollLeft = position(count + index);
      } else if (cycle) {
        track.replaceChildren(...originals);
        cycle = 0;
        index = 0;
      }
      schedule();
    }
    function finish() {
      if (!cycle || touching) return;
      const current = Math.round(track.scrollLeft * count / cycle);
      index = ((current % count) + count) % count;
      // Возвращаемся к тому же кадру в центре без обратной анимации.
      if (current < count || current >= 2 * count) {
        track.scrollLeft = position(count + index);
      }
      schedule();
    }
    function step(direction) {
      if (!cycle || touching) return;
      clearTimeout(settle);
      finish();
      const left = position(count + index + direction);
      track.scrollTo({left, behavior: reduced.matches ? 'instant' : 'smooth'});
      schedule();
    }
    function onScroll() {
      clearTimeout(timer);
      clearTimeout(settle);
      settle = setTimeout(finish, 160);
    }
    prev.onclick = () => step(-1);
    next.onclick = () => step(1);
    track.addEventListener('scroll', onScroll, {passive:true});
    gallery.addEventListener('pointerenter', e => {
      if (e.pointerType === 'mouse') { hover = true; schedule(); }
    });
    gallery.addEventListener('pointerleave', e => {
      if (e.pointerType === 'mouse') { hover = false; schedule(); }
    });
    track.addEventListener('touchstart', () => {
      touching = true;
      clearTimeout(timer);
    }, {passive:true});
    for (const event of ['touchend', 'touchcancel']) {
      track.addEventListener(event, e => {
        touching = e.touches.length > 0;
        onScroll();
      }, {passive:true});
    }
    gallery.addEventListener('focusin', schedule);
    gallery.addEventListener('focusout', () => queueMicrotask(schedule));
    document.addEventListener('visibilitychange', schedule);
    reduced.addEventListener?.('change', schedule);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        schedule();
      }).observe(track);
    }
    new ResizeObserver(refresh).observe(track);
    refresh();
  } catch {
    note.textContent = 'Не удалось загрузить фотографии.';
  }
}

function parseConfig(text) {
  const sections = new Map();
  let section;
  for (const line of text.split(/\r?\n/)) {
    const value = line.trim();
    if (!value || value.startsWith('#')) continue;
    if (value.startsWith('[') && value.endsWith(']')) {
      section = [];
      sections.set(value.slice(1, -1).trim().toLowerCase(), section);
    } else if (section) {
      section.push(value);
    }
  }
  return sections;
}

const note = document.querySelector('#video-note');

function setupPlayer(config) {
  const player = document.querySelector('.player');
  const cover = player.querySelector('.cover');
  const video = player.querySelector('video');
  const list = document.querySelector('.playlist');
  const [desktop, mobile] = config.get('обложка видео') || [];
  cover.querySelector('source').srcset = 'image/' + encodeURIComponent(mobile || desktop);
  cover.querySelector('img').src = 'image/' + encodeURIComponent(desktop);

  const clips = (config.get('видео') || []).map(line => {
    const [id, file, title] = line.split('|').map(part => part.trim());
    return {id, file, title};
  }).filter(item => item.title && /^[^/\\]+\.mp4$/i.test(item.file));
  if (!clips.length) {
    note.textContent = 'В config.txt нет записей для воспроизведения.';
    return;
  }

  let active;
  let request = 0;
  function reset(message = '') {
    request++;
    active?.button.removeAttribute('aria-current');
    active = null;
    video.pause();
    video.removeAttribute('src');
    video.load();
    video.hidden = true;
    player.classList.remove('playing');
    player.style.removeProperty('aspect-ratio');
    cover.hidden = false;
    note.textContent = message;
  }

  function reveal() {
    const rect = player.getBoundingClientRect();
    if (rect.top < document.querySelector('header').offsetHeight || rect.bottom > innerHeight) {
      player.scrollIntoView({block: 'start'});
    }
  }

  function start(clip) {
    const token = ++request;
    active?.button.removeAttribute('aria-current');
    active = clip;
    clip.button.setAttribute('aria-current', 'true');
    note.textContent = '';
    cover.hidden = true;
    player.classList.add('playing');
    player.style.removeProperty('aspect-ratio');
    video.hidden = false;
    video.setAttribute('aria-label', clip.title);
    video.src = 'videos/' + encodeURIComponent(clip.file);
    video.play().catch(error => {
      if (token !== request || error.name === 'AbortError') return;
      if (error.name === 'NotAllowedError') note.textContent = 'Нажмите ▶ в плеере.';
      else reset('Не удалось открыть видео «' + clip.title + '».');
    });
    reveal();
  }

  video.onloadedmetadata = () => {
    if (active && video.videoWidth) {
      player.style.aspectRatio = video.videoWidth + ' / ' + video.videoHeight;
      reveal();
    }
  };
  video.onended = () => reset();
  video.onerror = () => {
    if (active && video.error) reset('Не удалось воспроизвести «' + active.title + '».');
  };
  for (const clip of clips) {
    const button = document.createElement('button');
    button.textContent = clip.title;
    button.onclick = () => start(clip);
    clip.button = button;
    list.append(button);
  }
  const first = clips.find(clip => clip.id === config.get('по умолчанию')?.[0]) || clips[0];
  cover.setAttribute('aria-label', 'Смотреть — ' + first.title);
  cover.onclick = () => start(first);
  cover.disabled = false;
}

async function init() {
  try {
    const response = await fetch('config.txt', {cache: 'no-store'});
    if (!response.ok) throw new Error(response.status);
    const config = parseConfig(await response.text());
    const vk = config.get('вконтакте')?.[0];
    if (/^https:\/\/(vk\.ru|vk\.com|vk\.me)\//i.test(vk)) {
      document.querySelectorAll('.vk').forEach(link => link.href = vk);
    }
    loadGallery(config.get('карусель') || []);
    setupPlayer(config);
  } catch {
    note.textContent = location.protocol === 'file:'
      ? 'Откройте сайт через локальный веб-сервер, чтобы загрузить config.txt.'
      : 'Не удалось прочитать config.txt. Обновите страницу.';
  }
}
init();
