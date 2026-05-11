export const SOURCES = {
  twemoji: {
    label: 'Twemoji (Emoji)',
    url: (id) => `https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/svg/${id}.svg`,
    idType: 'unicode',
    index: null,
  },
  lucide: {
    label: 'Lucide (線稿圖示)',
    url: (id) => `https://cdn.jsdelivr.net/npm/lucide-static@latest/icons/${id}.svg`,
    idType: 'slug',
    index: 'https://cdn.jsdelivr.net/npm/lucide-static@latest/icon-nodes.json',
  },
  tabler: {
    label: 'Tabler (線稿圖示)',
    url: (id) => `https://cdn.jsdelivr.net/npm/@tabler/icons/icons/outline/${id}.svg`,
    idType: 'slug',
    index: 'https://cdn.jsdelivr.net/npm/@tabler/icons/icons-names.json',
  },
  heroicons: {
    label: 'Heroicons (實心圖示)',
    url: (id) => `https://raw.githubusercontent.com/tailwindlabs/heroicons/master/src/24/solid/${id}.svg`,
    idType: 'slug',
    index: null,
  },
  phosphor: {
    label: 'Phosphor (多粗細圖示)',
    url: (id) => `https://raw.githubusercontent.com/phosphor-icons/core/main/assets/regular/${id}.svg`,
    idType: 'slug',
    index: null,
  },
  bootstrap: {
    label: 'Bootstrap Icons',
    url: (id) => `https://cdn.jsdelivr.net/npm/bootstrap-icons/icons/${id}.svg`,
    idType: 'slug',
    index: 'https://cdn.jsdelivr.net/npm/bootstrap-icons/font/bootstrap-icons.json',
  },
};
