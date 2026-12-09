(() => {
  'use strict';

  const canvas = document.querySelector('#canvas');
  const stage = document.querySelector('#game-stage');
  const status = document.querySelector('#status');
  const loader = document.querySelector('#loader');
  const configTag = document.querySelector('#godot-config');
  const config = JSON.parse(configTag.textContent);
  const tips = [
    'Fenerler yanmadan önce tezgâha yeni bir sipariş gelir.',
    'İnatçı köşeleri bırak. Yüzey %94 temizlenince son kiri atölye alır.',
    'Kyoto’da yağmurun sesi, radyonun uğultusuna karışır.',
    'Her beşinci siparişte mahalleden özel bir müşteri gelir.',
  ];
  const safe = document.querySelector('#safe-area');
  const build = document.querySelector('meta[name="ara-build"]')?.content || 'local';
  window.araAssetURL = path => new URL('./' + path + '?v=' + encodeURIComponent(build), location.href).href;
  const catalog = document.querySelector('meta[name="ara-catalog"]')?.content;
  if (catalog) {
    window.araCatalogURL = () => window.araAssetURL(catalog);
    window.araFetchCatalog = async callback => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 45000);
      let bytes = null;
      try {
        const response = await fetch(window.araCatalogURL(), { signal: controller.signal, redirect: 'error' });
        if (response.ok) bytes = new Uint8Array(await response.arrayBuffer());
      } catch (_) {
        // Let the game keep the settled order open with a retry button.
      } finally {
        clearTimeout(timeout);
      }
      callback(bytes);
    };
  }

  window.araSetLifecycle = callback => {
    document.addEventListener('visibilitychange', () => callback(document.hidden));
    window.addEventListener('pagehide', () => callback(true));
    window.addEventListener('pageshow', () => callback(document.hidden));
    callback(document.hidden);
  };

  window.araSafeArea = () => {
    const css = getComputedStyle(safe);
    const rect = stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return '[0,0,0,0]';
    return JSON.stringify([
      Math.max(0, parseFloat(css.paddingLeft) - rect.left) / rect.width,
      Math.max(0, parseFloat(css.paddingTop) - rect.top) / rect.height,
      Math.max(0, rect.right - (innerWidth - parseFloat(css.paddingRight))) / rect.width,
      Math.max(0, rect.bottom - (innerHeight - parseFloat(css.paddingBottom))) / rect.height,
    ]);
  };
  window.araCanvasHeight = () => stage.clientHeight;
  window.araVibrate = pattern => {
    try { return Boolean(navigator.vibrate?.(pattern)); } catch (_) { return false; }
  };

  function resizeCanvas() {
    if (stage.hidden) return;
    const dpr = Math.min(devicePixelRatio || 1, 4);
    const width = Math.max(2, Math.round(stage.clientWidth * dpr));
    const height = Math.max(2, Math.round(stage.clientHeight * dpr));
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
  }
  new ResizeObserver(resizeCanvas).observe(stage);
  window.addEventListener('resize', resizeCanvas);
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./workshop-sw.js?v=' + encodeURIComponent(build)).catch(() => {});
  }

  const offlineKey = 'ara-sokak:offline-checkpoint';
  window.araOffline = {
    read() {
      try { return Number(localStorage.getItem(offlineKey)) || 0; } catch (_) { return 0; }
    },
    write(epoch) {
      try { localStorage.setItem(offlineKey, String(Math.max(this.read(), epoch))); } catch (_) {}
    },
  };

  function hasWebGL2() {
    const test = document.createElement('canvas');
    try {
      const gl = test.getContext('webgl2');
      if (!gl) return false;
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return true;
    } catch (_) {
      return false;
    }
  }

  // Resume the actual context constructed by Godot in the trusted pointer event.
  let audio;
  for (const key of ['AudioContext', 'webkitAudioContext']) {
    const Constructor = window[key];
    if (typeof Constructor !== 'function') continue;
    window[key] = new Proxy(Constructor, {
      construct(target, args, prototype) {
        audio = Reflect.construct(target, args, prototype);
        return audio;
      },
    });
  }
  function unlockAudio() {
    if (!audio || audio.state === 'closed') return;
    audio.resume().then(() => {
      if (audio.state === 'running') window.removeEventListener('pointerdown', unlockAudio, true);
    }).catch(() => {});
  }
  window.addEventListener('pointerdown', unlockAudio, true);
  canvas.addEventListener('contextmenu', event => event.preventDefault());

  const totalBytes = Object.values(config.fileSizes || {}).reduce((sum, bytes) => sum + bytes, 0);
  const format = new Intl.NumberFormat('tr-TR', {maximumFractionDigits: 1});
  function updateProgress(percent, loaded) {
    document.querySelector('#bar').value = percent;
    document.querySelector('#percent').textContent = percent + '%';
    document.querySelector('#bytes').textContent = totalBytes
      ? format.format(Math.min(loaded, totalBytes) / 1e6) + ' / ' + format.format(totalBytes / 1e6) + ' MB işlenen veri'
      : '';
  }
  let startupTimer;
  let tipIndex = 0;
  const tipTimer = setInterval(() => {
    tipIndex = (tipIndex + 1) % tips.length;
    document.querySelector('#tip').textContent = tips[tipIndex];
  }, 3000);

  function preview(reason, showGuide = true) {
    clearInterval(tipTimer);
    clearTimeout(startupTimer);
    document.body.classList.remove("playing");
    stage.hidden = true;
    loader.hidden = true;
    if (!status.isConnected) document.body.append(status);
    status.hidden = false;
    document.querySelector('#fallback').hidden = false;
    document.querySelector('#fallback-reason').textContent = reason;
    document.querySelector('#guide').hidden = !showGuide;
    const video = document.querySelector('#preview');
    video.muted = true;
    if (!video.getAttribute('src')) video.src = './clips/workshop-preview.mp4';
    video.play().catch(() => {});
  }
  document.querySelector('#retry').addEventListener('click', () => location.reload());
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    preview('Grafik bağlantısı kesildi. Önizlemeyi izleyebilir veya oyunu yeniden başlatabilirsin.');
  });

  updateProgress(0, 0);
  if (!hasWebGL2()) {
    preview('Bu tarayıcıda WebGL2 başlatılamadı. Oynanış önizlemesini aşağıdaki videodan izleyebilirsin.');
    return;
  }
  if (typeof WebAssembly !== 'object') {
    preview('Bu tarayıcı WebAssembly çalıştıramıyor. Güncel bir tarayıcıyla yeniden dene.', false);
    return;
  }

  startupTimer = setTimeout(() => {
    if (status.isConnected && !loader.hidden) {
      document.querySelector('#tip').textContent = 'Bağlantı yavaş. Yükleme devam ediyor.';
      clearInterval(tipTimer);
    }
  }, 12000);

  const engineScript = document.createElement('script');
  engineScript.src = configTag.dataset.engine;
  engineScript.onerror = () => preview('Oyun dosyaları indirilemedi. Bağlantını kontrol edip yeniden dene.', false);
  engineScript.onload = async () => {
    if (Engine.getMissingFeatures({threads: false}).length) {
      preview('Tarayıcı oyunu başlatmak için gereken grafik özelliklerini desteklemiyor.');
      return;
    }
    // Godot measures canvas dimensions when starting.
    document.body.classList.add("playing");
    stage.hidden = false;
    resizeCanvas();
    try {
      const engine = new Engine(config);
      await engine.startGame({
        canvas,
        onProgress(current, total) {
          const expected = total || totalBytes;
          if (expected > 0) updateProgress(Math.min(99, Math.floor(100 * current / expected)), current);
        },
      });
      updateProgress(100, totalBytes);
      clearInterval(tipTimer);
      clearTimeout(startupTimer);
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (!loader.hidden) status.remove();
      }));
    } catch (error) {
      console.error('Ara Sokak Atölyesi:', error);
      preview('Tezgâh başlatılamadı. Önizlemeyi izleyebilir veya yeniden deneyebilirsin.');
    }
  };
  document.head.append(engineScript);
})();
