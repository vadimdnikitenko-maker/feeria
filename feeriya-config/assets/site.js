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
        url: 'image/' + encodeURIComponent(name)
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
    function refresh() {
      prev.hidden = next.hidden = track.scrollWidth <= track.clientWidth + 2;
    }
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    function step(direction) {
      const max = track.scrollWidth - track.clientWidth;
      const stride = track.children[1].offsetLeft - track.children[0].offsetLeft;
      const offset = track.scrollLeft;
      let target = (direction > 0 ? Math.floor((offset + 1) / stride) + 1
        : Math.ceil((offset - 1) / stride) - 1) * stride;
      if (direction > 0 && offset >= max - 2) target = 0;
      if (direction < 0 && offset <= 2) target = max;
      track.scrollTo({left: target, behavior: reduced.matches ? 'instant' : 'smooth'});
    }
    prev.onclick = () => step(-1);
    next.onclick = () => step(1);
    new ResizeObserver(refresh).observe(track);
    refresh();
  } catch {
    note.textContent = 'Не удалось загрузить фотографии.';
  }
}

function embeddedVideo(url) {
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  const parts = url.pathname.split('/').filter(Boolean);
  let id;
  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
    id = parts[0] === 'watch' ? url.searchParams.get('v') :
      ['shorts', 'embed', 'live'].includes(parts[0]) ? parts[1] : '';
  }
  if (host === 'youtu.be') id = parts[0];
  if (/^[\w-]{11}$/.test(id || '')) return 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1';
  if (host === 'rutube.ru') {
    const match = url.pathname.match(/^\/(?:video|play\/embed)\/([a-f\d]{32})\/?$/i);
    if (match) {
      const embed = new URL('https://rutube.ru/play/embed/' + match[1]);
      if (url.searchParams.has('p')) embed.searchParams.set('p', url.searchParams.get('p'));
      return embed.href;
    }
  }
  return '';
}

function loadVideo(source) {
  const play = document.querySelector('.play');
  const player = document.querySelector('.player');
  const note = document.querySelector('#video-note');
  try {
    if (!source) throw new Error();
    const url = new URL(source, document.baseURI);
    if (!['https:', 'http:'].includes(url.protocol)) throw new Error();
    play.href = url.href;
    play.target = '_blank';
    play.rel = 'noopener noreferrer';
    play.hidden = false;
    const embed = embeddedVideo(url);
    const direct = /\.(mp4|webm|ogv)$/i.test(url.pathname);
    if (!embed && !direct) return;
    play.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      const media = document.createElement(direct ? 'video' : 'iframe');
      if (direct) {
        media.controls = true;
        media.playsInline = true;
        media.src = url.href;
      } else {
        media.title = 'Видео выступления «Феерии»';
        media.allow = 'autoplay; fullscreen; picture-in-picture';
        media.allowFullscreen = true;
        media.src = embed;
      }
      player.classList.add('playing');
      player.replaceChildren(media);
      if (direct) media.play().catch(() => {});
      const original = document.createElement('a');
      original.href = url.href;
      original.target = '_blank';
      original.rel = 'noopener noreferrer';
      original.textContent = 'Открыть видео отдельно';
      note.append(original);
    });
  } catch {
    note.textContent = 'Видео скоро появится.';
  }
}

function parseConfig(text) {
  const sections = new Map();
  let section;
  for (const line of text.split(/\r?\n/)) {
    const value = line.trim();
    if (!value) continue;
    if (value.startsWith('[') && value.endsWith(']')) {
      section = [];
      sections.set(value.slice(1, -1).trim().toLowerCase(), section);
    } else if (section) {
      section.push(value);
    }
  }
  return sections;
}

async function init() {
  try {
    const response = await fetch('config.txt', {cache: 'no-store'});
    if (!response.ok) throw new Error();
    const settings = parseConfig(await response.text());
    const cover = settings.get('обложка видео')?.[0];
    if (cover && !/[/\\]/.test(cover)) {
      const poster = document.querySelector('.player img');
      poster.src = 'image/' + encodeURIComponent(cover);
	  const mobileCover = document.createElement('source');
mobileCover.media = '(max-width: 650px)';
mobileCover.srcset = 'image/video-mobile.png';

const picture = document.createElement('picture');
picture.style.display = 'block';
picture.style.height = '100%';

poster.replaceWith(picture);
picture.append(mobileCover, poster);
      poster.hidden = false;
    }
    loadGallery(settings.get('карусель') || []);
    loadVideo(settings.get('видео')?.[0]);
  } catch {
    document.querySelector('#gallery-note').textContent = 'Не удалось прочитать config.txt.';
    document.querySelector('#video-note').textContent = 'Не удалось прочитать config.txt.';
  }
}

init();
