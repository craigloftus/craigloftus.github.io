// Scroll-driven story (see layouts/_shortcodes/story.html and assets/css/story.css).
//
// .story is made tall (one --story-seg per step, a short one for the last,
// plus the height of the stage) and its .story-stage sticks. Scroll progress through
// .story is split into one segment per step:
//
//   on entering a step   the cursor sets off (time-based, CSS transition)
//                        from where it was to this step's tap point, leaning
//                        a little the way it is going, then settling upright
//   PRESS                it clicks (squeeze + ripple)
//   PRESS..SLIDE0        it dwells on the result
//   SLIDE0..SLIDE1       the view slides sideways to the next screenshot,
//                        under scroll control
//
// At the segment boundary the next step is current. After the last step the
// element ends and the page scrolls on. Scrolling back runs it in reverse.
(function () {
  var stories = document.querySelectorAll('[data-story]');
  if (!stories.length) return;
  var PRESS = 0.45, SLIDE0 = 0.7, SLIDE1 = 0.97;
  var DOCK = { x: 11, y: 10 };
  var DART_AXIS = 135; // the dart points up-left at rest, so heading + 135 = rotation
  var REST = window.innerWidth < 640 ? 4 : 7;   // px below the tap point where the tip rests (less on phones, clear of the caption)
  var LEAN = 30;       // but it only ever leans this far (degrees) either way, so it stays a pointer
  var LAST = 0.35;     // the last step's share of a segment (matches --story-last in story.css)

  function ease(p) { return p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2; }
  function clamp01(v) { return Math.min(1, Math.max(0, v)); }

  stories.forEach(function (story) {
    var frames = Array.prototype.slice.call(story.querySelectorAll('.story-frame'));
    var n = frames.length;
    if (n < 2) return;
    var browser = story.querySelector('.story-browser');
    var stage = story.querySelector('.story-stage');
    // The scroll track is the story less the pinned stage; tell the CSS how
    // tall the stage is so the track ends when the last step does.
    // It also measures the caption strip (every step's is as tall as the
    // longest) and tells the CSS, which sizes the frame to fit the window with
    // that much room for it. A narrower frame can wrap the captions onto more
    // lines, so at a given window size the figure only ever grows.
    var pill = story.querySelector('.story-pill'), cap = 0, capFor = '';
    function measure() {
      var key = window.innerWidth + 'x' + window.innerHeight;
      if (key !== capFor) { capFor = key; cap = 0; browser.style.removeProperty('--story-cap'); }
      for (var i = 0; i < 4; i++) {
        var h = pill.offsetHeight;
        if (h <= cap) break;
        cap = h; browser.style.setProperty('--story-cap', cap + 'px');
      }
      story.style.setProperty('--story-stage', stage.offsetHeight + 'px');
    }
    function track_() { return story.offsetHeight - stage.offsetHeight; }
    function pinTop() { return parseFloat(getComputedStyle(stage).top) || 0; }   // where the stage sticks
    var bar = story.querySelector('.story-bar');
    var view = story.querySelector('.story-view');
    var track = story.querySelector('.story-track');
    var cursor = story.querySelector('.story-cursor');
    var rot = story.querySelector('.story-cursor-rot');
    var taps = frames.map(function (f) {
      var t = f.getAttribute('data-tap');
      return t ? t.split(',').map(parseFloat) : null;
    });
    var imgs = frames.map(function (f) { return f.querySelector('img'); });
    var span = n - 1 + LAST;   // scroll segments: one per step, a short one for the last
    story.setAttribute('data-enhanced', '');

    var current = -1, pressed = false, started = false;
    var at = { x: DOCK.x, y: DOCK.y };
    var moving = false, moveTimer = 0;   // true while the cursor is in flight; the click and slide wait for it

    // Where the cursor should be for step i: its tap point, or the dock.
    function point(i) {
      var tap = started ? taps[i] : null;
      if (!tap) return { x: DOCK.x, y: DOCK.y };
      // The tap is a percentage of the whole image. On narrow screens the
      // image is cropped (object-fit: cover, positioned at the frame's focus),
      // so work out where that point falls in the box that is showing.
      var img = imgs[i], w = img.offsetWidth, h = img.offsetHeight;
      var ratio = (img.naturalWidth || +img.getAttribute('width')) / (img.naturalHeight || +img.getAttribute('height'));
      var full = Math.max(w, h * ratio);   // the image's drawn width; wider than the box when cropped
      var fx = parseFloat(frames[i].getAttribute('data-focus')) / 100;
      var x = tap[0] / 100 * full - (full - w) * fx;
      // The tip rests a little below the point, so the arrow hangs under the label it is about to click.
      return { x: Math.min(w - 4, Math.max(4, x)), y: bar.offsetHeight + Math.min(h - 3, tap[1] / 100 * h + REST) };
    }

    // Send the cursor to the point for step i. The svg translates (long ease),
    // the dart inside turns to face the direction first and settles back upright
    // once it has arrived.
    function moveCursor(i, instant) {
      var to = point(i);
      var dx = to.x - at.x, dy = to.y - at.y, dist = Math.hypot(dx, dy);
      cursor.classList.toggle('is-instant', !!instant);
      clearTimeout(moveTimer);
      moving = false;
      if (dist > 2 && !instant) {
        var heading = Math.atan2(dy, dx) * 180 / Math.PI + DART_AXIS;
        heading = ((heading + 540) % 360) - 180;                    // -180..180
        heading = Math.max(-LEAN, Math.min(LEAN, heading));
        rot.style.transform = 'rotate(' + heading.toFixed(1) + 'deg)';
        cursor.classList.add('is-moving');
        moving = true;
        // In case transitionend never comes (hidden tab, interrupted move).
        moveTimer = setTimeout(arrived, 2000);
      }
      cursor.style.transform = 'translate(' + to.x.toFixed(1) + 'px,' + to.y.toFixed(1) + 'px)';
      at = to;
      browser.style.setProperty('--cx', to.x.toFixed(1) + 'px');
      browser.style.setProperty('--cy', to.y.toFixed(1) + 'px');
    }
    function arrived() {
      clearTimeout(moveTimer);
      if (!moving) return;
      moving = false;
      cursor.classList.remove('is-moving');
      rot.style.transform = 'rotate(0deg)';
      update(); // the click or slide may have been waiting on this
    }
    cursor.addEventListener('transitionend', function (e) {
      if (e.target === cursor) arrived();
    });

    function update() {
      var rect = story.getBoundingClientRect();
      var total = track_();
      if (total <= 0) return;
      var t = clamp01((pinTop() - rect.top) / total);
      var x = t * span;
      var s = Math.min(n - 1, Math.floor(x));
      var sub = x - s;
      var canAdvance = s < n - 1;

      var nowStarted = t > 0.005;
      if (nowStarted !== started) {
        started = nowStarted;
        story.classList.toggle('is-started', started);
        moveCursor(s);
      }

      if (s !== current) {
        frames.forEach(function (f, i) { f.classList.toggle('is-on', i === s); });
        story.classList.toggle('is-last', s === n - 1 && !taps[s]);
        current = s;
        if (pressed) { pressed = false; story.classList.remove('is-pressed'); }
        moveCursor(s);
      }

      // Nothing happens on the page until the cursor has landed: a fast scroll
      // waits for it, then the click and the slide catch up.
      var pr = canAdvance && taps[s] && sub >= PRESS && !moving;
      if (!!pr !== pressed) { pressed = !!pr; story.classList.toggle('is-pressed', pressed); }

      var slide = 0;
      if (canAdvance && sub > SLIDE0 && !moving) slide = ease(Math.min(1, (sub - SLIDE0) / (SLIDE1 - SLIDE0)));
      track.style.setProperty('--story-x', String(-(s + slide) * 100));
      var sliding = slide > 0.01 && slide < 0.99;
      story.classList.toggle('is-sliding', sliding);
      // The incoming frame shows its own caption as it slides in, so the strip
      // under the picture is never an empty panel mid-slide.
      // From the moment the slide starts, including once it has finished but
      // before the scroll reaches the next step, the incoming frame's caption shows.
      frames.forEach(function (f, i) { f.classList.toggle('is-next', slide > 0.01 && i === s + 1); });
    }

    // Click or tap on the frame: jump to the start of the next step.
    stage.addEventListener('click', function () {
      var top = story.getBoundingClientRect().top + window.scrollY - pinTop();
      var seg = track_() / span;
      var next = Math.min(n - 1, current + 1);
      window.scrollTo({ top: top + next * seg + 2, behavior: 'smooth' });
    });

    var ticking = false;
    function onScroll() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () { ticking = false; update(); });
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', function () { measure(); onScroll(); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { capFor = ''; measure(); update(); });
    // The view's size changes with the viewport and as lazy images arrive;
    // keep the cursor on its point without animating.
    if ('ResizeObserver' in window) {
      var lastW = view.offsetWidth, lastH = view.offsetHeight;
      new ResizeObserver(function () {
        if (view.offsetWidth === lastW && view.offsetHeight === lastH) return;
        lastW = view.offsetWidth; lastH = view.offsetHeight;
        measure();
        moveCursor(Math.max(0, current), true);
      }).observe(view);
    }
    measure();
    moveCursor(0, true);
    update();

    // Deep link (#story-step-N, N may be fractional, e.g. 2.5 for halfway
    // through step 2): the anchors only take their positions once the story
    // is enhanced, so land on the step ourselves, just inside it.
    var m = /^#story-step-(\d+(?:\.\d+)?)$/.exec(location.hash);
    if (m) {
      var i = Math.min(n - 1, Math.max(0, parseFloat(m[1]) - 1));
      var top = story.getBoundingClientRect().top + window.scrollY - pinTop();
      var seg = track_() / span;
      window.scrollTo(0, top + i * seg + 2);
    }
  });
})();
