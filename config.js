/**
 * Главный файл настроек магазина.
 * Заполните значения после настройки Supabase и Cloudflare Worker (см. SETUP_GUIDE.md).
 * Пока поля пустые, сайт работает в демо-режиме с примерами товаров.
 */
window.SHOP_CONFIG = {
  // Название мастерской / магазина (отображается в шапке и футере)
  SHOP_NAME: "LAYER 3D",
  SHOP_CITY: "Доставка по всей РФ",

  // Ссылка на Telegram-аккаунт или канал друга (необязательно, отображается в футере)
  TELEGRAM_CONTACT: "@your_friend_telegram",

  // 1. Настройки Supabase (Project Settings -> API)
  // Пример: "https://abcdefghijklm.supabase.co"
  SUPABASE_URL: "https://lawzjqyipfmtvmptrjza.supabase.co",
  // Публичный ключ anon / public (безопасно хранить на сайте)
  SUPABASE_ANON_KEY: "sb_publishable_64447KtZqwc3D0VSQAXZ0w_pewBerlz",

  // 2. Адрес вашего Cloudflare Worker для отправки заказов в Telegram-бота
  // Пример: "https://tg-order-bot.yourname.workers.dev"
  TELEGRAM_WORKER_URL: "https://layer3d-orders.sizgaming1.workers.dev",

  // Валюта
  CURRENCY: "₽"
};
