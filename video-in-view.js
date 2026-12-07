/* Loads a .page-video only once it is about to be seen.
   The <video> sits in the HTML without a source, so the poster image
   shows immediately and nothing is downloaded on page load.
   Reason: a <video autoplay> fetches its file even while far off screen
   or hidden, which would cost every visitor the full download. */

(function () {
  var videos = document.querySelectorAll('.page-video');
  if (!videos.length) return;

  var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var conn = navigator.connection;
  var saving = conn && conn.saveData;

  function attach(video) {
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

    video.load();
  }

  // visitors who asked for less motion, or switched on data saver,
  // keep the poster and get a play button instead
  if (calm || saving) {
    videos.forEach(function (video) {
      video.controls = true;
      video.autoplay = false;
      video.addEventListener('play', function () { attach(video); }, { once: true });
    });
    return;
  }

  if (!('IntersectionObserver' in window)) {
    videos.forEach(attach);
    return;
  }

  var watcher = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) {
        // out of view: stop playing, saves battery
        if (entry.target.dataset.loaded && !entry.target.paused) entry.target.pause();
        return;
      }
      attach(entry.target);
      var playing = entry.target.play();
      if (playing && playing.catch) playing.catch(function () {});
    });
  }, { rootMargin: '200px 0px' }); // start loading just before it appears

  videos.forEach(function (video) { watcher.observe(video); });
})();
