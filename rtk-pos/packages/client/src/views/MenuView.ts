import { t, setLang, getLang, formatPrice } from '../i18n';

const APP_ROOT = 'https://orange-games-lick.loca.lt';

interface ModifierOption {
  id: string;
  name: string;
  price_delta: number;
  available: number;
}

interface ModifierGroup {
  id: string;
  name: string;
  min_select: number;
  max_select: number;
  required: number;
  options: ModifierOption[];
}

interface MenuItem {
  id: string;
  name_fr: string;
  name_ar: string;
  description_fr: string;
  description_ar: string;
  price_dzd: number;
  available: number;
  modifiers: ModifierGroup[];
}

interface MenuCategory {
  id: string;
  name_fr: string;
  name_ar: string;
  items: MenuItem[];
}

interface TableMenuData {
  table: { number: string; is_group_table: boolean };
  categories: MenuCategory[];
}

export async function MenuView(params: Record<string, string>): Promise<HTMLElement> {
  const urlToken = params.url_token;

  const container = document.createElement('div');
  container.style.fontFamily = 'system-ui, sans-serif';
  container.style.padding = '1rem';
  container.style.maxWidth = '720px';
  container.style.margin = '0 auto';

  const lang = getLang();
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';

  const header = document.createElement('header');
  header.style.display = 'flex';
  header.style.justifyContent = 'space-between';
  header.style.alignItems = 'center';
  header.style.marginBottom = '1rem';
  header.innerHTML = `
    <h1 style="margin:0;font-size:1.25rem">${t('menu')}</h1>
    <div style="display:flex;align-items:center;gap:0.5rem;">
      <span style="font-size:0.875rem;color:#64748b">${t('table')}:</span>
      <strong id="table-number" style="font-size:0.875rem">—</strong>
      <button id="lang-toggle" style="margin-left:0.5rem;padding:0.25rem 0.6rem;border:1px solid #cbd5e1;border-radius:6px;background:#fff;cursor:pointer">${getLang() === 'fr' ? 'AR' : 'FR'}</button>
    </div>
  `;
  container.appendChild(header);

  const loading = document.createElement('p');
  loading.textContent = t('loading');
  container.appendChild(loading);

  const errorEl = document.createElement('p');
  errorEl.style.color = '#b91c1c';
  errorEl.style.display = 'none';
  container.appendChild(errorEl);

  const list = document.createElement('div');
  container.appendChild(list);

  const langBtn = header.querySelector('#lang-toggle') as HTMLButtonElement | null;
  if (langBtn) {
    langBtn.addEventListener('click', () => {
      const next = getLang() === 'fr' ? 'ar' : 'fr';
      setLang(next);
      langBtn.textContent = next === 'fr' ? 'AR' : 'FR';
      document.documentElement.lang = next;
      document.documentElement.dir = next === 'ar' ? 'rtl' : 'ltr';
      renderMenu((window as unknown as Record<string, unknown>).__menuData as TableMenuData | null);
    });
  }

  function renderMenu(data: TableMenuData | null) {
    (window as unknown as Record<string, unknown>).__menuData = data;
    loading.style.display = 'none';
    list.innerHTML = '';

    if (!data) return;

    const tableEl = document.getElementById('table-number') as HTMLSpanElement | null;
    if (tableEl) tableEl.textContent = data.table.number;

    const title = document.createElement('h2');
    title.textContent = t('menu');
    title.style.marginTop = '0.5rem';
    list.appendChild(title);

    for (const category of data.categories) {
      const catSection = document.createElement('section');
      catSection.style.marginBottom = '1.5rem';
      catSection.style.border = '1px solid #e2e8f0';
      catSection.style.borderRadius = '8px';
      catSection.style.padding = '1rem';

      const arTitle =
        getLang() === 'ar' && category.name_ar ? category.name_ar : category.name_fr;
      const catTitle = document.createElement('h3');
      catTitle.textContent = arTitle;
      catTitle.style.margin = '0 0 0.75rem 0';
      catTitle.style.fontSize = '1.1rem';
      catSection.appendChild(catTitle);

      for (const item of category.items) {
        const itemRow = document.createElement('div');
        itemRow.style.display = 'flex';
        itemRow.style.flexDirection = 'column';
        itemRow.style.gap = '0.35rem';
        itemRow.style.marginBottom = '0.75rem';
        itemRow.style.padding = '0.6rem';
        itemRow.style.background = item.available === 0 ? '#f1f5f9' : '#fff';
        itemRow.style.borderRadius = '6px';

        const nameLine = document.createElement('div');
        nameLine.style.display = 'flex';
        nameLine.style.justifyContent = 'space-between';
        nameLine.style.alignItems = 'baseline';

        const nameFr = document.createElement('strong');
        nameFr.textContent = item.name_fr;
        nameLine.appendChild(nameFr);

        if (getLang() === 'ar' && item.name_ar) {
          const nameAr = document.createElement('span');
          nameAr.textContent = item.name_ar;
          nameAr.style.marginLeft = '0.5rem';
          nameAr.style.color = '#64748b';
          nameAr.style.fontWeight = 'normal';
          nameLine.appendChild(nameAr);
        }

        const price = document.createElement('span');
        price.textContent = formatPrice(item.price_dzd);
        price.style.fontWeight = '600';
        price.style.color = '#0f766e';
        nameLine.appendChild(price);

        const avail = document.createElement('span');
        avail.textContent = item.available ? t('available') : t('unavailable');
        avail.style.fontSize = '0.75rem';
        avail.style.padding = '0.1rem 0.4rem';
        avail.style.borderRadius = '4px';
        avail.style.border = `1px solid ${item.available ? '#15803d' : '#b91c1c'}`;
        avail.style.color = item.available ? '#15803d' : '#b91c1c';
        nameLine.appendChild(avail);

        itemRow.appendChild(nameLine);

        const descText =
          getLang() === 'ar' && item.description_ar
            ? item.description_ar
            : item.description_fr;
        if (descText) {
          const desc = document.createElement('div');
          desc.textContent = descText;
          desc.style.fontSize = '0.85rem';
          desc.style.color = '#475569';
          desc.style.marginBottom = '0.4rem';
          itemRow.appendChild(desc);
        }

        if (item.modifiers && item.modifiers.length) {
          const modLabel = document.createElement('div');
          modLabel.textContent = t('modifiers');
          modLabel.style.fontSize = '0.8rem';
          modLabel.style.fontWeight = '600';
          modLabel.style.color = '#475569';
          modLabel.style.marginTop = '0.2rem';
          itemRow.appendChild(modLabel);

          for (const group of item.modifiers) {
            const groupBox = document.createElement('div');
            groupBox.style.marginTop = '0.35rem';
            groupBox.style.padding = '0.5rem';
            groupBox.style.border = '1px solid #e2e8f0';
            groupBox.style.borderRadius = '6px';

            const groupTitle = document.createElement('div');
            groupTitle.textContent = `${group.name} (${t('min').replace('{n}', String(group.min_select))} / ${t('max').replace('{n}', String(group.max_select))}${group.required ? ', ' + t('required') : ', ' + t('optional')})`;
            groupTitle.style.fontSize = '0.85rem';
            groupTitle.style.fontWeight = '600';
            groupTitle.style.color = '#334155';
            groupBox.appendChild(groupTitle);

            const opts = document.createElement('div');
            opts.style.display = 'flex';
            opts.style.flexDirection = 'column';
            opts.style.gap = '0.2rem';
            opts.style.marginTop = '0.3rem';

            for (const opt of group.options) {
              const optRow = document.createElement('label');
              optRow.style.display = 'flex';
              optRow.style.alignItems = 'center';
              optRow.style.gap = '0.4rem';
              optRow.style.fontSize = '0.85rem';
              optRow.style.cursor = 'pointer';

              const cb = document.createElement('input');
              cb.type = group.max_select <= 1 ? 'radio' : 'checkbox';
              cb.name = `mod-${group.id}`;
              cb.value = opt.id;
              if (opt.available === 0) cb.disabled = true;

              const label = document.createElement('span');
              label.textContent = opt.name;
              if (opt.price_delta) {
                const delta = document.createElement('span');
                delta.textContent = ` (+${formatPrice(opt.price_delta)})`;
                delta.style.fontSize = '0.75rem';
                delta.style.color = '#64748b';
                label.appendChild(delta);
              }
              if (opt.available === 0) {
                label.style.opacity = '0.5';
                label.textContent += ` [${t('unavailable')}]`;
              }

              optRow.appendChild(cb);
              optRow.appendChild(label);
              opts.appendChild(optRow);
            }

            groupBox.appendChild(opts);
            itemRow.appendChild(groupBox);
          }
        }

        list.appendChild(itemRow);
      }
    }
  }

  async function load() {
    try {
      const res = await fetch(`${APP_ROOT}/t/${encodeURIComponent(urlToken!)}`);
      if (res.status === 404) {
        errorEl.textContent = t('not_found');
        errorEl.style.display = 'block';
        loading.style.display = 'none';
        return;
      }
      if (!res.ok) throw new Error(t('error'));
      const data: TableMenuData = await res.json();
      renderMenu(data);
    } catch {
      errorEl.textContent = t('error');
      errorEl.style.display = 'block';
      loading.style.display = 'none';
    }
  }

  load();

  return container;
}
