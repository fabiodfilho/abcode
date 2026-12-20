/**
 * Integração oficial do widget VLibras (https://vlibras.gov.br/app).
 * Carrega o script sob demanda e garante que o contêiner fique posicionado
 * sem sobrepor blocos de código ou conteúdo principal.
 */

const VLIBRAS_SCRIPT_URL = 'https://vlibras.gov.br/app/vlibras-plugin.js';
let loadedPromise = null;

function ensureContainer(doc) {
  let wrapper = doc.querySelector('[vw]');
  if (!wrapper) {
    wrapper = doc.createElement('div');
    wrapper.setAttribute('vw', '');
    wrapper.className = 'enabled';

    const accessBtn = doc.createElement('div');
    accessBtn.setAttribute('vw-access-button', '');
    accessBtn.className = 'active';

    const pluginWrapper = doc.createElement('div');
    pluginWrapper.setAttribute('vw-plugin-wrapper', '');
    const topWrapper = doc.createElement('div');
    topWrapper.className = 'vw-plugin-top-wrapper';
    pluginWrapper.append(topWrapper);

    wrapper.append(accessBtn, pluginWrapper);
    doc.body.append(wrapper);
  }
  return wrapper;
}

export function loadVLibras({ doc = document, win = window } = {}) {
  const wrapper = ensureContainer(doc);
  wrapper.style.display = '';

  if (loadedPromise) {
    return loadedPromise;
  }

  loadedPromise = new Promise((resolve) => {
    if (win.VLibras?.Widget) {
      new win.VLibras.Widget('https://vlibras.gov.br/app');
      resolve(true);
      return;
    }

    const script = doc.createElement('script');
    script.src = VLIBRAS_SCRIPT_URL;
    script.async = true;
    script.referrerPolicy = 'no-referrer';
    script.onload = () => {
      try {
        if (win.VLibras?.Widget) {
          new win.VLibras.Widget('https://vlibras.gov.br/app');
        }
        resolve(true);
      } catch {
        resolve(false);
      }
    };
    script.onerror = () => resolve(false);
    doc.body.append(script);
  });

  return loadedPromise;
}

export function setVLibrasVisible(visible, { doc = document, win = window } = {}) {
  if (visible) {
    return loadVLibras({ doc, win });
  }
  const wrapper = doc.querySelector('[vw]');
  if (wrapper) {
    wrapper.style.display = 'none';
  }
  return Promise.resolve(false);
}
