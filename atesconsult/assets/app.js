/* Erkan Ates AZAV Consult – Interaktionen (Vanilla JS, keine Abhängigkeiten) */
(() => {
  'use strict';

  /* ---------- Einstellungen: hier anpassen ---------- */
  const CONFIG = {
    // Adresse, die das Formular als JSON per POST entgegennimmt.
    // Leer = die Anfrage wird im E-Mail-Programm des Besuchers vorbereitet.
    formEndpoint: '',
    // Link des Buchungskalenders (Calendly, Cal.com ...). Leer = Hinweis mit Telefonnummer.
    // Der Kalender lädt erst nach Klick, vorher fließen keine Daten zum Anbieter.
    bookingUrl: '',
    email: 'info@atesconsult.de',
  };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const wide = matchMedia('(min-width: 768px)');
  const clamp = (n) => Math.min(1, Math.max(0, n));

  /* ---------- Mobiles Menü ---------- */
  const menuBtn = $('#menu-btn');
  const menu = $('#menu');
  if (menuBtn && menu) {
    const setMenu = (open) => {
      menu.hidden = !open;
      menuBtn.setAttribute('aria-expanded', String(open));
      menuBtn.setAttribute('aria-label', open ? 'Menü schließen' : 'Menü öffnen');
    };
    menuBtn.addEventListener('click', () => setMenu(menu.hidden));
    menu.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
    document.addEventListener('click', (e) => { if (!menu.hidden && !e.target.closest('.nav')) setMenu(false); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !menu.hidden) { setMenu(false); menuBtn.focus(); }
    });
  }

  /* ---------- Einblenden (Blur Fade) und Zähler (Number Ticker) ---------- */
  const countUp = (el) => {
    const target = Number(el.dataset.count);
    const start = performance.now();
    const tick = (now) => {
      const t = clamp((now - start) / 1400);
      el.textContent = Math.round(target * (1 - (1 - t) ** 4));
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  const once = (els, options, fn) => {
    const io = new IntersectionObserver((entries) => entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      io.unobserve(entry.target);
      fn(entry.target);
    }), options);
    els.forEach((el) => io.observe(el));
  };
  once($$('[data-reveal]'), { rootMargin: '0px 0px -8% 0px' }, (el) => el.classList.add('is-visible'));
  if (!reduceMotion.matches) {
    const counters = $$('[data-count]');
    counters.forEach((el) => { el.textContent = '0'; });
    once(counters, { threshold: 0.6 }, countUp);
  }

  /* ---------- Aktiver Menüpunkt ---------- */
  const navLinks = $$('.nav-link[href^="#"]');
  const spy = new IntersectionObserver((entries) => entries.forEach((entry) => {
    navLinks.filter((a) => a.hash === `#${entry.target.id}`).forEach((a) => {
      if (entry.isIntersecting) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    });
  }), { rootMargin: '-45% 0px -50% 0px' });
  new Set(navLinks.map((a) => a.hash)).forEach((hash) => { const s = $(hash); if (s) spy.observe(s); });

  /* ---------- Scroll-Effekte: Navigation, Parallax, Timeline ----------
     Ein gemeinsamer Durchlauf pro Bild. Positionen werden nur beim Laden und
     bei Größenänderungen gemessen, beim Scrollen wird nur transform gesetzt. */
  const header = $('#header');
  const hero = $('#hero');
  const heroDark = $('.hero-dark');
  if (hero) {
    // Hero-Text für die dunkle Hälfte spiegeln (nur Optik, für Screenreader und Tastatur gesperrt)
    const copy = $('.hero-copy', hero).cloneNode(true);
    const title = $('h1', copy);
    const mirror = document.createElement('p');
    mirror.className = `${title.className} hero-title`;
    mirror.innerHTML = title.innerHTML;
    title.replaceWith(mirror);
    heroDark.append(copy);
    heroDark.inert = true;
  }
  const layers = $$('[data-parallax]').map((el) => ({ el, speed: Number(el.dataset.parallax), hero: 'hero' in el.dataset }));
  const steps = $$('.step').map((el) => ({ el, fill: $('.step-fill', el) }));
  let vh = 0;
  let heroHeight = 1;
  let queued = false;

  const measure = () => {
    vh = innerHeight;
    if (heroDark) heroHeight = heroDark.offsetHeight;
    layers.forEach((l) => {
      l.el.style.transform = '';
      const r = l.el.getBoundingClientRect();
      l.center = r.top + scrollY + r.height / 2;
    });
    steps.forEach((s) => {
      s.top = s.el.getBoundingClientRect().top + scrollY + 24; // Mitte des Kreises
      s.height = s.el.offsetHeight;
    });
    render();
  };

  const render = () => {
    queued = false;
    const y = scrollY;
    header?.classList.toggle('is-scrolled', y > 24);

    // Diagonal-Schnitt: von 57 % bis ganz nach links, während der Hero hinausscrollt
    if (heroDark && !reduceMotion.matches && y < heroHeight) {
      heroDark.style.setProperty('--cut', `${(57 - 70 * clamp(y / (heroHeight * 0.55))).toFixed(2)}%`);
    }

    // Auf Mobilgeräten und bei reduzierter Bewegung bleibt alles an seinem Platz
    if (wide.matches && !reduceMotion.matches) {
      layers.forEach(({ el, speed, hero, center }) => {
        const distance = hero ? y : y + vh / 2 - center;
        if (Math.abs(distance) < vh * 1.5) el.style.transform = `translate3d(0, ${(distance * speed).toFixed(1)}px, 0)`;
      });
    }

    const marker = y + vh * 0.6;
    steps.forEach(({ el, fill, top, height }) => {
      const done = reduceMotion.matches || marker >= top;
      el.classList.toggle('is-done', done);
      if (fill) fill.style.transform = `scaleY(${reduceMotion.matches ? 1 : clamp((marker - top) / height)})`;
    });
  };

  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(render); } };
  addEventListener('scroll', queue, { passive: true });
  new ResizeObserver(measure).observe(document.body); // auch wenn die FAQ die Seite verlängert
  addEventListener('resize', measure);
  reduceMotion.addEventListener('change', measure);

  /* ---------- Lichtkante der Bento-Karten (Magic Card) ---------- */
  $$('.card-hover').forEach((card) => card.addEventListener('pointermove', (e) => {
    const r = card.getBoundingClientRect();
    card.style.setProperty('--mx', `${e.clientX - r.left}px`);
    card.style.setProperty('--my', `${e.clientY - r.top}px`);
  }));

  /* ---------- FAQ ---------- */
  $$('.faq-btn').forEach((btn) => btn.addEventListener('click', () => {
    const open = btn.getAttribute('aria-expanded') !== 'true';
    btn.setAttribute('aria-expanded', String(open));
    document.getElementById(btn.getAttribute('aria-controls')).classList.toggle('is-open', open);
  }));

  /* ---------- Terminbuchung: lädt erst nach Klick ---------- */
  const booking = $('#booking');
  if (booking && CONFIG.bookingUrl) {
    const btn = $('#booking-load');
    $('#booking-text').textContent = 'Mit dem Klick wird der Kalender eines externen Anbieters geladen. Dabei werden Daten wie Ihre IP-Adresse übertragen.';
    $('#booking-call').hidden = true;
    btn.hidden = false;
    btn.addEventListener('click', () => {
      const frame = document.createElement('iframe');
      frame.src = CONFIG.bookingUrl;
      frame.title = 'Termin für das Erstgespräch buchen';
      frame.className = 'h-[640px] w-full rounded-field border-0';
      booking.replaceChildren(frame);
    });
  }

  /* ---------- Kontaktformular ---------- */
  const form = $('#contact-form');
  if (!form) return;
  const status = $('#form-status');
  const submit = $('#form-submit');

  // Links wie "Trägerzertifizierung anfragen" wählen das Thema vor
  $$('[data-topic]').forEach((a) => a.addEventListener('click', () => {
    form.elements.thema.value = a.dataset.topic;
    validate(form.elements.thema);
  }));

  const messages = {
    name: () => 'Bitte geben Sie Ihren Namen ein.',
    email: (f) => (f.value.trim() ? 'Diese E-Mail-Adresse ist unvollständig. Beispiel: name@akademie.de' : 'Bitte geben Sie Ihre E-Mail-Adresse ein.'),
    thema: () => 'Bitte wählen Sie ein Thema aus.',
    nachricht: () => 'Bitte beschreiben Sie kurz Ihr Anliegen.',
    datenschutz: () => 'Ohne Ihre Einwilligung dürfen wir die Anfrage nicht bearbeiten.',
  };
  const validate = (field) => {
    const blank = field.type !== 'checkbox' && !field.value.trim();
    const badMail = field.type === 'email' && !/^\S+@\S+\.\S{2,}$/.test(field.value.trim());
    const ok = field.checkValidity() && !blank && !badMail;
    field.setAttribute('aria-invalid', String(!ok));
    $(`#${field.id}-error`).textContent = ok ? '' : messages[field.name](field);
    return ok;
  };
  const fields = Object.keys(messages).map((name) => form.elements[name]);
  // Erst nach dem ersten Fehler live prüfen, nicht schon beim Tippen
  fields.forEach((f) => f.addEventListener('input', () => { if (f.getAttribute('aria-invalid') === 'true') validate(f); }));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    status.textContent = '';
    const invalid = fields.filter((f) => !validate(f));
    if (invalid.length) { invalid[0].focus(); return; }

    const data = Object.fromEntries(new FormData(form));
    if (!CONFIG.formEndpoint) {
      const body = `${data.nachricht}\n\n${data.name}\n${data.email}`;
      location.href = `mailto:${CONFIG.email}?subject=${encodeURIComponent(`Anfrage: ${data.thema}`)}&body=${encodeURIComponent(body)}`;
      status.textContent = `Ihr E-Mail-Programm öffnet sich mit der fertigen Nachricht. Bitte dort noch absenden. Falls sich nichts öffnet, schreiben Sie an ${CONFIG.email}.`;
      return;
    }
    const label = submit.textContent;
    submit.disabled = true;
    submit.textContent = 'Wird gesendet…';
    try {
      const res = await fetch(CONFIG.formEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      form.reset();
      status.textContent = 'Ihre Anfrage ist angekommen. Wir melden uns bei Ihnen.';
    } catch {
      status.textContent = `Die Anfrage konnte nicht gesendet werden. Bitte versuchen Sie es erneut oder schreiben Sie an ${CONFIG.email}.`;
    } finally {
      submit.disabled = false;
      submit.textContent = label;
    }
  });
})();
