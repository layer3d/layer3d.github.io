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
  CURRENCY: "₽",

  // Палитра доступных цветов пластика (можно менять под ваши катушки)
  FILAMENT_COLORS: [
    { name: "Чёрный матовый", hex: "#18181b" },
    { name: "Белый", hex: "#f4f4f5" },
    { name: "Серый графит", hex: "#52525b" },
    { name: "Мятный", hex: "#86efac" },
    { name: "Синий", hex: "#2563eb" },
    { name: "Красный", hex: "#dc2626" },
    { name: "Оранжевый", hex: "#ea580c" },
    { name: "Золотой шёлк", hex: "#d97706" }
  ]
};
