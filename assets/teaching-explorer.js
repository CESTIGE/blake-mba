const clamp = (value, limit) => Math.max(-limit, Math.min(limit, value));

// Positions are offsets from the stage centre. Reserve room for the frame and
// focus ring as well as the scaled card, including at the maximum zoom.
export function tileSize(width, height) {
  const tileHeight = Math.min(height * 0.34, width * 0.42);
  return { width: tileHeight * 170 / 176, height: tileHeight };
}

export function tilePose(i, count, stage, tile, state) {
  const { mode, index, zoom, panX, panY, phase } = state;
  let x, y, scale, depth, opacity, rotation = 0;

  if (mode === 8) {
    const row = i % 3;
    // Leave at least one full tile per row throughout the wrap, even on phones.
    scale = Math.min(0.76 * zoom, stage.width * 0.4 / tile.width, stage.height * 0.29 / tile.height);
    const spacing = tile.width * scale * 1.15;
    const rowHeight = Math.max(stage.height * 0.25, tile.height * scale * 1.1);
    const verticalRoom = stage.height / 2 - rowHeight - tile.height * scale * 0.56;
    const period = Math.ceil((count - row) / 3) * spacing;
    const travel = Math.floor(i / 3) * spacing + phase * tile.width * (row === 1 ? -0.21 : 0.21) + panX;
    x = ((travel % period + period * 1.5) % period) - period / 2;
    y = (row - 1) * rowHeight + clamp(panY, verticalRoom);
    depth = 1;
    const edge = stage.width / 2 - Math.abs(x) - tile.width * scale * 0.56;
    opacity = Math.min(1, Math.max(0, edge / (tile.width * 0.13)));
  } else if (mode === 6) {
    let offset = (i - index + count) % count;
    if (offset > count / 2) offset -= count;
    const angle = offset * 0.5 + Math.sin(phase * 0.3) * 0.08 + panX / tile.width;
    depth = Math.cos(angle);
    scale = (0.86 + 0.21 * depth) * zoom;
    rotation = -angle;
    x = Math.sin(angle) * (stage.width / 2 - tile.width * scale * 0.58);
    y = Math.sin(angle * 2) * stage.height * 0.06 + panY;
    opacity = Math.abs(offset) > 6 ? 0 : depth > 0.1 ? 1 : 0.2;
  } else {
    const latitude = Math.asin(-1 + 2 * (i + 0.5) / count);
    const angle = i * 2.399 + phase * 0.12 + panX / tile.width;
    depth = Math.cos(latitude) * Math.cos(angle);
    scale = (0.725 + 0.175 * depth) * zoom;
    rotation = Math.sin(angle) * 0.49;
    x = Math.cos(latitude) * Math.sin(angle) * (stage.width / 2 - tile.width * scale * 0.59);
    y = Math.sin(latitude) * (stage.height / 2 - tile.height * scale * 0.6) + panY;
    opacity = depth < 0 ? 0.22 : 1;
  }

  return {
    x: clamp(x, Math.max(0, stage.width / 2 - tile.width * scale * 0.56)),
    y: clamp(y, Math.max(0, stage.height / 2 - tile.height * scale * 0.56)),
    scale, rotation, depth, opacity,
  };
}

