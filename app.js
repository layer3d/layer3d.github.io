(function () {
  const cfg = window.SHOP_CONFIG || {};
  const isWorkerConfigured = Boolean(cfg.TELEGRAM_WORKER_URL);

  function makeSvgThumb(label) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="450" viewBox="0 0 600 450">
      <rect width="600" height="450" fill="#f3f3ec"/>
      <g transform="translate(300,200)" stroke="#000000" stroke-width="2.5" fill="none">
        <polygon points="0,-78 68,-39 68,39 0,78 -68,39 -68,-39"/>
        <polyline points="-68,-39 0,0 68,-39"/>
        <line x1="0" y1="0" x2="0" y2="78"/>
      </g>
      <text x="300" y="375" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="16" fill="#71717a">${label}</text>
    </svg>`;
    return "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(svg);
  }

  let allProducts = [];
  let activeCategory = "Все";
  let searchQuery = "";
  let selectedProduct = null;

  function initBranding() {
    if (cfg.SHOP_NAME) {
      document.title = `${cfg.SHOP_NAME} — 3D-печать и моделирование на заказ`;
      document.querySelectorAll("[data-shop-name]").forEach((el) => {
        el.textContent = cfg.SHOP_NAME;
      });
    }
    if (cfg.SHOP_CITY) {
      document.querySelectorAll("[data-shop-city]").forEach((el) => {
        el.textContent = cfg.SHOP_CITY;
      });
    }
    const yearEl = document.getElementById("currentYear");
    if (yearEl) yearEl.textContent = new Date().getFullYear();

    const footerTg = document.getElementById("footerTelegram");
    if (footerTg && cfg.TELEGRAM_CONTACT && cfg.TELEGRAM_CONTACT !== "@your_friend_telegram") {
      const handle = cfg.TELEGRAM_CONTACT.replace(/^@/, "");
      footerTg.innerHTML = `Telegram: <a href="https://t.me/${encodeURIComponent(handle)}" target="_blank" rel="noopener" style="color: var(--color-link-mint); text-decoration: underline;">@${escapeHtml(handle)}</a>`;
    }
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatPrice(value) {
    const num = Number(value) || 0;
    return `${num.toLocaleString("ru-RU")} ${cfg.CURRENCY || "₽"}`;
  }

  async function loadProducts() {
    const grid = document.getElementById("productGrid");
    if (!grid) return;

    grid.innerHTML = `<div class="empty-state">Загружаем каталог...</div>`;
    try {
      const resp = await fetch(`./products.json?v=${Date.now()}`, { cache: "no-store" });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      allProducts = Array.isArray(data) ? data : [];
      renderProducts();
    } catch (err) {
      console.error("Failed to load products.json:", err);
      grid.innerHTML = `<div class="empty-state">Не удалось загрузить каталог. Попробуйте обновить страницу.</div>`;
    }
  }

  function renderProducts() {
    const grid = document.getElementById("productGrid");
    const countEl = document.getElementById("catalogCount");
    if (!grid) return;

    const q = searchQuery.trim().toLowerCase();
    const filtered = allProducts.filter((p) => {
      const matchCat = activeCategory === "Все" || (p.category || "Декор") === activeCategory;
      const hay = `${p.title} ${p.description} ${p.material} ${p.category}`.toLowerCase();
      const matchQuery = !q || hay.includes(q);
      return matchCat && matchQuery;
    });

    if (countEl) {
      countEl.textContent = `Показано: ${filtered.length}`;
    }

    if (!filtered.length) {
      grid.innerHTML = `<div class="empty-state">По вашему фильтру пока нет товаров. Попробуйте выбрать другую категорию или закажите печать своей модели ниже.</div>`;
      return;
    }

    grid.innerHTML = filtered
      .map((p) => {
        const imgSrc = p.image_url || makeSvgThumb(p.material || "3D-печать");
        const stockTag = p.in_stock === false
          ? `<span class="pill-tag-shade">Под заказ</span>`
          : `<span class="pill-tag-mint">В наличии</span>`;
        const metaParts = [p.category, p.material, p.dimensions].filter(Boolean).join(" · ");

        return `
          <article class="product-card">
            <div class="product-media">
              <img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(p.title)}" loading="lazy" />
              <div class="product-badge-wrap">${stockTag}</div>
            </div>
            <div class="product-body">
              <div class="product-meta">${escapeHtml(metaParts)}</div>
              <h3 class="product-title">${escapeHtml(p.title)}</h3>
              <p class="product-desc">${escapeHtml(p.description || "")}</p>
              <div class="product-footer">
                <div class="product-price">${formatPrice(p.price)}</div>
                <button type="button" class="btn btn-primary-pill btn-sm" data-order-id="${escapeHtml(p.id)}">
                  Заказать
                </button>
              </div>
            </div>
          </article>
        `;
      })
      .join("");
  }

  function openOrderModal(product) {
    selectedProduct = product;
    const modal = document.getElementById("orderModal");
    const summary = document.getElementById("modalProductSummary");
    const alertEl = document.getElementById("productOrderAlert");
    const form = document.getElementById("productOrderForm");

    if (form) form.reset();
    if (alertEl) {
      alertEl.className = "alert";
      alertEl.textContent = "";
    }

    const imgSrc = product.image_url || makeSvgThumb(product.material || "3D-печать");
    summary.innerHTML = `
      <img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(product.title)}" />
      <div>
        <div style="font-weight: 600; font-size: 15px;">${escapeHtml(product.title)}</div>
        <div style="font-size: 13px; color: var(--color-shade-50);">${escapeHtml(product.material || "")} · <strong>${formatPrice(product.price)}</strong></div>
      </div>
    `;

    modal.classList.add("open");
    modal.setAttribute("aria-hidden", "false");
  }

  function closeOrderModal() {
    const modal = document.getElementById("orderModal");
    modal.classList.remove("open");
    modal.setAttribute("aria-hidden", "true");
    selectedProduct = null;
  }

  async function submitOrder(payload) {
    if (!isWorkerConfigured) {
      throw new Error("TELEGRAM_WORKER_URL не настроен в config.js");
    }

    const resp = await fetch(cfg.TELEGRAM_WORKER_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    if (!resp.ok) {
      throw new Error(`Ошибка сервера уведомлений (HTTP ${resp.status})`);
    }
    return true;
  }

  function showAlert(el, type, text) {
    el.className = `alert show alert-${type}`;
    el.textContent = text;
  }

  function bindEvents() {
    const filtersWrap = document.getElementById("categoryFilters");
    if (filtersWrap) {
      filtersWrap.addEventListener("click", (e) => {
        const btn = e.target.closest(".filter-pill");
        if (!btn) return;
        filtersWrap.querySelectorAll(".filter-pill").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        activeCategory = btn.dataset.category;
        renderProducts();
      });
    }

    const searchInput = document.getElementById("searchInput");
    if (searchInput) {
      searchInput.addEventListener("input", (e) => {
        searchQuery = e.target.value;
        renderProducts();
      });
    }

    const grid = document.getElementById("productGrid");
    if (grid) {
      grid.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-order-id]");
        if (!btn) return;
        const product = allProducts.find((p) => String(p.id) === String(btn.dataset.orderId));
        if (product) openOrderModal(product);
      });
    }

    const closeBtn = document.getElementById("closeOrderModal");
    const modal = document.getElementById("orderModal");
    if (closeBtn) closeBtn.addEventListener("click", closeOrderModal);
    if (modal) {
      modal.addEventListener("click", (e) => {
        if (e.target === modal) closeOrderModal();
      });
    }
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeOrderModal();
    });

    const productOrderForm = document.getElementById("productOrderForm");
    if (productOrderForm) {
      productOrderForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (!selectedProduct) return;

        const submitBtn = document.getElementById("productOrderSubmit");
        const alertEl = document.getElementById("productOrderAlert");
        const fd = new FormData(productOrderForm);

        const payload = {
          order_type: "Каталог",
          product_title: selectedProduct.title,
          price: Number(selectedProduct.price) || 0,
          quantity: Number(fd.get("quantity")) || 1,
          material: selectedProduct.material || "",
          color: String(fd.get("color") || "").trim(),
          customer_name: String(fd.get("customer_name") || "").trim(),
          customer_contact: String(fd.get("customer_contact") || "").trim(),
          comment: String(fd.get("comment") || "").trim()
        };

        submitBtn.disabled = true;
        submitBtn.textContent = "Отправляем...";

        try {
          await submitOrder(payload);
          showAlert(alertEl, "success", "Заказ отправлен! Мастер получил уведомление в Telegram и скоро свяжется с вами.");
          productOrderForm.reset();
        } catch (err) {
          console.error(err);
          showAlert(alertEl, "error", "Не удалось отправить заказ. Попробуйте ещё раз чуть позже.");
        } finally {
          submitBtn.disabled = false;
          submitBtn.textContent = "Подтвердить заказ";
        }
      });
    }

    const customForm = document.getElementById("customOrderForm");
    if (customForm) {
      customForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const submitBtn = document.getElementById("customOrderSubmit");
        const alertEl = document.getElementById("customOrderAlert");
        const fd = new FormData(customForm);

        const payload = {
          order_type: "Печать на заказ",
          product_title: "Индивидуальная 3D-печать",
          price: 0,
          quantity: 1,
          material: String(fd.get("material") || ""),
          color: String(fd.get("color") || "").trim(),
          customer_name: String(fd.get("customer_name") || "").trim(),
          customer_contact: String(fd.get("customer_contact") || "").trim(),
          comment: String(fd.get("comment") || "").trim()
        };

        submitBtn.disabled = true;
        submitBtn.textContent = "Отправляем...";

        try {
          await submitOrder(payload);
          showAlert(alertEl, "success", "Заявка отправлена в Telegram! Мы рассчитаем стоимость и ответим вам.");
          customForm.reset();
        } catch (err) {
          console.error(err);
          showAlert(alertEl, "error", "Не удалось отправить заявку. Попробуйте ещё раз чуть позже.");
        } finally {
          submitBtn.disabled = false;
          submitBtn.textContent = "Отправить заявку в Telegram";
        }
      });
    }
  }

  initBranding();
  bindEvents();
  loadProducts();
})();
