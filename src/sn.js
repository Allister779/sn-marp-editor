// Connection to Standard Notes through the official component relay.
// Opened outside Standard Notes (straight in a browser), the editor runs in
// demo mode and keeps its text in localStorage, which is handy for testing.
import RelayExport from './vendor/component-relay.cjs';

// The relay is a UMD bundle: its class is the CommonJS export (sometimes
// wrapped in .default), or a global when loaded as a plain script.
const ComponentRelay = RelayExport?.default ?? RelayExport ?? window.ComponentRelay;
const DEMO_KEY = 'sn-marp-editor:demo';

export function connect({ onNote, onReady, sample }) {
  const inStandardNotes = window.parent !== window;
  return inStandardNotes ? connectRelay({ onNote, onReady }) : connectDemo({ onNote, onReady, sample });
}

function connectRelay({ onNote, onReady }) {
  let note = null;
  const relay = new ComponentRelay({
    targetWindow: window,
    options: { coallesedSaving: true, coallesedSavingDelay: 250 },
    onReady: () => onReady({ platform: relay.platform, environment: relay.environment, demo: false }),
    handleRequestForContentHeight: () => undefined,
  });

  relay.streamContextItem((item) => {
    note = item;
    onNote({
      text: item.content?.text ?? '',
      metadataOnly: !!item.isMetadataUpdate,
      locked: !!relay.getItemAppDataValue(item, 'locked'),
      spellcheck: item.content?.spellcheck !== false,
    });
  });

  return {
    demo: false,
    save(text, preview) {
      if (!note) return;
      // keep a reference: `note` may be replaced before the presave runs
      const target = note;
      relay.saveItemWithPresave(target, () => {
        target.content.text = text;
        target.content.preview_plain = preview;
        target.content.preview_html = null;
      });
    },
    getPref(key) {
      try { return relay.getComponentDataValueForKey(key); } catch { return undefined; }
    },
    setPref(key, value) {
      try { relay.setComponentDataValueForKey(key, value); } catch { /* not ready yet */ }
    },
  };
}

function connectDemo({ onNote, onReady, sample }) {
  const store = safeStorage();
  const prefs = JSON.parse(store.get(DEMO_KEY + ':prefs') || '{}');
  setTimeout(() => {
    onReady({ platform: 'web', environment: 'web', demo: true });
    onNote({ text: store.get(DEMO_KEY) ?? sample, metadataOnly: false, locked: false, spellcheck: true });
  }, 0);
  return {
    demo: true,
    save(text) { store.set(DEMO_KEY, text); },
    getPref(key) { return prefs[key]; },
    setPref(key, value) {
      prefs[key] = value;
      store.set(DEMO_KEY + ':prefs', JSON.stringify(prefs));
    },
  };
}

function safeStorage() {
  try {
    const s = window.localStorage;
    s.getItem('x');
    return { get: (k) => s.getItem(k), set: (k, v) => { try { s.setItem(k, v); } catch { /* full */ } } };
  } catch {
    const mem = new Map();
    return { get: (k) => (mem.has(k) ? mem.get(k) : null), set: (k, v) => mem.set(k, v) };
  }
}
