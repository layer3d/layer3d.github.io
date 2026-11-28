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
  let sortMode = "default";
  let selectedProduct = null;
  let detailProduct = null;
  let detailGallery = [];
  let detailPhotoIdx = 0;
  let lastOrderSentAt = 0;
  const pageLoadedAt = Date.now();

  // =========================================================
  // INTERACTIVE 3D WIREFRAME PRINT ANIMATION ON HERO CANVAS
  // =========================================================
  function initHero3D() {
    const canvas = document.getElementById("hero3dCanvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const layerReadout = document.getElementById("heroLayerReadout");

    // Build an architectural faceted 3D vase / icosahedral form
    const phi = (1 + Math.sqrt(5)) / 2;
    const rawVerts = [
      [-1,  phi, 0], [ 1,  phi, 0], [-1, -phi, 0], [ 1, -phi, 0],
      [ 0, -1,  phi], [ 0,  1,  phi], [ 0, -1, -phi], [ 0,  1, -phi],
      [ phi, 0, -1], [ phi, 0,  1], [-phi, 0, -1], [-phi, 0,  1]
    ];
    const verts = rawVerts.map(([x, y, z]) => {
      const len = Math.hypot(x, y, z);
      return [x / len, y / len, z / len];
    });

    const edges = [];
    for (let i = 0; i < verts.length; i++) {
      for (let j = i + 1; j < verts.length; j++) {
        const d = Math.hypot(
          verts[i][0] - verts[j][0],
          verts[i][1] - verts[j][1],
          verts[i][2] - verts[j][2]
        );
        if (d < 1.15) edges.push([i, j]);
      }
    }

    // Horizontal print-slice rings for the 3D printer build effect
    const ringCount = 12;
    const ringSegs = 24;

    let rotY = 0.4;
    let rotX = 0.32;
    let targetRotX = 0.32;
    let isDragging = false;
    let lastX = 0;
    let lastY = 0;
    let scanPhase = 0;

    canvas.addEventListener("pointerdown", (e) => {
      isDragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    });
    window.addEventListener("pointerup", () => { isDragging = false; });
    window.addEventListener("pointermove", (e) => {
      if (isDragging) {
        rotY += (e.clientX - lastX) * 0.01;
        targetRotX = Math.max(-0.8, Math.min(0.95, targetRotX + (e.clientY - lastY) * 0.008));
        lastX = e.clientX;
        lastY = e.clientY;
      }
    });

    function project(x, y, z, w, h, scale) {
      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const x1 = x * cosY - z * sinY;
      const z1 = x * sinY + z * cosY;

      const cosX = Math.cos(rotX);
      const sinX = Math.sin(rotX);
      const y2 = y * cosX - z1 * sinX;
      const z2 = y * sinX + z1 * cosX;

      const fov = 3.6;
      const perspective = fov / (fov + z2 + 1.4);
      return {
        x: w / 2 + x1 * scale * perspective,
        y: h / 2 + y2 * scale * perspective,
        z: z2
      };
    }

    function drawFrame() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(280, Math.round(rect.width || 460));
      const h = Math.round(w * 0.78);
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      if (!isDragging) {
        rotY += 0.0055;
      }
      rotX += (targetRotX - rotX) * 0.08;
      scanPhase = (scanPhase + 0.0045) % 1;

      const scale = Math.min(w, h) * 0.42;
      // Scan Y goes from bottom (+1) up to top (-1) like real 3D printing
      const scanY = 1.05 - scanPhase * 2.1;

      if (layerReadout) {
        const zMm = Math.max(0, Math.min(220, scanPhase * 220));
        layerReadout.textContent = `Z: ${zMm.toFixed(1).padStart(5, "0")} мм`;
      }

      // 1. Draw 3D Build Plate Grid at y = 1.15
      ctx.strokeStyle = "rgba(153, 179, 173, 0.16)";
      ctx.lineWidth = 1;
      const plateY = 1.15;
      const gridStep = 0.4;
      for (let g = -1.2; g <= 1.21; g += gridStep) {
        const a = project(g, plateY, -1.2, w, h, scale);
        const b = project(g, plateY, 1.2, w, h, scale);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();

        const c = project(-1.2, plateY, g, w, h, scale);
        const d = project(1.2, plateY, g, w, h, scale);
        ctx.beginPath();
        ctx.moveTo(c.x, c.y);
        ctx.lineTo(d.x, d.y);
        ctx.stroke();
      }

      // 2. Draw subtle X / Y / Z axis lines from corner of build plate
      const origin = project(-1.2, plateY, -1.2, w, h, scale);
      const axX = project(-0.45, plateY, -1.2, w, h, scale);
      const axZ = project(-1.2, plateY, -0.45, w, h, scale);
      const axY = project(-1.2, plateY - 0.75, -1.2, w, h, scale);

      ctx.font = "10px ui-monospace, Menlo, Consolas, monospace";
      [
        { pt: axX, color: "rgba(255,255,255,0.45)", label: "X" },
        { pt: axZ, color: "rgba(157,171,173,0.65)", label: "Y" },
        { pt: axY, color: "rgba(193,251,212,0.85)", label: "Z" }
      ].forEach(({ pt, color, label }) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(origin.x, origin.y);
        ctx.lineTo(pt.x, pt.y);
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.fillText(label, pt.x + 4, pt.y + 3);
      });

      // 3. Draw horizontal 3D-printed slice rings (mint below scanY, faint above)
      for (let r = 0; r <= ringCount; r++) {
        const ry = 0.9 - (r / ringCount) * 1.8;
        const radius = Math.sqrt(Math.max(0.04, 1 - ry * ry)) * 0.96;
        const isPrinted = ry >= scanY;
        const isActiveLayer = Math.abs(ry - scanY) < 0.14;

        ctx.beginPath();
        for (let s = 0; s <= ringSegs; s++) {
          const theta = (s / ringSegs) * Math.PI * 2;
          const pt = project(Math.cos(theta) * radius, ry, Math.sin(theta) * radius, w, h, scale);
          if (s === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        if (isActiveLayer) {
          ctx.strokeStyle = "rgba(193, 251, 212, 0.95)";
          ctx.lineWidth = 2;
        } else if (isPrinted) {
          ctx.strokeStyle = "rgba(193, 251, 212, 0.22)";
          ctx.lineWidth = 1;
        } else {
          ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
          ctx.lineWidth = 1;
        }
        ctx.stroke();
      }

      // 4. Draw icosahedron wireframe edges & glowing vertices
      const projected = verts.map(([x, y, z]) => project(x, y, z, w, h, scale));
      edges.forEach(([i, j]) => {
        const p1 = projected[i];
        const p2 = projected[j];
        const midY = (verts[i][1] + verts[j][1]) / 2;
        const printed = midY >= scanY;

        ctx.strokeStyle = printed
          ? "rgba(193, 251, 212, 0.78)"
          : "rgba(255, 255, 255, 0.22)";
        ctx.lineWidth = printed ? 1.45 : 1;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      });

      projected.forEach((p, idx) => {
        const printed = verts[idx][1] >= scanY;
        ctx.fillStyle = printed ? "#c1fbd4" : "rgba(255, 255, 255, 0.45)";
        ctx.beginPath();
        ctx.arc(p.x, p.y, printed ? 2.6 : 1.8, 0, Math.PI * 2);
        ctx.fill();
      });

      // 5. Glowing print-nozzle dot orbiting the active Z layer
      const activeR = Math.sqrt(Math.max(0.05, 1 - Math.min(0.95, Math.abs(scanY)) ** 2)) * 0.96;
      const nozzleAngle = scanPhase * Math.PI * 16;
      const nozzlePt = project(
        Math.cos(nozzleAngle) * activeR,
        scanY,
        Math.sin(nozzleAngle) * activeR,
        w,
        h,
        scale
      );
      ctx.fillStyle = "#c1fbd4";
      ctx.shadowColor = "#c1fbd4";
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(nozzlePt.x, nozzlePt.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      requestAnimationFrame(drawFrame);
    }

    requestAnimationFrame(drawFrame);
  }

  // =========================================================
  // STOREFRONT HELPERS
  // =========================================================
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

  function formatDimensions(p) {
    const x = Number(p.dim_x);
    const y = Number(p.dim_y);
    const z = Number(p.dim_z);
    if (x > 0 && y > 0 && z > 0) {
      return `${x} × ${y} × ${z} мм`;
    }
    return p.dimensions || "";
  }

  function getProductPhotos(p) {
    const list = [];
    if (Array.isArray(p.images)) {
      p.images.forEach((url) => {
        if (url && !list.includes(url)) list.push(url);
      });
    }
    if (p.image_url && !list.includes(p.image_url)) {
      list.unshift(p.image_url);
    }
    if (!list.length) {
      list.push(makeSvgThumb(p.material || "3D-печать"));
    }
    return list;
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
      openItemFromUrl();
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
      const hay = `${p.title} ${p.description} ${p.material} ${p.category} ${formatDimensions(p)}`.toLowerCase();
      const matchQuery = !q || hay.includes(q);
      return matchCat && matchQuery;
    });

    if (sortMode === "price_asc") {
      filtered.sort((a, b) => (Number(a.price) || 0) - (Number(b.price) || 0));
    } else if (sortMode === "price_desc") {
      filtered.sort((a, b) => (Number(b.price) || 0) - (Number(a.price) || 0));
    } else if (sortMode === "in_stock") {
      filtered.sort((a, b) => Number(b.in_stock !== false) - Number(a.in_stock !== false));
    }

    if (countEl) {
      countEl.textContent = `Показано: ${filtered.length}`;
    }

    if (!filtered.length) {
      grid.innerHTML = `<div class="empty-state">По вашему фильтру пока нет товаров. Попробуйте выбрать другую категорию или закажите печать своей модели ниже.</div>`;
      return;
    }

    grid.innerHTML = filtered
      .map((p) => {
        const photos = getProductPhotos(p);
        const imgSrc = photos[0];
        const stockTag = p.in_stock === false
          ? `<span class="pill-tag-shade">Под заказ</span>`
          : `<span class="pill-tag-mint">В наличии</span>`;
        const photoCountTag = photos.length > 1
          ? `<span class="pill-tag-shade" style="background: rgba(0,0,0,0.72); color: #fff;">${photos.length} фото</span>`
          : "";
        const dims = formatDimensions(p);
        const metaParts = [p.category, p.material, dims].filter(Boolean).join(" · ");

        return `
          <article class="product-card" data-open-id="${escapeHtml(p.id)}">
            <div class="product-media">
              <img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(p.title)}" loading="lazy" />
              <div class="product-badge-wrap">${stockTag}${photoCountTag}</div>
            </div>
            <div class="product-body">
              <div class="product-meta">${escapeHtml(metaParts)}</div>
              <h3 class="product-title">${escapeHtml(p.title)}</h3>
              <p class="product-desc">${escapeHtml(p.description || "")}</p>
              <div class="product-footer">
                <div class="product-price">${formatPrice(p.price)}</div>
                <div style="display: flex; gap: 6px;">
                  <button type="button" class="btn btn-outline-light btn-sm" data-open-id="${escapeHtml(p.id)}">
                    Подробнее
                  </button>
                  <button type="button" class="btn btn-primary-pill btn-sm" data-order-id="${escapeHtml(p.id)}">
                    Заказать
                  </button>
                </div>
              </div>
            </div>
          </article>
        `;
      })
      .join("");
  }

  // =========================================================
  // PRODUCT DETAIL MODAL & PHOTO GALLERY
  // =========================================================
  function renderDetailPhoto() {
    const mainImg = document.getElementById("detailMainImg");
    const thumbsWrap = document.getElementById("detailThumbs");
    const prevBtn = document.getElementById("galleryPrev");
    const nextBtn = document.getElementById("galleryNext");

    if (!detailGallery.length) return;
    mainImg.src = detailGallery[detailPhotoIdx];
    mainImg.alt = detailProduct ? detailProduct.title : "";

    const hasMultiple = detailGallery.length > 1;
    prevBtn.style.display = hasMultiple ? "flex" : "none";
    nextBtn.style.display = hasMultiple ? "flex" : "none";

    if (hasMultiple) {
      thumbsWrap.innerHTML = detailGallery
        .map((url, idx) => `
          <button type="button" class="detail-thumb-btn ${idx === detailPhotoIdx ? "active" : ""}" data-thumb-idx="${idx}">
            <img src="${escapeHtml(url)}" alt="Фото ${idx + 1}" />
          </button>
        `)
        .join("");
    } else {
      thumbsWrap.innerHTML = "";
    }
  }

  function setItemUrlParam(id) {
    try {
      const url = new URL(window.location.href);
      if (id) url.searchParams.set("item", id);
      else url.searchParams.delete("item");
      window.history.replaceState({}, "", url.toString());
    } catch (_) {
      // Ignore history errors on file://
    }
  }

  function openItemFromUrl() {
    try {
      const params = new URLSearchParams(window.location.search);
      const itemId = params.get("item");
      if (!itemId) return;
      const found = allProducts.find((p) => String(p.id) === String(itemId));
      if (found) openDetailModal(found);
    } catch (_) {}
  }

  async function initColorPalettes() {
    let colors = Array.isArray(cfg.FILAMENT_COLORS) && cfg.FILAMENT_COLORS.length
      ? cfg.FILAMENT_COLORS
      : [
          { name: "Чёрный матовый", hex: "#18181b" },
          { name: "Белый", hex: "#f4f4f5" },
          { name: "Серый графит", hex: "#52525b" },
          { name: "Мятный", hex: "#86efac" }
        ];

    try {
      const resp = await fetch(`./colors.json?v=${Date.now()}`, { cache: "no-store" });
      if (resp.ok) {
        const remote = await resp.json();
        if (Array.isArray(remote) && remote.length) colors = remote;
      }
    } catch (_) {
      // Fallback to config.js FILAMENT_COLORS
    }

    document.querySelectorAll("[data-color-target]").forEach((wrap) => {
      const targetId = wrap.dataset.colorTarget;
      wrap.innerHTML = colors
        .map((c) => `
          <button type="button" class="color-swatch" data-color-name="${escapeHtml(c.name)}">
            <span class="color-swatch-dot" style="background:${escapeHtml(c.hex)}"></span>
            <span>${escapeHtml(c.name)}</span>
          </button>
        `)
        .join("");

      wrap.addEventListener("click", (e) => {
        const btn = e.target.closest(".color-swatch");
        if (!btn) return;
        const input = document.getElementById(targetId);
        wrap.querySelectorAll(".color-swatch").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        if (input) input.value = btn.dataset.colorName;
      });
    });
  }

  function openDetailModal(product) {
    detailProduct = product;
    detailGallery = getProductPhotos(product);
    detailPhotoIdx = 0;

    document.getElementById("detailBadges").innerHTML = `
      <span class="${product.in_stock === false ? "pill-tag-shade" : "pill-tag-mint"}">
        ${product.in_stock === false ? "Под заказ" : "В наличии"}
      </span>
      <span class="pill-tag-shade">${escapeHtml(product.category || "Декор")}</span>
    `;
    document.getElementById("detailTitle").textContent = product.title || "";
    document.getElementById("detailPrice").textContent = formatPrice(product.price);
    document.getElementById("detailDesc").textContent = product.description || "Описание не указано.";
    document.getElementById("detailDims").textContent = formatDimensions(product) || "По запросу";
    document.getElementById("detailMaterial").textContent = product.material || "PLA / PETG";
    document.getElementById("detailCategory").textContent = product.category || "—";
    document.getElementById("detailStock").textContent = product.in_stock === false ? "Печать под заказ (1–3 дня)" : "В наличии";

    const shareBtn = document.getElementById("detailShareBtn");
    if (shareBtn) shareBtn.textContent = "Поделиться";

    renderDetailPhoto();
    setItemUrlParam(product.id);

    const modal = document.getElementById("detailModal");
    modal.classList.add("open");
    modal.setAttribute("aria-hidden", "false");
  }

  function closeDetailModal() {
    const modal = document.getElementById("detailModal");
    modal.classList.remove("open");
    modal.setAttribute("aria-hidden", "true");
    setItemUrlParam(null);
  }

  // =========================================================
  // ORDER MODAL
  // =========================================================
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

    // Pre-select matching material based on product's default material
    const matSelect = document.getElementById("orderMaterial");
    if (matSelect) {
      const mat = String(product.material || "").toLowerCase();
      if (mat.includes("фотополимер") || mat.includes("sla") || mat.includes("смола")) {
        matSelect.value = "Фотополимер (высокая детализация)";
      } else if (mat.includes("abs") || mat.includes("asa")) {
        matSelect.value = "ABS / ASA (термостойкий)";
      } else if (mat.includes("petg")) {
        matSelect.value = "PETG (прочные детали)";
      } else {
        matSelect.value = "PLA (декор, фигурки)";
      }
    }

    const imgSrc = getProductPhotos(product)[0];
    const dims = formatDimensions(product);
    summary.innerHTML = `
      <img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(product.title)}" />
      <div>
        <div style="font-weight: 600; font-size: 15px;">${escapeHtml(product.title)}</div>
        <div style="font-size: 13px; color: var(--color-shade-50);">
          ${escapeHtml([product.material, dims].filter(Boolean).join(" · "))} · <strong>${formatPrice(product.price)}</strong>
        </div>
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

    // Client-side cooldown (15s) to prevent accidental double-clicks or spam
    const now = Date.now();
    if (now - lastOrderSentAt < 15000) {
      throw new Error("COOLDOWN");
    }

    // If honeypot was filled by a bot, silently pretend it succeeded
    if (payload.website) {
      return true;
    }

    const resp = await fetch(cfg.TELEGRAM_WORKER_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...payload,
        submitted_ms: now - pageLoadedAt
      })
    });
    if (!resp.ok) {
      throw new Error(`Ошибка сервера уведомлений (HTTP ${resp.status})`);
    }
    lastOrderSentAt = now;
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

    const sortSelect = document.getElementById("sortSelect");
    if (sortSelect) {
      sortSelect.addEventListener("change", (e) => {
        sortMode = e.target.value;
        renderProducts();
      });
    }

    // Product Grid clicks: Order button vs Card / Details
    const grid = document.getElementById("productGrid");
    if (grid) {
      grid.addEventListener("click", (e) => {
        const orderBtn = e.target.closest("[data-order-id]");
        if (orderBtn) {
          e.stopPropagation();
          const product = allProducts.find((p) => String(p.id) === String(orderBtn.dataset.orderId));
          if (product) openOrderModal(product);
          return;
        }
        const card = e.target.closest("[data-open-id]");
        if (card) {
          const product = allProducts.find((p) => String(p.id) === String(card.dataset.openId));
          if (product) openDetailModal(product);
        }
      });
    }

    // Detail Modal controls
    const closeDetailBtn = document.getElementById("closeDetailModal");
    const detailModal = document.getElementById("detailModal");
    if (closeDetailBtn) closeDetailBtn.addEventListener("click", closeDetailModal);
    if (detailModal) {
      detailModal.addEventListener("click", (e) => {
        if (e.target === detailModal) closeDetailModal();
      });
    }

    document.getElementById("galleryPrev")?.addEventListener("click", () => {
      if (!detailGallery.length) return;
      detailPhotoIdx = (detailPhotoIdx - 1 + detailGallery.length) % detailGallery.length;
      renderDetailPhoto();
    });

    document.getElementById("galleryNext")?.addEventListener("click", () => {
      if (!detailGallery.length) return;
      detailPhotoIdx = (detailPhotoIdx + 1) % detailGallery.length;
      renderDetailPhoto();
    });

    document.getElementById("detailThumbs")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-thumb-idx]");
      if (!btn) return;
      detailPhotoIdx = Number(btn.dataset.thumbIdx) || 0;
      renderDetailPhoto();
    });

    document.getElementById("detailOrderBtn")?.addEventListener("click", () => {
      const p = detailProduct;
      closeDetailModal();
      if (p) openOrderModal(p);
    });

    document.getElementById("detailShareBtn")?.addEventListener("click", async () => {
      if (!detailProduct) return;
      const shareBtn = document.getElementById("detailShareBtn");
      const url = new URL(window.location.href);
      url.searchParams.set("item", detailProduct.id);
      const link = url.toString();
      try {
        await navigator.clipboard.writeText(link);
        shareBtn.textContent = "Скопировано ✓";
      } catch (_) {
        window.prompt("Скопируйте ссылку на товар:", link);
      }
      setTimeout(() => {
        if (shareBtn) shareBtn.textContent = "Поделиться";
      }, 2200);
    });

    // Order Modal controls
    const closeBtn = document.getElementById("closeOrderModal");
    const modal = document.getElementById("orderModal");
    if (closeBtn) closeBtn.addEventListener("click", closeOrderModal);
    if (modal) {
      modal.addEventListener("click", (e) => {
        if (e.target === modal) closeOrderModal();
      });
    }
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeDetailModal();
        closeOrderModal();
      }
    });

    const productOrderForm = document.getElementById("productOrderForm");
    if (productOrderForm) {
      productOrderForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (!selectedProduct) return;

        const submitBtn = document.getElementById("productOrderSubmit");
        const alertEl = document.getElementById("productOrderAlert");
        const fd = new FormData(productOrderForm);

        const dims = formatDimensions(selectedProduct);
        const payload = {
          order_type: "Каталог",
          product_title: dims ? `${selectedProduct.title} (${dims})` : selectedProduct.title,
          price: Number(selectedProduct.price) || 0,
          quantity: Number(fd.get("quantity")) || 1,
          material: String(fd.get("material") || selectedProduct.material || ""),
          color: String(fd.get("color") || "").trim(),
          customer_name: String(fd.get("customer_name") || "").trim(),
          customer_contact: String(fd.get("customer_contact") || "").trim(),
          comment: String(fd.get("comment") || "").trim(),
          website: String(fd.get("website") || "").trim()
        };

        submitBtn.disabled = true;
        submitBtn.textContent = "Отправляем...";

        try {
          await submitOrder(payload);
          showAlert(alertEl, "success", "Заказ отправлен! Мастер получил уведомление в Telegram и скоро свяжется с вами.");
          productOrderForm.reset();
          document.querySelectorAll('[data-color-target="orderColor"] .color-swatch').forEach((b) => b.classList.remove("active"));
        } catch (err) {
          console.error(err);
          const msg = err.message === "COOLDOWN"
            ? "Подождите 15 секунд перед повторной отправкой заявки."
            : "Не удалось отправить заказ. Попробуйте ещё раз чуть позже.";
          showAlert(alertEl, "error", msg);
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
          comment: String(fd.get("comment") || "").trim(),
          website: String(fd.get("website") || "").trim()
        };

        submitBtn.disabled = true;
        submitBtn.textContent = "Отправляем...";

        try {
          await submitOrder(payload);
          showAlert(alertEl, "success", "Заявка отправлена в Telegram! Мы рассчитаем стоимость и ответим вам.");
          customForm.reset();
          document.querySelectorAll('[data-color-target="customColor"] .color-swatch').forEach((b) => b.classList.remove("active"));
        } catch (err) {
          console.error(err);
          const msg = err.message === "COOLDOWN"
            ? "Подождите 15 секунд перед повторной отправкой заявки."
            : "Не удалось отправить заявку. Попробуйте ещё раз чуть позже.";
          showAlert(alertEl, "error", msg);
        } finally {
          submitBtn.disabled = false;
          submitBtn.textContent = "Отправить заявку в Telegram";
        }
      });
    }
  }

  initBranding();
  initHero3D();
  initColorPalettes();
  bindEvents();
  loadProducts();
})();
