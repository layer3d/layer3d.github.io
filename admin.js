(function () {
  const cfg = window.SHOP_CONFIG || {};
  const OWNER = cfg.GITHUB_OWNER || "";
  const REPO = cfg.GITHUB_REPO || "";
  const BRANCH = cfg.GITHUB_BRANCH || "main";
  const STORAGE_KEY = "layer3d_github_token";

  if (cfg.SHOP_NAME) {
    document.title = `Админ-панель — ${cfg.SHOP_NAME}`;
    document.querySelectorAll("[data-shop-name]").forEach((el) => {
      el.textContent = cfg.SHOP_NAME;
    });
  }
  const repoLabel = document.getElementById("repoNameLabel");
  if (repoLabel && OWNER && REPO) repoLabel.textContent = `${OWNER}/${REPO}`;

  const authSection = document.getElementById("authSection");
  const dashboardSection = document.getElementById("dashboardSection");
  const logoutBtn = document.getElementById("logoutBtn");

  let githubToken = localStorage.getItem(STORAGE_KEY) || "";
  let productsCache = [];
  let productsFileSha = null;
  let colorsCache = [];
  let colorsFileSha = null;

  // Gallery state in form: existing URLs + pending File objects
  let existingImages = [];
  let pendingFiles = [];

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function showAlert(el, type, text) {
    el.className = `alert show alert-${type}`;
    el.textContent = text;
  }

  function hideAlert(el) {
    el.className = "alert";
    el.textContent = "";
  }

  function resolveRawImage(url) {
    if (!url) return "";
    return url.startsWith("./")
      ? `https://raw.githubusercontent.com/${OWNER}/${REPO}/${BRANCH}/${url.slice(2)}`
      : url;
  }

  function formatDimensions(p) {
    const x = Number(p.dim_x);
    const y = Number(p.dim_y);
    const z = Number(p.dim_z);
    if (x > 0 && y > 0 && z > 0) return `${x} × ${y} × ${z} мм`;
    return p.dimensions || "";
  }

  function utf8ToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let binary = "";
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  }

  function base64ToUtf8(b64) {
    const clean = String(b64 || "").replace(/\n/g, "");
    const binary = atob(clean);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  async function ghRequest(path, options = {}) {
    const resp = await fetch(`https://api.github.com${path}`, {
      ...options,
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${githubToken}`,
        "X-GitHub-Api-Version": "2022-11-28",
        ...(options.headers || {})
      }
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(data.message || `GitHub API HTTP ${resp.status}`);
    }
    return data;
  }

  async function verifyToken(token) {
    githubToken = token;
    const repo = await ghRequest(`/repos/${OWNER}/${REPO}`);
    if (repo.permissions && repo.permissions.push === false) {
      throw new Error("У этого токена нет прав на запись (нужно Contents: Read and write).");
    }
    return repo;
  }

  function compressImageToBase64(file, maxSide = 1400, quality = 0.85) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Не удалось прочитать файл фото."));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("Неподдерживаемый формат изображения."));
        img.onload = () => {
          let { width, height } = img;
          if (width > maxSide || height > maxSide) {
            if (width >= height) {
              height = Math.round((height * maxSide) / width);
              width = maxSide;
            } else {
              width = Math.round((width * maxSide) / height);
              height = maxSide;
            }
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL("image/jpeg", quality);
          resolve(dataUrl.split(",")[1]);
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function uploadImageToGitHub(file) {
    const base64Content = await compressImageToBase64(file);
    const filePath = `images/item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.jpg`;
    await ghRequest(`/repos/${OWNER}/${REPO}/contents/${filePath}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: `Upload product image ${filePath}`,
        content: base64Content,
        branch: BRANCH
      })
    });
    return `./${filePath}`;
  }

  function renderMultiPreview() {
    const grid = document.getElementById("multiPreviewGrid");
    if (!grid) return;

    const existingHtml = existingImages.map((url, idx) => `
      <div class="multi-preview-item">
        <img src="${escapeHtml(resolveRawImage(url))}" alt="Фото" />
        <button type="button" class="multi-preview-remove" data-rm-existing="${idx}" title="Удалить фото">&times;</button>
      </div>
    `);

    const pendingHtml = pendingFiles.map((entry, idx) => `
      <div class="multi-preview-item">
        <img src="${escapeHtml(entry.previewUrl)}" alt="Новое фото" />
        <button type="button" class="multi-preview-remove" data-rm-pending="${idx}" title="Убрать фото">&times;</button>
      </div>
    `);

    grid.innerHTML = [...existingHtml, ...pendingHtml].join("");
  }

  const fileInput = document.getElementById("prodImage");
  fileInput.addEventListener("change", () => {
    const files = Array.from(fileInput.files || []);
    files.forEach((file) => {
      const previewUrl = URL.createObjectURL(file);
      pendingFiles.push({ file, previewUrl });
    });
    fileInput.value = "";
    renderMultiPreview();
  });

  document.getElementById("multiPreviewGrid").addEventListener("click", (e) => {
    const exBtn = e.target.closest("[data-rm-existing]");
    if (exBtn) {
      existingImages.splice(Number(exBtn.dataset.rmExisting), 1);
      renderMultiPreview();
      return;
    }
    const penBtn = e.target.closest("[data-rm-pending]");
    if (penBtn) {
      const idx = Number(penBtn.dataset.rmPending);
      if (pendingFiles[idx]) URL.revokeObjectURL(pendingFiles[idx].previewUrl);
      pendingFiles.splice(idx, 1);
      renderMultiPreview();
    }
  });

  async function loadProducts() {
    const tbody = document.getElementById("productsTableBody");
    tbody.innerHTML = `<tr><td colspan="5" style="color: var(--color-shade-50);">Загрузка из GitHub...</td></tr>`;
    try {
      const file = await ghRequest(`/repos/${OWNER}/${REPO}/contents/products.json?ref=${BRANCH}`);
      productsFileSha = file.sha;
      const jsonStr = base64ToUtf8(file.content);
      const parsed = JSON.parse(jsonStr);
      productsCache = Array.isArray(parsed) ? parsed : [];
    } catch (err) {
      if (String(err.message).includes("Not Found") || String(err.message).includes("404")) {
        productsFileSha = null;
        productsCache = [];
      } else {
        tbody.innerHTML = `<tr><td colspan="5" style="color: #b91c1c;">Ошибка загрузки: ${escapeHtml(err.message)}</td></tr>`;
        return;
      }
    }
    renderTable();
  }

  async function saveProductsToGitHub(nextList, commitMessage) {
    const body = {
      message: commitMessage,
      content: utf8ToBase64(JSON.stringify(nextList, null, 2) + "\n"),
      branch: BRANCH
    };
    if (productsFileSha) body.sha = productsFileSha;

    const result = await ghRequest(`/repos/${OWNER}/${REPO}/contents/products.json`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    productsFileSha = result.content?.sha || productsFileSha;
    productsCache = nextList;
    renderTable();
  }

  function renderTable() {
    const tbody = document.getElementById("productsTableBody");
    const badge = document.getElementById("productsCountBadge");
    if (badge) badge.textContent = `${productsCache.length} шт.`;

    if (!productsCache.length) {
      tbody.innerHTML = `<tr><td colspan="5" style="color: var(--color-shade-50);">Товаров пока нет. Добавьте первый товар слева!</td></tr>`;
      return;
    }

    tbody.innerHTML = productsCache
      .map((p) => {
        const firstImg = (Array.isArray(p.images) && p.images[0]) || p.image_url || "";
        const previewSrc = resolveRawImage(firstImg);
        const dims = formatDimensions(p);
        const subline = [p.category, p.material, dims].filter(Boolean).join(" · ");
        return `
          <tr>
            <td>
              ${previewSrc ? `<img src="${escapeHtml(previewSrc)}" class="table-thumb" alt="" />` : `<div class="table-thumb"></div>`}
            </td>
            <td>
              <div style="font-weight: 600;">${escapeHtml(p.title)}</div>
              <div style="font-size: 12px; color: var(--color-shade-50);">${escapeHtml(subline)}</div>
            </td>
            <td style="white-space: nowrap; font-weight: 600;">${Number(p.price).toLocaleString("ru-RU")} ${cfg.CURRENCY || "₽"}</td>
            <td>
              <span class="${p.in_stock !== false ? "pill-tag-mint" : "pill-tag-shade"}">${p.in_stock !== false ? "В наличии" : "Под заказ"}</span>
            </td>
            <td style="white-space: nowrap;">
              <button type="button" class="btn btn-outline-light btn-sm" data-edit-id="${escapeHtml(p.id)}">Изм.</button>
              <button type="button" class="btn btn-danger btn-sm" data-delete-id="${escapeHtml(p.id)}">Удалить</button>
            </td>
          </tr>
        `;
      })
      .join("");
  }

  function exportProductsCsv() {
    const headers = ["ID", "Название", "Цена", "Категория", "Материал", "X (мм)", "Y (мм)", "Z (мм)", "Габариты", "В наличии", "Описание"];
    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = productsCache.map((p) => [
      p.id,
      p.title,
      p.price,
      p.category,
      p.material,
      p.dim_x || "",
      p.dim_y || "",
      p.dim_z || "",
      formatDimensions(p),
      p.in_stock !== false ? "Да" : "Под заказ",
      p.description
    ].map(esc).join(";"));

    const csv = "\uFEFF" + [headers.map(esc).join(";"), ...rows].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `catalog-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function resetProductForm() {
    document.getElementById("productForm").reset();
    document.getElementById("prodId").value = "";
    document.getElementById("prodInStock").checked = true;
    document.getElementById("productFormTitle").textContent = "Добавить товар";
    document.getElementById("saveProductBtn").textContent = "Добавить товар";
    document.getElementById("cancelEditBtn").style.display = "none";
    existingImages = [];
    pendingFiles.forEach((f) => URL.revokeObjectURL(f.previewUrl));
    pendingFiles = [];
    renderMultiPreview();
    hideAlert(document.getElementById("productFormAlert"));
  }

  document.getElementById("cancelEditBtn").addEventListener("click", resetProductForm);
  document.getElementById("refreshProductsBtn").addEventListener("click", loadProducts);
  document.getElementById("exportCsvBtn").addEventListener("click", exportProductsCsv);

  document.getElementById("productForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const alertEl = document.getElementById("productFormAlert");
    const saveBtn = document.getElementById("saveProductBtn");
    hideAlert(alertEl);

    const editId = document.getElementById("prodId").value;
    saveBtn.disabled = true;
    saveBtn.textContent = "Сохраняем в GitHub...";

    try {
      const uploadedUrls = [];
      for (const entry of pendingFiles) {
        const path = await uploadImageToGitHub(entry.file);
        uploadedUrls.push(path);
      }

      const finalImages = [...existingImages, ...uploadedUrls];
      const dimX = Number(document.getElementById("prodDimX").value) || 0;
      const dimY = Number(document.getElementById("prodDimY").value) || 0;
      const dimZ = Number(document.getElementById("prodDimZ").value) || 0;
      const dimsText = (dimX > 0 && dimY > 0 && dimZ > 0) ? `${dimX} × ${dimY} × ${dimZ} мм` : "";

      const item = {
        id: editId || `item-${Date.now()}`,
        title: document.getElementById("prodTitle").value.trim(),
        price: Number(document.getElementById("prodPrice").value) || 0,
        category: document.getElementById("prodCategory").value,
        material: document.getElementById("prodMaterial").value.trim(),
        dim_x: dimX,
        dim_y: dimY,
        dim_z: dimZ,
        dimensions: dimsText,
        description: document.getElementById("prodDescription").value.trim(),
        image_url: finalImages[0] || "",
        images: finalImages,
        in_stock: document.getElementById("prodInStock").checked
      };

      const nextList = editId
        ? productsCache.map((p) => (String(p.id) === String(editId) ? item : p))
        : [item, ...productsCache];

      await saveProductsToGitHub(
        nextList,
        editId ? `Update product: ${item.title}` : `Add product: ${item.title}`
      );

      resetProductForm();
      showAlert(alertEl, "success", "Сохранено в GitHub! Витрина обновится автоматически через ~1 минуту.");
    } catch (err) {
      console.error(err);
      showAlert(alertEl, "error", "Ошибка сохранения: " + (err.message || err));
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = document.getElementById("prodId").value ? "Сохранить изменения" : "Добавить товар";
    }
  });

  document.getElementById("productsTableBody").addEventListener("click", async (e) => {
    const editBtn = e.target.closest("[data-edit-id]");
    if (editBtn) {
      const item = productsCache.find((p) => String(p.id) === String(editBtn.dataset.editId));
      if (!item) return;

      document.getElementById("prodId").value = item.id;
      document.getElementById("prodTitle").value = item.title || "";
      document.getElementById("prodPrice").value = item.price || 0;
      document.getElementById("prodCategory").value = item.category || "Декор";
      document.getElementById("prodMaterial").value = item.material || "";
      document.getElementById("prodDimX").value = item.dim_x || "";
      document.getElementById("prodDimY").value = item.dim_y || "";
      document.getElementById("prodDimZ").value = item.dim_z || "";
      document.getElementById("prodDescription").value = item.description || "";
      document.getElementById("prodInStock").checked = item.in_stock !== false;

      existingImages = Array.isArray(item.images) && item.images.length
        ? [...item.images]
        : (item.image_url ? [item.image_url] : []);
      pendingFiles.forEach((f) => URL.revokeObjectURL(f.previewUrl));
      pendingFiles = [];
      renderMultiPreview();

      document.getElementById("productFormTitle").textContent = "Редактировать товар";
      document.getElementById("saveProductBtn").textContent = "Сохранить изменения";
      document.getElementById("cancelEditBtn").style.display = "inline-flex";
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    const delBtn = e.target.closest("[data-delete-id]");
    if (delBtn) {
      const item = productsCache.find((p) => String(p.id) === String(delBtn.dataset.deleteId));
      if (!item || !confirm(`Удалить товар «${item.title}»?`)) return;
      try {
        const nextList = productsCache.filter((p) => String(p.id) !== String(item.id));
        await saveProductsToGitHub(nextList, `Delete product: ${item.title}`);
      } catch (err) {
        alert("Ошибка удаления: " + err.message);
      }
    }
  });

  document.getElementById("loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const token = document.getElementById("tokenInput").value.trim();
    const alertEl = document.getElementById("loginAlert");
    const btn = document.getElementById("loginSubmit");
    hideAlert(alertEl);
    btn.disabled = true;
    btn.textContent = "Проверяем ключ...";

    try {
      await verifyToken(token);
      localStorage.setItem(STORAGE_KEY, token);
      showDashboard();
    } catch (err) {
      githubToken = "";
      showAlert(alertEl, "error", "Ключ не подошёл: " + err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = "Войти";
    }
  });

  logoutBtn.addEventListener("click", () => {
    localStorage.removeItem(STORAGE_KEY);
    githubToken = "";
    authSection.style.display = "block";
    dashboardSection.style.display = "none";
    logoutBtn.style.display = "none";
    document.getElementById("tokenInput").value = "";
  });

  // =========================================================
  // FILAMENT COLORS MANAGEMENT (colors.json)
  // =========================================================
  async function loadColors() {
    const listEl = document.getElementById("adminColorsList");
    if (!listEl) return;
    listEl.innerHTML = `<span style="font-size: 13px; color: var(--color-shade-50);">Загрузка цветов...</span>`;
    try {
      const file = await ghRequest(`/repos/${OWNER}/${REPO}/contents/colors.json?ref=${BRANCH}`);
      colorsFileSha = file.sha;
      const parsed = JSON.parse(base64ToUtf8(file.content));
      colorsCache = Array.isArray(parsed) ? parsed : [];
    } catch (err) {
      if (String(err.message).includes("Not Found") || String(err.message).includes("404")) {
        colorsFileSha = null;
        colorsCache = Array.isArray(cfg.FILAMENT_COLORS) ? [...cfg.FILAMENT_COLORS] : [];
      } else {
        listEl.innerHTML = `<span style="font-size: 13px; color: #b91c1c;">Ошибка загрузки цветов: ${escapeHtml(err.message)}</span>`;
        return;
      }
    }
    renderColorsList();
  }

  async function saveColorsToGitHub(nextColors, commitMsg) {
    const body = {
      message: commitMsg,
      content: utf8ToBase64(JSON.stringify(nextColors, null, 2) + "\n"),
      branch: BRANCH
    };
    if (colorsFileSha) body.sha = colorsFileSha;

    const result = await ghRequest(`/repos/${OWNER}/${REPO}/contents/colors.json`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    colorsFileSha = result.content?.sha || colorsFileSha;
    colorsCache = nextColors;
    renderColorsList();
  }

  function renderColorsList() {
    const listEl = document.getElementById("adminColorsList");
    const badge = document.getElementById("colorsCountBadge");
    if (badge) badge.textContent = `${colorsCache.length} шт.`;
    if (!listEl) return;

    if (!colorsCache.length) {
      listEl.innerHTML = `<span style="font-size: 13px; color: var(--color-shade-50);">Цветов пока нет — добавьте первый выше.</span>`;
      return;
    }

    listEl.innerHTML = colorsCache
      .map((c, idx) => `
        <span class="color-swatch" style="cursor: default; padding-right: 6px;">
          <span class="color-swatch-dot" style="background:${escapeHtml(c.hex)}"></span>
          <span>${escapeHtml(c.name)}</span>
          <button type="button" data-del-color="${idx}" title="Удалить цвет" style="border: none; background: transparent; color: var(--color-shade-50); cursor: pointer; font-size: 15px; line-height: 1; padding: 0 4px;">&times;</button>
        </span>
      `)
      .join("");
  }

  document.getElementById("colorForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const nameInput = document.getElementById("newColorName");
    const hexInput = document.getElementById("newColorHex");
    const alertEl = document.getElementById("colorFormAlert");
    const btn = document.getElementById("addColorBtn");

    const name = nameInput.value.trim();
    const hex = hexInput.value || "#18181b";
    if (!name) return;

    hideAlert(alertEl);
    btn.disabled = true;
    btn.textContent = "Сохраняем...";
    try {
      const next = [...colorsCache, { name, hex }];
      await saveColorsToGitHub(next, `Add filament color: ${name}`);
      nameInput.value = "";
      showAlert(alertEl, "success", `Цвет «${name}» добавлен! Появится на сайте через ~1 минуту.`);
    } catch (err) {
      showAlert(alertEl, "error", "Ошибка сохранения цвета: " + err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = "Добавить цвет";
    }
  });

  document.getElementById("adminColorsList")?.addEventListener("click", async (e) => {
    const delBtn = e.target.closest("[data-del-color]");
    if (!delBtn) return;
    const idx = Number(delBtn.dataset.delColor);
    const target = colorsCache[idx];
    if (!target || !confirm(`Удалить цвет «${target.name}» из палитры?`)) return;

    const alertEl = document.getElementById("colorFormAlert");
    hideAlert(alertEl);
    try {
      const next = colorsCache.filter((_, i) => i !== idx);
      await saveColorsToGitHub(next, `Remove filament color: ${target.name}`);
      showAlert(alertEl, "success", `Цвет «${target.name}» удалён.`);
    } catch (err) {
      showAlert(alertEl, "error", "Ошибка удаления цвета: " + err.message);
    }
  });

  function showDashboard() {
    authSection.style.display = "none";
    dashboardSection.style.display = "block";
    logoutBtn.style.display = "inline-flex";
    loadProducts();
    loadColors();
  }

  if (githubToken) {
    verifyToken(githubToken)
      .then(() => showDashboard())
      .catch(() => {
        localStorage.removeItem(STORAGE_KEY);
        githubToken = "";
      });
  }
})();