function setupExplorer(root) {
  const stage = root.querySelector(".te-stage");
  const cards = [...stage.querySelectorAll(".te-card")];
  const detail = root.querySelector(".te-detail");
  const modes = root.querySelectorAll(".te-modes button");
  const play = root.querySelector("[data-action=play]");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const state = { mode: Number(root.dataset.mode), index: 0, zoom: 1, panX: 0, panY: 0, phase: 0 };
  let paused = reduced.matches;
  let inView = false;
  let last = performance.now();
  let elapsed = 0;
  let drag = null;
  let moved = false;
  let bounds, tile;
  // The HTML remains usable even if the optional dates and notes fail to load.
  let data = cards.map(card => ({
    title: card.querySelector("strong").textContent,
    org: card.querySelector(".te-course-copy span, .te-photo > span").textContent,
    kind: card.querySelector("img").alt,
    image: card.querySelector("img").src,
  }));

  function select(index) {
    state.index = (index + cards.length) % cards.length;
    const course = data[state.index];
    detail.replaceChildren();
    for (const [tag, text] of [
      ["small", course.org + " · " + course.kind],
      ["h3", course.title],
      ["p", [course.date, course.note].filter(Boolean).join(" · ")],
    ]) {
      if (!text) continue;
      const node = document.createElement(tag);
      node.textContent = text;
      detail.append(node);
    }
    if (course.kind === "課堂照片") {
      const link = document.createElement("a");
      link.href = course.image;
      link.target = "_blank";
      link.rel = "noreferrer";
      link.textContent = "開啟原圖 ↗";
      detail.append(link);
    }
    cards.forEach((card, i) => card.setAttribute("aria-pressed", String(i === state.index)));
    elapsed = 0;
  }

  function playLabel() {
    play.textContent = paused ? "▶" : "Ⅱ";
    play.setAttribute("aria-label", paused ? "播放展示" : "暫停展示");
  }

  function layout() {
    if (!tile?.width) return;
    cards.forEach((card, i) => {
      const { x, y, rotation, scale, depth, opacity } = tilePose(i, cards.length, bounds, tile, state);
      card.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px) rotateY(${rotation}rad) scale(${scale})`;
      card.style.opacity = opacity;
      card.style.zIndex = String(Math.round(100 + depth * 90));
      card.style.pointerEvents = opacity < 0.3 ? "none" : "auto";
      card.tabIndex = opacity < 0.3 ? -1 : 0;
    });
  }

  function reset() {
    state.zoom = 1;
    state.panX = state.panY = 0;
  }

  modes.forEach(button => button.addEventListener("click", () => {
    state.mode = Number(button.dataset.mode);
    root.dataset.mode = state.mode;
    state.phase = 0;
    reset();
    modes.forEach(item => item.setAttribute("aria-pressed", String(item === button)));
    layout();
  }));

  cards.forEach((card, i) => card.addEventListener("click", event => {
    if (moved && event.detail) return;
    select(i);
    layout();
  }));

  root.querySelectorAll("[data-action]").forEach(button => button.addEventListener("click", () => {
    switch (button.dataset.action) {
      case "play": paused = !paused; playLabel(); break;
      case "prev": select(state.index - 1); break;
      case "next": select(state.index + 1); break;
      case "in": state.zoom = Math.min(2, state.zoom + 0.2); break;
      case "out": state.zoom = Math.max(0.4, state.zoom - 0.2); break;
      case "reset": reset(); break;
    }
    layout();
  }));

  stage.addEventListener("pointerdown", event => {
    drag = { x: event.clientX, y: event.clientY, panX: state.panX, panY: state.panY };
    moved = false;
  });
  stage.addEventListener("pointermove", event => {
    if (!drag) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) <= 8) return;
    if (!moved) stage.setPointerCapture(event.pointerId);
    moved = true;
    state.panX = drag.panX + dx;
    state.panY = clamp(drag.panY + dy, bounds.height * 0.15);
    layout();
  });
  window.addEventListener("pointerup", () => { drag = null; });
  stage.addEventListener("pointercancel", () => { drag = null; });

  reduced.addEventListener("change", event => {
    if (event.matches) {
      paused = true;
      playLabel();
    }
  });
  new ResizeObserver(([entry]) => {
    bounds = entry.contentRect;
    tile = tileSize(bounds.width, bounds.height);
    stage.style.setProperty("--tile-width", tile.width + "px");
    stage.style.setProperty("--tile-height", tile.height + "px");
    layout();
  }).observe(stage);
  new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; }).observe(stage);

  function tick(now) {
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (!paused && !drag && !document.hidden && inView) {
      state.phase += dt;
      elapsed += dt;
      if (elapsed >= 4) select(state.index + 1);
      layout();
    }
    requestAnimationFrame(tick);
  }

  select(0);
  playLabel();
  root.classList.add("ready");
  requestAnimationFrame(tick);
  fetch('/assets/teaching-explorer-data.json?v=20261215home1')
    .then(response => response.json())
    .then(records => {
      if (records.length !== cards.length) return;
      data = records;
      select(state.index);
    })
    .catch(error => console.warn("無法載入授課日期", error));
}

export function setupRecordsDialog(dialog, trigger, initialize = setupExplorer) {
  if (!dialog?.showModal || !trigger) return;
  let initialized = false;
  trigger.hidden = false;
  trigger.nextElementSibling.hidden = true;
  trigger.addEventListener("click", () => {
    dialog.showModal();
    // The stage needs a visible layout. Its ResizeObserver handles subsequent opens.
    if (initialized) return;
    initialize(dialog.querySelector(".te-explorer"));
    initialized = true;
  });
  dialog.addEventListener("close", () => trigger.focus({ preventScroll: true }));
}

if (typeof document !== "undefined") {
  const dialog = document.getElementById("records-dialog");
  setupRecordsDialog(dialog, document.querySelector('[aria-controls="records-dialog"]'));
}
