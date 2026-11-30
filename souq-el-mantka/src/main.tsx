import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { LangProvider } from './lib/i18n';
import { AuthProvider } from './lib/auth';
import { CartProvider } from './lib/cart';
import { NotificationsProvider } from './lib/notify';
import { ToastProvider } from './components/ui';
import './styles.css';
import { initInstall } from './lib/install';
import { startUpdateChecks } from './lib/update';
import { initTheme } from './lib/theme';

initTheme();
// long-press on images/links shouldn't open the browser menu (feels like a website)
document.addEventListener('contextmenu', (e) => {
  const t = e.target as HTMLElement;
  if (!t.closest('input, textarea, [contenteditable], .selectable')) e.preventDefault();
});
initInstall();
startUpdateChecks();
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {}));
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <LangProvider>
      <ToastProvider>
        <AuthProvider>
          <NotificationsProvider>
            <CartProvider>
              <App />
            </CartProvider>
          </NotificationsProvider>
        </AuthProvider>
      </ToastProvider>
    </LangProvider>
  </React.StrictMode>,
);
