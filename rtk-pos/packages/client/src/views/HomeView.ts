import { t } from '../i18n';

export function HomeView(): HTMLElement {
  const el = document.createElement('div');
  el.style.fontFamily = 'system-ui, sans-serif';
  el.style.padding = '2rem';
  el.innerHTML = `
    <h1>${t('app_name')}</h1>
    <p>Serveur : <span id="status" style="font-family: monospace;">chargement…</span></p>
  `;

  const statusEl = document.getElementById('status') as HTMLSpanElement | null;

  async function checkHealth() {
    try {
      const res = await fetch('/health');
      const json = await res.json();
      if (statusEl) {
        statusEl.textContent = JSON.stringify(json);
        statusEl.style.color = json.status === 'ok' ? '#15803d' : '#b91c1c';
      }
    } catch {
      if (statusEl) {
        statusEl.textContent = 'indisponible';
        statusEl.style.color = '#b91c1c';
      }
    }
  }

  checkHealth();
  setInterval(checkHealth, 5000);

  return el;
}
