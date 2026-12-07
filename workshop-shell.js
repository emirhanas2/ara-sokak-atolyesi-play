(() => {
  'use strict';

  const canvas = document.querySelector('#canvas');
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

  window.araSafeArea = () => {
    const css = getComputedStyle(safe);
    return JSON.stringify([parseFloat(css.paddingLeft) / innerWidth, parseFloat(css.paddingTop) / innerHeight,
      parseFloat(css.paddingRight) / innerWidth, parseFloat(css.paddingBottom) / innerHeight]);
  };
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
      ? format.format(Math.min(loaded, totalBytes) / 1e6) + ' / ' + format.format(totalBytes / 1e6) + ' MB'
      : '';
  }
  let tipIndex = 0;
  const tipTimer = setInterval(() => {
    tipIndex = (tipIndex + 1) % tips.length;
    document.querySelector('#tip').textContent = tips[tipIndex];
  }, 3000);

  function preview(reason, showGuide = true) {
    clearInterval(tipTimer);
    document.body.classList.remove("playing");
    canvas.hidden = true;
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
    canvas.hidden = false;
    try {
      const engine = new Engine(config);
      await engine.startGame({
        canvas,
        onProgress(current, total) {
          const expected = total || totalBytes;
          if (expected > 0) updateProgress(Math.min(99, Math.floor(100 * current / expected)), totalBytes * current / expected);
        },
      });
      updateProgress(100, totalBytes);
      clearInterval(tipTimer);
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
