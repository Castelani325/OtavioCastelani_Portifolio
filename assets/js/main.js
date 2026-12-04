/* Portfólio Otávio Castelani — comportamento da página.
   Sem dependências. Tudo que é animação respeita prefers-reduced-motion;
   loops contínuos só rodam em telas >= 1024 px e pausam fora da tela. */
(function () {
  'use strict';

  var html = document.documentElement;
  var mqReduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var mqWide = window.matchMedia('(min-width: 1024px)');
  var motion = false;
  var rich = false;

  function setModes() {
    motion = !mqReduce.matches;
    rich = motion && mqWide.matches;
    html.classList.toggle('motion', motion);
    html.classList.toggle('rich', rich);
  }
  setModes();
  onChange(mqReduce, setModes);
  onChange(mqWide, setModes);

  function onChange(mq, fn) {
    if (mq.addEventListener) mq.addEventListener('change', fn);
    else if (mq.addListener) mq.addListener(fn);
  }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  var hasIO = 'IntersectionObserver' in window;

  /* ------------------------------------------------------------------ i18n */
  var PT = window.I18N_PT || {};
  var EN = {
    'hud.p0': 'STATUS · TAKEOFF',
    'hud.p1': 'STATUS · CLIMBING',
    'hud.p2': 'STATUS · ROUTING TO PROD'
  };
  var i18nNodes = $$('[data-i18n],[data-i18n-attr]');
  i18nNodes.forEach(function (el) {
    var key = el.getAttribute('data-i18n');
    if (key && !(key in EN)) EN[key] = el.textContent;
    var attrs = el.getAttribute('data-i18n-attr');
    if (attrs) attrs.split(';').forEach(function (pair) {
      var p = pair.split(':');
      if (!(p[1] in EN)) EN[p[1]] = el.getAttribute(p[0]);
    });
  });
  var metaDesc = $('meta[name="description"]');
  EN['meta.title'] = document.title;
  EN['meta.desc'] = metaDesc ? metaDesc.getAttribute('content') : '';

  var lang = 'en';
  var hudPhase = 'live';
  function t(key) {
    var d = lang === 'pt' ? PT : EN;
    return d[key] != null ? d[key] : EN[key];
  }

  function applyLang(next, persist) {
    lang = next === 'pt' ? 'pt' : 'en';
    i18nNodes.forEach(function (el) {
      var key = el.getAttribute('data-i18n');
      if (key) { var v = t(key); if (v != null) el.textContent = v; }
      var attrs = el.getAttribute('data-i18n-attr');
      if (attrs) attrs.split(';').forEach(function (pair) {
        var p = pair.split(':'); var v2 = t(p[1]);
        if (v2 != null) el.setAttribute(p[0], v2);
      });
    });
    html.lang = lang === 'pt' ? 'pt-BR' : 'en';
    document.title = t('meta.title');
    if (metaDesc) metaDesc.setAttribute('content', t('meta.desc'));
    $$('.lang__btn').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-lang') === lang));
    });
    var st = $('#hud-status');
    if (st && hudPhase !== 'live') st.textContent = t('hud.' + hudPhase);
    formatNumbers();
    if (persist) {
      try { localStorage.setItem('oc-lang', lang); } catch (e) { /* modo privado */ }
      try {
        var url = new URL(window.location.href);
        if (lang === 'pt') url.searchParams.set('lang', 'pt'); else url.searchParams.delete('lang');
        window.history.replaceState(null, '', url.toString());
      } catch (e) { /* file:// pode recusar */ }
    }
    document.dispatchEvent(new CustomEvent('langchange'));
  }

  $$('.lang__btn').forEach(function (b) {
    b.addEventListener('click', function () { applyLang(b.getAttribute('data-lang'), true); });
  });

  /* ------------------------------------------------------ números (locale) */
  var nums = $$('.num[data-value]');
  function fmt(v, d) {
    return new Intl.NumberFormat(lang === 'pt' ? 'pt-BR' : 'en-US', {
      minimumFractionDigits: d, maximumFractionDigits: d
    }).format(v);
  }
  function formatNumbers() {
    nums.forEach(function (el) {
      if (el._counting) return;
      el.textContent = fmt(Number(el.getAttribute('data-value')), Number(el.getAttribute('data-decimals') || 0));
    });
  }

  function countUp(el) {
    var target = Number(el.getAttribute('data-value'));
    var d = Number(el.getAttribute('data-decimals') || 0);
    el.textContent = fmt(target, d);
    el.style.display = 'inline-block';
    el.style.minWidth = Math.ceil(el.getBoundingClientRect().width) + 'px';
    el._counting = true;
    var t0 = null, dur = 1100;
    function step(now) {
      if (t0 === null) t0 = now;
      var p = Math.min(1, (now - t0) / dur);
      var e = 1 - Math.pow(1 - p, 3);
      var v = target * e;
      el.textContent = fmt(d ? v : Math.round(v), d);
      if (p < 1) requestAnimationFrame(step);
      else {
        el._counting = false;
        el.textContent = fmt(target, d);
        el.style.minWidth = ''; el.style.display = '';
      }
    }
    el.textContent = fmt(0, d);
    requestAnimationFrame(step);
  }

  /* idioma inicial: ?lang=pt > preferência salva > inglês */
  var initial = 'en';
  try {
    var qp = new URLSearchParams(window.location.search).get('lang');
    var saved = localStorage.getItem('oc-lang');
    initial = qp === 'pt' || qp === 'en' ? qp : (saved === 'pt' ? 'pt' : 'en');
  } catch (e) { /* ignora */ }
  if (initial !== 'en') applyLang(initial, false);

  /* ------------------------------------------------ entrada na tela (once) */
  function once(selector, cb, opts) {
    var els = $$(selector);
    if (!hasIO) { els.forEach(cb); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { io.unobserve(en.target); cb(en.target); }
      });
    }, opts || { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    els.forEach(function (el) { io.observe(el); });
  }
  function visibility(selector, cb) {
    var els = $$(selector);
    if (!hasIO) { els.forEach(function (el) { cb(el, true); }); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { cb(en.target, en.isIntersecting); });
    }, { threshold: 0 });
    els.forEach(function (el) { io.observe(el); });
  }

  $$('.logbook').forEach(function (l) { $$('li', l).forEach(function (li, i) { li.style.setProperty('--k', String(i % 6)); }); });
  once('.reveal, .chart, .plats, .line, .profile-wrap, .logbook', function (el) { el.classList.add('is-in'); });
  visibility('.line, .plats, .uh60, .rbf', function (el, on) { el.classList.toggle('is-visible', on); });

  if (motion) {
    once('[data-count]', countUp, { threshold: 0.6 });
  }

  /* ------------------------------------------------------ checklist de voo */
  var cl = $('[data-checklist]');
  if (cl) {
    var checks = $$('.fpbox', cl);
    var fill = $('.fp__fill', cl);
    var setP = function (n) { if (fill) fill.style.setProperty('--p', String(n / checks.length)); };
    var finish = function () {
      checks.forEach(function (c) { c.classList.add('is-checked'); });
      setP(checks.length); cl.classList.add('is-done');
    };
    if (!motion) finish();
    else {
      setP(0);
      once('[data-checklist]', function () {
        var i = 0;
        (function tick() {
          if (i >= checks.length) { cl.classList.add('is-done'); return; }
          checks[i].classList.add('is-checked'); i++; setP(i);
          setTimeout(tick, 330);
        })();
      }, { threshold: 0.2 });
    }
  }

  /* ------------------------------------------------- HUD: ideia -> produção */
  (function hero() {
    var svg = $('.hud__svg');
    if (!svg || !motion) return;
    var flight = $('#hud-flight', svg), trace = $('#hud-trace', svg);
    var plane = $('#hud-plane', svg), pulse = $('#hud-pulse', svg);
    var chip = $('#hud-chip', svg), status = $('#hud-status', svg);
    var wps = $$('.wp', svg);
    if (!flight.getTotalLength) return;
    var L1 = flight.getTotalLength(), L2 = trace.getTotalLength();

    flight.style.strokeDasharray = L1; flight.style.strokeDashoffset = L1;
    trace.style.strokeDasharray = L2; trace.style.strokeDashoffset = L2;
    wps.forEach(function (w) { w.classList.remove('is-on'); });
    chip.classList.remove('is-on');
    setPhase('p0');

    function setPhase(p) { hudPhase = p; status.textContent = t(p === 'live' ? 'hud.live' : 'hud.' + p); }
    function ease(x) { return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2; }
    function at(path, len, dist) {
      var a = path.getPointAtLength(dist);
      var b = path.getPointAtLength(Math.min(len, dist + 0.5));
      var c = dist + 0.5 > len ? path.getPointAtLength(Math.max(0, dist - 0.5)) : a;
      var ang = dist + 0.5 > len ? Math.atan2(a.y - c.y, a.x - c.x) : Math.atan2(b.y - a.y, b.x - a.x);
      return { x: a.x, y: a.y, deg: ang * 180 / Math.PI };
    }
    var T1 = 1700, T2 = 900, t0 = null;
    function frame(now) {
      if (t0 === null) t0 = now;
      var el = now - t0;
      if (el <= T1) {
        var k = ease(el / T1), d = L1 * k, r = at(flight, L1, d);
        flight.style.strokeDashoffset = String(L1 - d);
        plane.setAttribute('transform', 'translate(' + r.x.toFixed(1) + ' ' + r.y.toFixed(1) + ') rotate(' + r.deg.toFixed(1) + ')');
        wps[0].classList.add('is-on');
        if (k > 0.42 && hudPhase === 'p0') { wps[1].classList.add('is-on'); setPhase('p1'); }
      } else if (el <= T1 + T2) {
        if (hudPhase !== 'p2') {
          flight.style.strokeDashoffset = '0';
          plane.setAttribute('transform', 'translate(250 118) rotate(-7)');
          wps[1].classList.add('is-on'); wps[2].classList.add('is-on'); setPhase('p2');
        }
        var k2 = ease((el - T1) / T2), d2 = L2 * k2, p = trace.getPointAtLength(d2);
        trace.style.strokeDashoffset = String(L2 - d2);
        pulse.setAttribute('cx', p.x.toFixed(1)); pulse.setAttribute('cy', p.y.toFixed(1)); pulse.setAttribute('opacity', '1');
        if (k2 > 0.55) wps[3].classList.add('is-on');
      } else {
        trace.style.strokeDashoffset = '0';
        pulse.setAttribute('opacity', '0');
        wps.forEach(function (w) { w.classList.add('is-on'); });
        chip.classList.add('is-on');
        setPhase('live');
        startLoops();
        return;
      }
      requestAnimationFrame(frame);
    }
    setTimeout(function () { requestAnimationFrame(frame); }, 350);

    var loopsOn = false;
    function startLoops() {
      if (!rich || loopsOn || !svg.pauseAnimations) return;
      loopsOn = true;
      $$('.hud__pulse--loop', svg).forEach(function (c) {
        c.setAttribute('opacity', '1');
        var a = c.querySelector('animateMotion');
        if (a && a.beginElement) a.beginElement();
      });
      visibility('.hud', function (_el, on) { if (on) svg.unpauseAnimations(); else svg.pauseAnimations(); });
    }
  })();

  /* ------------------------------------------- pick-and-place (desktop) */
  once('[data-pnp]', function (pnp) {
    if (!rich || !pnp.animate) { pnp.classList.add('is-done'); return; }
    var head = $('.pnp__head', pnp), beam = $('.pnp__beam', pnp);
    var comps = $$('.comp', pnp);
    var cur = { x: 0, y: 0 };
    var i = 0;
    pnp.classList.add('is-running');
    function rel(c) {
      var b = pnp.getBoundingClientRect(), r = c.getBoundingClientRect();
      return { x: r.left - b.left + r.width / 2, y: r.top - b.top + r.height / 2 };
    }
    var first = rel(comps[0]);
    cur = { x: first.x, y: first.y - 40 };
    function step() {
      if (i >= comps.length) {
        pnp.classList.add('is-done'); pnp.classList.remove('is-running'); return;
      }
      var c = comps[i], to = rel(c);
      var opts = { duration: 460, easing: 'cubic-bezier(.45,0,.2,1)', fill: 'forwards' };
      beam.animate([{ transform: 'translateY(' + cur.y + 'px)' }, { transform: 'translateY(' + to.y + 'px)' }], opts);
      var a = head.animate([
        { transform: 'translate(' + cur.x + 'px,' + cur.y + 'px)' },
        { transform: 'translate(' + to.x + 'px,' + to.y + 'px)' }
      ], opts);
      a.onfinish = function () {
        head.animate([
          { transform: 'translate(' + to.x + 'px,' + to.y + 'px) scale(1)' },
          { transform: 'translate(' + to.x + 'px,' + to.y + 'px) scale(.78)' },
          { transform: 'translate(' + to.x + 'px,' + to.y + 'px) scale(1)' }
        ], { duration: 240, easing: 'ease-out' });
        c.classList.add('is-placed');
        cur = to; i++;
        setTimeout(step, 230);
      };
    }
    step();
  }, { threshold: 0.35 });

  /* --------------------------------------------- barra fixa (celular) */
  (function dock() {
    var bar = $('[data-dock]'), heroCta = $('[data-hero-cta]'), contact = $('#contact');
    if (!bar || !hasIO) { if (bar) bar.classList.add('is-on'); return; }
    var heroOn = true, contactOn = false;
    function update() { bar.classList.toggle('is-on', !heroOn && !contactOn); }
    new IntersectionObserver(function (e) { heroOn = e[0].isIntersecting; update(); }).observe(heroCta);
    new IntersectionObserver(function (e) { contactOn = e[0].isIntersecting; update(); }, { threshold: 0.15 }).observe(contact);
  })();

  /* ------------------------- popover: alternativa para navegadores antigos */
  var nativePopover = typeof HTMLElement !== 'undefined' && Object.prototype.hasOwnProperty.call(HTMLElement.prototype, 'popover');
  if (!nativePopover) {
    html.classList.add('no-popover');
    var openEl = null, lastTrigger = null;
    var close = function (p) {
      p.classList.remove('is-open');
      if (openEl === p) openEl = null;
      if (lastTrigger) lastTrigger.focus();
    };
    document.addEventListener('click', function (e) {
      var trg = e.target.closest ? e.target.closest('[popovertarget]') : null;
      if (trg) {
        var p = document.getElementById(trg.getAttribute('popovertarget'));
        if (!p) return;
        e.preventDefault();
        var hide = trg.getAttribute('popovertargetaction') === 'hide' || p.classList.contains('is-open');
        if (openEl && openEl !== p) close(openEl);
        if (hide) { close(p); return; }
        lastTrigger = trg; p.classList.add('is-open'); openEl = p;
        p.setAttribute('tabindex', '-1'); p.focus();
        return;
      }
      if (openEl && !openEl.contains(e.target)) close(openEl);
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && openEl) close(openEl); });
  }

  /* ------------------------------- copiar e-mail (com alternativa em HTTP) */
  var copyStatus = $('#copy-status');
  $$('[data-copy]').forEach(function (btn) {
    var timer = null;
    btn.addEventListener('click', function () {
      var text = btn.getAttribute('data-copy');
      var done = function (ok) {
        if (!ok) { window.location.href = 'mailto:' + text; return; }
        btn.classList.remove('is-copied');
        void btn.offsetWidth; // reinicia a animação do carimbo
        btn.classList.add('is-copied');
        if (copyStatus) copyStatus.textContent = t('c.copied') + ' ' + text;
        clearTimeout(timer);
        timer = setTimeout(function () {
          btn.classList.remove('is-copied');
          if (copyStatus) copyStatus.textContent = '';
        }, 2200);
      };
      var fallback = function () {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;';
        document.body.appendChild(ta);
        ta.select();
        ta.setSelectionRange(0, text.length);
        var ok = false;
        try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
        ta.parentNode.removeChild(ta);
        btn.focus();
        done(ok);
      };
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(function () { done(true); }, fallback);
      } else {
        fallback();
      }
    });
  });
})();
