const STORAGE_KEY = 'motyw';
const HEAD_COLORS = { light: '#FFD400', dark: '#12110E' };

const root = document.documentElement;
const buttons = document.querySelectorAll('[data-theme-button]');
const isLight = () => root.dataset.theme === 'light';

function showTheme() {
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', HEAD_COLORS[isLight() ? 'light' : 'dark']);
  for (const button of buttons) button.textContent = isLight() ? 'Ciemny motyw' : 'Jasny motyw';
}

function setTheme(light) {
  if (light) root.dataset.theme = 'light';
  else delete root.dataset.theme;
  showTheme();
}

function rememberTheme() {
  try {
    localStorage.setItem(STORAGE_KEY, isLight() ? 'jasny' : 'ciemny');
  } catch {
    return;
  }
}

for (const button of buttons) {
  button.addEventListener('click', () => {
    setTheme(!isLight());
    rememberTheme();
  });
}

window.addEventListener('storage', ({ key, newValue }) => {
  if (key === STORAGE_KEY) setTheme(newValue === 'jasny');
});

showTheme();
