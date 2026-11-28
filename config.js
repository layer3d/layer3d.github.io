/**
 * Главный файл настроек магазина.
 * Работает полностью на GitHub Pages + Telegram (без Supabase, работает в РФ без VPN).
 */
window.SHOP_CONFIG = {
  // Название мастерской / магазина
  SHOP_NAME: "LAYER 3D",
  SHOP_CITY: "Доставка по всей РФ",

  // Ссылка на Telegram-аккаунт или канал друга (необязательно, отображается в футере)
  TELEGRAM_CONTACT: "@your_friend_telegram",

  // Репозиторий GitHub, где хранятся products.json и папка images/
  GITHUB_OWNER: "layer3d",
  GITHUB_REPO: "layer3d.github.io",
  GITHUB_BRANCH: "main",

  // Адрес Cloudflare Worker для отправки заказов в Telegram-бота
  TELEGRAM_WORKER_URL: "https://layer3d-orders.sizgaming1.workers.dev",

  // Валюта
  CURRENCY: "₽"
};
