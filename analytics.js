(() => {
  'use strict';
  const config = window.ARA_ANALYTICS;
  if (!config?.gameKey || !config?.gameSecret) return;

  const choiceKey = 'ara-playtest-analytics';
  const acceptedEvents = new Set([
    'order_accepted', 'first_swipe', 'first_reveal', 'cleaning_completed', 'order_delivered', 'boss_started',
  ]);
  const firstTimedEvents = new Set(['first_swipe', 'first_reveal', 'order_delivered']);
  const pending = [];
  const sent = new Set();
  let readyAt = 0;

  function submit(event, ordinal, elapsed) {
    window.GameAnalytics('addDesignEvent', `web:workshop:${event}:${ordinal}`);
    if (ordinal === 1 && firstTimedEvents.has(event)) {
      window.GameAnalytics('addDesignEvent', `web:seconds:${event}`, elapsed);
    }
  }
  const readChoice = () => {
    try { return localStorage.getItem(choiceKey); } catch { return null; }
  };
  const writeChoice = (value) => {
    try { localStorage.setItem(choiceKey, value); } catch { /* Private mode. */ }
  };
  let allowed = readChoice() === 'allow';
  let ready = false;
  let sdkLoading = false;
  let initialized = false;

  function start() {
    if (!ready || !allowed) return;
    if (initialized) {
      window.GameAnalytics('setEnabledEventSubmission', true);
      window.GameAnalytics('startSession');
      return;
    }
    if (sdkLoading) return;
    sdkLoading = true;
    const sdk = document.createElement('script');
    sdk.src = './vendor/GameAnalytics-5.1.0.min.js';
    sdk.onload = () => {
      sdkLoading = false;
      if (!allowed) return;
      initialized = true;
      window.GameAnalytics('configureBuild', config.build);
      window.GameAnalytics('initialize', config.gameKey, config.gameSecret);
      for (const record of pending.splice(0)) submit(...record);
    };
    sdk.onerror = () => { sdkLoading = false; sdk.remove(); };
    document.head.append(sdk);
  }

  window.araAnalytics = (event, ordinal) => {
    if (event === 'ready') {
      ready = true;
      readyAt = performance.now();
      start();
      return;
    }
    if (!ready || !allowed || !acceptedEvents.has(event) || !Number.isInteger(ordinal) || ordinal < 1) return;
    const eventKey = `${event}:${ordinal}`;
    if (sent.has(eventKey)) return;
    sent.add(eventKey);
    const record = [event, Math.min(ordinal, 50), (performance.now() - readyAt) / 1000];
    if (initialized) submit(...record);
    else {
      if (pending.length < 20) pending.push(record);
      if (!sdkLoading) start();
    }
  };

  const panel = document.createElement('dialog');
  panel.setAttribute('aria-labelledby', 'ara-analytics-title');
  panel.style.cssText = 'width:min(420px,80vw);padding:22px;color:#10223c;background:#fffaf1;border:2px solid #ff66ab;border-radius:16px;font:16px/1.5 system-ui;z-index:100';
  panel.innerHTML = '<strong id="ara-analytics-title">İsteğe bağlı oyun analitiği</strong><p>İzin verirsen GameAnalytics, tarayıcı tanımlayıcısı, oyun süresi ve sipariş aşamalarını ölçer. Tercihini sonradan değiştirebilirsin.</p><p><a href="https://www.gameanalytics.com/trust/privacy-notice" target="_blank" rel="noopener noreferrer">GameAnalytics gizlilik bilgisi</a></p>';
  function button(parent, label, action) {
    const element = document.createElement('button');
    element.textContent = label;
    element.type = 'button';
    element.style.cssText = 'padding:8px 12px;margin:2px;border:1px solid #10223c;border-radius:8px;background:#4ce4eb;color:#10223c;font:600 14px system-ui;cursor:pointer';
    element.addEventListener('click', action);
    parent.append(element);
    return element;
  }
  function choose(value) {
    allowed = value;
    writeChoice(value ? 'allow' : 'deny');
    if (value) start();
    else {
      pending.length = 0;
      if (initialized) window.GameAnalytics('setEnabledEventSubmission', false);
    }
    panel.close();
  }
  button(panel, 'Reddet', () => choose(false));
  button(panel, 'İzin ver', () => choose(true));
  panel.addEventListener('cancel', event => { event.preventDefault(); choose(false); });
  document.body.append(panel);
  window.araAnalyticsSettings = () => { if (!panel.open) panel.showModal(); };
  if (readChoice() === null && new URLSearchParams(location.search).get('playtest') === '1') {
    window.araAnalyticsSettings();
  }
})();
