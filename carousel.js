/* Horizontal strip for every .carousel on the page.
   - All images/videos side by side, scaled to one shared height
   - ← / → buttons step from item to item, arrows grey out at both ends
   - Click on an item = scroll it to the left edge (or step on if already there)
   - Swipe on phones and trackpads = native horizontal scrolling
   - Arrow keys work once the strip is clicked or tabbed into
   - Quietly preloads the images just off screen
   - Videos: all of them play together, but only once the strip comes into
     the window. Scroll the page past it and they freeze where they are.
   - Hides the arrows if a project fits into the window anyway

   Videos in a strip need width and height attributes (or at least a
   poster), otherwise the browser does not know their proportions before
   the file is loaded and the strip collapses. */

document.querySelectorAll('.carousel').forEach(function (carousel) {
  var slides = carousel.querySelector('.slides');
  if (!slides) return;

  var items = Array.prototype.filter.call(slides.children, function (el) {
    return el.tagName === 'IMG' || el.tagName === 'VIDEO';
  });
  if (items.length === 0) return;

  var nav = carousel.querySelector('.carousel-nav');
  var prevBtn = carousel.querySelector('.prev');
  var nextBtn = carousel.querySelector('.next');

  var videos = items.filter(function (el) { return el.tagName === 'VIDEO'; });

  var FUZZ = 4; // tolerance against rounding errors

  // ---------------------------------------------------------------
  // videos
  // ---------------------------------------------------------------

  var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var conn = navigator.connection;
  var saving = conn && conn.saveData;
  var autoVideo = videos.length > 0 && !calm && !saving;

  function attachSource(video) {
    if (video.dataset.loaded) return;
    video.dataset.loaded = '1';

    ['webm', 'mp4'].forEach(function (format) {
      var url = video.dataset[format];
      if (!url) return;
      var source = document.createElement('source');
      source.src = url;
      source.type = 'video/' + format;
      video.appendChild(source);
    });

    // Needed: a <source> added after the page was parsed is not picked up
    // by every browser on its own. Without this it worked on phones and
    // stayed blank on the desktop.
    video.load();
  }

  function playAll() {
    videos.forEach(function (video) {
      video.preload = 'auto';
      attachSource(video);
      if (video.paused) {
        var playing = video.play();
        if (playing && playing.catch) playing.catch(function () {});
      }
    });
  }

  function freezeAll() {
    videos.forEach(function (video) {
      // pause only, no rewind: they stay on the frame they reached
      if (video.dataset.loaded && !video.paused) video.pause();
    });
  }

  // Visitors who asked their system for less motion, or switched on a data
  // saver, get a play button instead. preload="none" means the file is only
  // fetched once they press it.
  if (videos.length && !autoVideo) {
    videos.forEach(function (video) {
      video.preload = 'none';
      video.controls = true;
      attachSource(video);
    });
  }

  // start and stop with the page, not with the strip's own scrolling
  if (autoVideo) {
    if ('IntersectionObserver' in window) {
      var watcher = new IntersectionObserver(function (entries) {
        if (entries[0].isIntersecting) playAll();
        else freezeAll();
      }, { rootMargin: '150px 0px' });

      watcher.observe(carousel);
    } else {
      playAll();
    }
  }

  // ---------------------------------------------------------------
  // position helpers
  // ---------------------------------------------------------------

  // make the strip reachable by keyboard
  slides.tabIndex = 0;

  // Always start at the left. Browsers restore the scroll position of a
  // scroll container on reload, and scroll snapping re-snaps while the
  // lazy images are still arriving, which pushed a middle image into view.
  // So the strip is pulled back to 0 until the visitor has moved it.
  var userMoved = false;

  function markMoved() { userMoved = true; }

  ['pointerdown', 'wheel', 'touchstart', 'keydown'].forEach(function (type) {
    slides.addEventListener(type, markMoved, { passive: true });
  });

  function resetToStart() {
    if (!userMoved) slides.scrollLeft = 0; // instant, not smooth
  }

  // scroll position of an item, measured from the first one
  function posOf(el) {
    return el.offsetLeft - items[0].offsetLeft;
  }

  function goTo(left) {
    slides.scrollTo({ left: left, behavior: 'smooth' });
  }

  // index of the leftmost item still (partly) visible
  function leadingIndex() {
    var left = slides.scrollLeft;
    for (var i = items.length - 1; i >= 0; i--) {
      if (posOf(items[i]) <= left + FUZZ) return i;
    }
    return 0;
  }

  function step(direction) {
    var left = slides.scrollLeft;
    var target;

    if (direction > 0) {
      var upcoming = items.filter(function (el) {
        return posOf(el) > left + FUZZ;
      })[0];
      target = upcoming ? posOf(upcoming) : slides.scrollWidth;
    } else {
      var passed = items.filter(function (el) {
        return posOf(el) < left - FUZZ;
      });
      target = passed.length ? posOf(passed[passed.length - 1]) : 0;
    }

    goTo(target);
  }

  // ---------------------------------------------------------------
  // images: load the next couple quietly
  // ---------------------------------------------------------------

  function preload() {
    var start = leadingIndex();
    for (var i = start; i < Math.min(start + 3, items.length); i++) {
      var el = items[i];
      if (el.tagName === 'IMG' && !el.dataset.preloaded) {
        new Image().src = el.currentSrc || el.src;
        el.dataset.preloaded = '1';
      }
    }
  }

  // ---------------------------------------------------------------
  // arrows, clicks, keys
  // ---------------------------------------------------------------

  // grey out the arrows at both ends,
  // hide them entirely if there is nothing to scroll
  function update() {
    var max = slides.scrollWidth - slides.clientWidth;
    if (nav) nav.hidden = max <= 1;
    if (prevBtn) prevBtn.disabled = slides.scrollLeft <= 1;
    if (nextBtn) nextBtn.disabled = slides.scrollLeft >= max - 1;
    preload();
  }

  if (prevBtn) prevBtn.addEventListener('click', function () { markMoved(); step(-1); });
  if (nextBtn) nextBtn.addEventListener('click', function () { markMoved(); step(1); });

  slides.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
    if (e.key === 'ArrowLeft')  { e.preventDefault(); step(-1); }
  });

  // click on an item: bring it to the left edge, or move on if it is
  // already there. Videos with their own controls are left alone.
  items.forEach(function (el) {
    if (el.tagName === 'VIDEO' && el.controls) return;
    el.style.cursor = 'pointer';
    el.addEventListener('click', function () {
      markMoved();
      var mine = posOf(el);
      if (Math.abs(slides.scrollLeft - mine) < FUZZ) step(1);
      else goTo(mine);
    });
  });

  slides.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);

  // images load lazily, so their width is only known later:
  // recheck the arrows and hold the strip at the left edge
  function onImageReady() {
    resetToStart();
    update();
  }

  items.forEach(function (el) {
    if (el.tagName === 'IMG' && !el.complete) {
      el.addEventListener('load', onImageReady, { once: true });
      el.addEventListener('error', onImageReady, { once: true });
    }
  });

  window.addEventListener('load', onImageReady);

  resetToStart();
  update();
});
