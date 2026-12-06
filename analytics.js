(() => {
  'use strict';
  const config = window.ARA_ANALYTICS;
  if (!config?.gameKey || !config?.gameSecret) return;

  const choiceKey = 'ara-playtest-analytics';
  const acceptedEvents = new Set(['order_accepted', 'cleaning_completed', 'order_delivered']);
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
    };
    sdk.onerror = () => { sdkLoading = false; sdk.remove(); };
    document.head.append(sdk);
  }

  window.araAnalytics = (event, ordinal) => {
    if (event === 'ready') {
      ready = true;
      start();
    } else if (allowed && initialized && acceptedEvents.has(event) && Number.isInteger(ordinal)) {
      window.GameAnalytics('addDesignEvent', `web:workshop:${event}`, ordinal);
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
    else if (initialized) window.GameAnalytics('setEnabledEventSubmission', false);
    panel.close();
  }
  button(panel, 'Reddet', () => choose(false));
  button(panel, 'İzin ver', () => choose(true));
  panel.addEventListener('cancel', event => { event.preventDefault(); choose(false); });
  document.body.append(panel);
  const settings = button(document.body, 'Analitik tercihi', () => panel.showModal());
  settings.style.cssText += ';position:fixed;bottom:max(6px,env(safe-area-inset-bottom));right:6px;z-index:10;opacity:.95';
  if (readChoice() === null) panel.showModal();
})();
