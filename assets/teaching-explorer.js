const clamp = (value, limit) => Math.max(-limit, Math.min(limit, value));

// Only change the wall's spatial order. Adjacent Fibonacci slots around
// the equator spread the photos across a full turn, starting with Keelung.
export function wallSlots(records) {
  const middle = Math.floor(records.length / 2);
  const slots = records.map((_, i) => i);
  let photo = 0;
  records.forEach((record, i) => {
    if (record.kind !== "課堂照片") return;
    const offset = Math.ceil(photo / 2) * (photo % 2 ? -1 : 1);
    const target = slots.indexOf(middle + offset);
    [slots[i], slots[target]] = [slots[target], slots[i]];
    photo++;
  });
  return slots;
}

// Positions are offsets from the stage centre. Reserve room for the frame and
// focus ring as well as the scaled card, including at the maximum zoom.
export function tileSize(width, height, mode = 9) {
  // Three lanes need landscape cards to fit the same readable width.
  if (mode === 8) {
    const rowTile = Math.min(height * 0.26, width * 0.18);
    return { width: rowTile * 2.12, height: rowTile };
  }
  const tileHeight = Math.min(height * 0.62, width * 0.46);
  return { width: tileHeight * 170 / 176, height: tileHeight };
}

export function tilePose(i, count, stage, tile, state) {
  const { mode, index, zoom, panX, panY, phase } = state;
  let x, y, scale, depth, opacity, rotation = 0;

  if (mode === 8) {
    const row = i % 3;
    const anchor = state.anchor ?? 1;
    const lane = (row - anchor % 3 + 4) % 3;
    // Leave at least one full tile per row throughout the wrap, even on phones.
    scale = Math.min(zoom, stage.width * 0.4 / tile.width, stage.height * 0.29 / tile.height);
    const spacing = tile.width * scale * 1.15;
    const rowHeight = Math.max(stage.height * 0.25, tile.height * scale * 1.1);
    const verticalRoom = stage.height / 2 - rowHeight - tile.height * scale * 0.56;
    const period = Math.ceil((count - row) / 3) * spacing;
    const column = Math.floor(i / 3) - Math.floor(anchor / 3);
    const travel = column * spacing + phase * tile.width * (lane === 1 ? -0.21 : 0.21) + panX;
    x = ((travel % period + period * 1.5) % period) - period / 2;
    y = (lane - 1) * rowHeight + clamp(panY, verticalRoom);
    depth = 1 - (x * x + y * y) / (stage.width ** 2 + stage.height ** 2);
    const edge = stage.width / 2 - Math.abs(x) - tile.width * scale * 0.56;
    opacity = Math.min(1, Math.max(0, edge / (tile.width * 0.13)));
  } else if (mode === 6) {
    let offset = (i - index + count) % count;
    if (offset > count / 2) offset -= count;
    const angle = offset * 0.5 + Math.sin(phase * 0.3) * 0.08 + panX / tile.width;
    depth = Math.cos(angle);
    scale = Math.min((0.86 + 0.21 * depth) * zoom, stage.height * 0.88 / tile.height);
    rotation = -angle;
    x = Math.sin(angle) * (stage.width / 2 - tile.width * scale * 0.58);
    y = Math.sin(angle * 2) * stage.height * 0.06 + panY;
    opacity = Math.abs(offset) > 6 ? 0 : depth > 0.1 ? 1 : 0.2;
  } else {
    // Re-centre the spiral on the chosen slot, keeping its spacing fixed.
    // Tilting the entire axis can give a card only a single frame in front.
    const middle = Math.floor(count / 2);
    const anchor = state.slots?.[state.anchor] ?? state.anchor ?? middle;
    const slot = state.slots?.[i] ?? i;
    const offset = (slot - anchor + middle + count) % count - middle;
    const latitude = Math.asin(offset / (middle + 1));
    const angle = offset * 2.399 + phase * 0.12 + panX / tile.width;
    depth = Math.cos(latitude) * Math.cos(angle);
    scale = Math.min((0.55 + 0.35 * depth) * zoom, stage.height * 0.88 / tile.height);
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

export function frontIndex(poses, state) {
  if (state.mode === 6) return state.index;
  // Keep the current winner on exact ties, including subpixel wrap errors.
  return poses.reduce((best, pose, i) => {
    if (pose.opacity < 0.3) return best;
    return poses[best].opacity < 0.3 || pose.depth > poses[best].depth + 1e-9 ? i : best;
  }, state.index);
}

function setupExplorer(root) {
  const stage = root.querySelector(".te-stage");
  const cards = [...stage.querySelectorAll(".te-card")];
  const detail = root.querySelector(".te-detail");
  const modes = root.querySelectorAll(".te-modes button");
  const play = root.querySelector("[data-action=play]");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const desktop = matchMedia("(min-width: 901px) and (min-height: 480px)");
  const state = { mode: Number(root.dataset.mode), index: 0, zoom: 1, panX: 0, panY: 0, phase: 0 };
  let paused = reduced.matches || !desktop.matches;
  let inView = false;
  let last = performance.now();
  let elapsed = 0;
  let drag = null;
  let moved = false;
  let bounds, tile;
  // The HTML remains usable even if the dates fail to load.
  let data = cards.map(card => ({
    title: card.querySelector("strong").textContent,
    org: card.querySelector(".te-course-copy span, .te-photo > span").textContent,
    kind: card.querySelector("img").alt,
    image: card.querySelector("img").src,
  }));
  state.slots = wallSlots(data);
  state.anchor = state.slots.indexOf(Math.floor(cards.length / 2));

  function select(index) {
    state.index = (index + cards.length) % cards.length;
    const course = data[state.index];
    detail.replaceChildren();
    for (const [tag, text] of [
      ["small", course.org],
      ["h3", course.title],
      ["p", course.date],
    ]) {
      if (!text) continue;
      const node = document.createElement(tag);
      if (tag === "h3" && course.kind === "課堂照片") {
        const link = document.createElement("a");
        link.href = course.image;
        link.target = "_blank";
        link.rel = "noreferrer";
        link.title = "開啟原圖 ↗";
        link.textContent = text;
        node.append(link);
      } else {
        node.textContent = text;
      }
      detail.append(node);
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
    const poses = cards.map((_, i) => tilePose(i, cards.length, bounds, tile, state));
    const front = frontIndex(poses, state);
    if (front !== state.index) select(front);
    cards.forEach((card, i) => {
      const { x, y, rotation, scale, depth, opacity } = poses[i];
      card.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px) rotateY(${rotation}rad) scale(${scale})`;
      card.style.opacity = opacity;
      card.style.zIndex = i === front && state.mode !== 6 ? "191" : String(Math.round(100 + depth * 90));
      card.style.pointerEvents = opacity < 0.3 && state.mode !== 9 ? "none" : "auto";
      card.tabIndex = opacity < 0.3 ? -1 : 0;
    });
  }

  function focusCard(index) {
    if (state.mode === 6) return select(index);
    state.anchor = (index + cards.length) % cards.length;
    state.phase = state.panX = state.panY = 0;
  }

  function reset() {
    state.zoom = 1;
    state.panX = state.panY = 0;
  }

  function resizeCards() {
    if (!bounds) return;
    tile = tileSize(bounds.width, bounds.height, state.mode);
    stage.style.setProperty("--tile-width", tile.width + "px");
    stage.style.setProperty("--tile-height", tile.height + "px");
    layout();
  }

  modes.forEach(button => button.addEventListener("click", () => {
    state.mode = Number(button.dataset.mode);
    root.dataset.mode = state.mode;
    state.anchor = state.index;
    elapsed = 0;
    state.phase = 0;
    reset();
    modes.forEach(item => item.setAttribute("aria-pressed", String(item === button)));
    resizeCards();
  }));

  cards.forEach((card, i) => card.addEventListener("click", event => {
    if (moved && event.detail) return;
    focusCard(i);
    layout();
  }));

  root.querySelectorAll("[data-action]").forEach(button => button.addEventListener("click", () => {
    switch (button.dataset.action) {
      case "play": paused = !paused; playLabel(); break;
      case "prev": focusCard(state.index - 1); break;
      case "next": focusCard(state.index + 1); break;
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

  function updateMotion() {
    paused = reduced.matches || !desktop.matches;
    playLabel();
  }
  reduced.addEventListener("change", updateMotion);
  desktop.addEventListener("change", updateMotion);
  new ResizeObserver(([entry]) => {
    bounds = entry.contentRect;
    resizeCards();
  }).observe(stage);
  new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; }).observe(stage);

  function tick(now) {
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (!paused && !drag && !document.hidden && inView) {
      state.phase += dt;
      elapsed += dt;
      if (state.mode === 6 && elapsed >= 4) select(state.index + 1);
      layout();
    }
    requestAnimationFrame(tick);
  }

  select(state.mode === 9 ? state.anchor : 0);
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

if (typeof document !== "undefined") {
  const root = document.querySelector(".te-explorer");
  if (root) setupExplorer(root);
}
