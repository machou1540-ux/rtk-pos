import { createRouter } from './router';
import { HomeView } from './views/HomeView';
import { MenuView } from './views/MenuView';
import { setLang, getLang } from './i18n';

// Langue par défaut : arabe si navigateur en arabe, sinon français
const saved = localStorage.getItem('rtk-lang') as 'fr' | 'ar' | null;
const initialLang = saved || (navigator.language.startsWith('ar') ? 'ar' : 'fr');
setLang(initialLang);

const app = document.getElementById('app');
if (!app) {
  throw new Error('#app element not found');
}

const router = createRouter();

router.register('/', () => HomeView());
router.register('/t/:url_token', (params) => MenuView(params));

let currentView: HTMLElement | null = null;

function render(pathname: string) {
  const match = router.match(pathname);
  if (!match) {
    app!.innerHTML = `<div style="padding:2rem;color:#b91c1c">Route introuvable</div>`;
    return;
  }
  (async () => {
    const viewEl = await match.handler(match.params);
    if (currentView) currentView.remove();
    app!.innerHTML = '';
    app!.appendChild(viewEl);
    currentView = viewEl;
  })();
}

function navigate() {
  render(window.location.pathname);
}

window.addEventListener('popstate', navigate);
navigate();
