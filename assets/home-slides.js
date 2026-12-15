// Start from the last requested page, even while a previous smooth scroll is in flight.
export function targetPage(target, key, count, shiftKey = false) {
  let delta;
  switch (key) {
    case "Home": return 0;
    case "End": return count - 1;
    case "PageDown":
    case "ArrowDown":
    case "ArrowRight": delta = 1; break;
    case "PageUp":
    case "ArrowUp":
    case "ArrowLeft": delta = -1; break;
    case " ": delta = shiftKey ? -1 : 1; break;
    default: return null;
  }
  return Math.max(0, Math.min(count - 1, target + delta));
}

export function slideKey(event, desktop) {
  const { key, target } = event;
  if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey ||
      target?.isContentEditable || target?.closest?.("input, textarea, select")) return null;
  if (!desktop && key !== "PageDown" && key !== "PageUp") return null;
  if ((key === " " || key === "Enter") && target?.closest?.("a, button")) return null;
  return key;
}

function scrollsIndependently(target) {
  for (let node = target; node?.parentElement && node !== document.body; node = node.parentElement) {
    if (node.scrollHeight > node.clientHeight && /^(auto|scroll|overlay)$/.test(getComputedStyle(node).overflowY)) {
      return true;
    }
  }
  return false;
}

export function createWheelHandler(desktop, step, interrupt) {
  let lastTime = -Infinity;
  let previous = 0;
  let peak = 0;
  let distance = 0;
  let locked = false;

  return event => {
    if (event.ctrlKey || event.defaultPrevented || !event.deltaY) return;
    if (!desktop.matches) return interrupt();
    if (Math.abs(event.deltaX) > Math.abs(event.deltaY) || scrollsIndependently(event.target)) return;
    event.preventDefault();

    const { deltaMode, deltaY, timeStamp } = event;
    const elapsed = timeStamp - lastTime;
    const size = Math.abs(deltaY);
    const lastSize = Math.abs(previous);
    // Repeated pixel ticks count only when the previous gesture was a single event.
    // A trackpad can still be accelerating when it crosses the threshold.
    const tick = deltaMode === 1 || deltaMode === 2 ||
      (elapsed >= 32 && deltaY === previous && distance === lastSize && Number.isInteger(size) && size >= 40);
    const renewed = lastSize <= peak / 2 && size >= Math.max(16, lastSize * 2);
    if (elapsed >= 140 || deltaY * previous < 0 || tick || (locked && renewed)) {
      distance = peak = 0;
      locked = false;
    }
    lastTime = timeStamp;
    previous = deltaY;
    peak = Math.max(peak, size);
    distance += size;
    if (locked || (!tick && distance < 40)) return;
    locked = true;
    step(deltaY > 0 ? "PageDown" : "PageUp");
  };
}

const number = index => String(index + 1).padStart(2, "0");

function createNavigation(pages, desktop, goTo, step) {
  const nav = document.createElement("nav");
  nav.className = "page-deck-nav";
  nav.setAttribute("aria-label", "本頁段落導覽");
  nav.innerHTML = `
    <button type="button" class="page-deck-button page-deck-previous" aria-label="上一頁"><span aria-hidden="true">↑</span></button>
    <div class="page-deck-track"></div>
    <button type="button" class="page-deck-button page-deck-next" aria-label="下一頁"><span aria-hidden="true">↓</span></button>
    <span class="page-deck-status"><span data-page-deck-current></span> / ${number(pages.length - 1)}</span>
    <span class="page-deck-key" aria-hidden="true">PGDN</span>`;
  const track = nav.querySelector(".page-deck-track");
  const previous = nav.querySelector(".page-deck-previous");
  const next = nav.querySelector(".page-deck-next");
  const current = nav.querySelector("[data-page-deck-current]");
  previous.addEventListener("click", () => step("PageUp"));
  next.addEventListener("click", () => step("PageDown"));

  const links = pages.map((page, index) => {
    const link = document.createElement("a");
    link.className = "page-deck-anchor";
    link.href = "#" + page.id;
    link.setAttribute("aria-label", number(index) + "，" + page.dataset.pageTitle);
    link.innerHTML = `<span class="page-deck-dot" aria-hidden="true"></span>
      <span class="page-deck-label"><b>${number(index)}</b></span>`;
    link.lastElementChild.append(page.dataset.pageTitle);
    link.addEventListener("click", event => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      event.preventDefault();
      goTo(index);
    });
    track.append(link);
    return link;
  });
  document.body.append(nav);

  return index => {
    previous.disabled = index === 0;
    next.disabled = index === pages.length - 1;
    current.textContent = number(index);
    links.forEach((link, i) => {
      if (i === index) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    });
    if (!desktop.matches) {
      const link = links[index];
      track.scrollLeft = link.offsetLeft - track.offsetLeft + (link.offsetWidth - track.clientWidth) / 2;
    }
  };
}

function setupInterview() {
  const player = document.querySelector(".interview-player");
  const play = player.querySelector("button");
  play.addEventListener("click", () => {
    if (play.hidden) return;
    const video = document.createElement("iframe");
    video.title = "Blake 黃大成受訪｜遠距工作與工作效率";
    video.allow = "autoplay; encrypted-media; picture-in-picture";
    video.allowFullscreen = true;
    video.referrerPolicy = "strict-origin-when-cross-origin";
    video.src = "https://www.youtube-nocookie.com/embed/hqGf97QMnPY?autoplay=1";
    play.hidden = true;
    player.append(video);
  });
  return () => {
    if (!play.hidden) return;
    player.querySelector("iframe")?.remove();
    play.hidden = false;
  };
}

async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen?.();
  } catch (error) {
    console.warn("無法切換全螢幕", error);
  }
}

export function setupEntrances(desktop, reduced, Observer = globalThis.IntersectionObserver) {
  if (!Observer) return () => {};
  let current;
  let timer;
  const observer = new Observer(entries => {
    for (const entry of entries) {
      if (entry.target === current && entry.intersectionRatio >= 0.4) current.classList.add("in-view");
    }
  }, { threshold: 0.4 });

  function finish() {
    clearTimeout(timer);
    observer.disconnect();
    current?.classList.remove("watching", "in-view");
    current = null;
  }
  desktop.addEventListener("change", finish);
  reduced.addEventListener("change", finish);

  return page => {
    finish();
    if (!desktop.matches || reduced.matches) return;
    current = page.querySelector("[data-animate]");
    if (!current) return;
    current.classList.add("watching");
    // Start the deadline at page selection even if the observer never fires.
    timer = setTimeout(finish, 1200);
    observer.observe(current);
  };
}

// The continuous flow has a different lifetime from the one-shot entrances.
export function setupDataFlow(lines, Observer = globalThis.IntersectionObserver) {
  if (!lines || !Observer) return;
  let visible = false;
  const sync = () => lines.classList.toggle("flowing", visible && !document.hidden);
  const observer = new Observer(entries => {
    visible = entries.at(-1).isIntersecting;
    sync();
  });
  observer.observe(lines);
  document.addEventListener("visibilitychange", sync);
}

function setupSlides() {
  const pages = [...document.querySelectorAll("main > section[data-page-title]")];
  const header = document.querySelector("[data-header]");
  const desktop = matchMedia("(min-width: 901px) and (min-height: 480px)");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const cards = [...document.querySelectorAll("[data-truth-card]")];
  const stopInterview = setupInterview();
  const enter = setupEntrances(desktop, reduced);
  setupDataFlow(document.querySelector(".aiedp-lines"));
  const root = document.documentElement;
  root.classList.add("home-slides");
  history.scrollRestoration = "manual";

  let target = 0;
  let pending = false;
  let resizeFrame = 0;
  const updateNavigation = createNavigation(pages, desktop, goTo, step);

  function pageFromHash() {
    const anchor = document.getElementById(location.hash.slice(1));
    return Math.max(0, pages.indexOf(anchor?.closest("main > section")));
  }

  function pageTop(index) {
    const offset = desktop.matches ? 0 : header.getBoundingClientRect().height;
    const top = window.scrollY + pages[index].getBoundingClientRect().top - offset;
    return Math.max(0, Math.min(top, root.scrollHeight - root.clientHeight));
  }

  function visiblePage() {
    if (window.scrollY + root.clientHeight >= root.scrollHeight - 1) return pages.length - 1;
    const marker = desktop.matches ? root.clientHeight / 2 : header.getBoundingClientRect().bottom + 1;
    return Math.max(0, pages.findLastIndex(page => page.getBoundingClientRect().top <= marker));
  }

  function select(index) {
    if (index !== target) enter(pages[index]);
    target = index;
    if (pages[index].id !== "roles") stopInterview();
    updateNavigation(index);
    const hash = "#" + pages[index].id;
    if (location.hash !== hash && (index || location.hash)) {
      history.replaceState(history.state, "", hash);
    }
  }

  function goTo(index, instant = false) {
    select(index);
    const top = pageTop(index);
    pending = Math.abs(window.scrollY - top) > 1;
    window.scrollTo({ top, behavior: !pending || instant || reduced.matches ? "instant" : "smooth" });
  }

  function step(key, shiftKey) {
    const index = targetPage(target, key, pages.length, shiftKey);
    if (index !== target) goTo(index);
  }

  cards.forEach(card => card.addEventListener("click", () => {
    card.setAttribute("aria-expanded", String(card.getAttribute("aria-expanded") !== "true"));
  }));

  window.addEventListener("keydown", event => {
    const key = slideKey(event, desktop.matches);
    if (!key) return;
    const reveal = /^[1-4]$/.test(key) && pages[visiblePage()].id === "identity-challenge";
    const fullscreen = key.toLowerCase() === "f";
    if (!reveal && !fullscreen && targetPage(target, key, pages.length, event.shiftKey) === null) return;
    // Suppress the browser's native page step on held keys without locking new presses.
    event.preventDefault();
    if (event.repeat) return;
    if (reveal) cards[Number(key) - 1].setAttribute("aria-expanded", "true");
    else if (fullscreen) toggleFullscreen();
    else step(key, event.shiftKey);
  });

  document.querySelector(".back-to-top").addEventListener("click", event => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    goTo(0);
  });

  // Manual scrolling takes over immediately. Intermediate scroll events from
  // scrollTo must never change the destination of the next button/key press.
  function interrupt() { pending = false; }
  window.addEventListener("wheel", createWheelHandler(desktop, step, interrupt), { passive: false });
  window.addEventListener("touchstart", event => {
    if (!event.target.closest(".page-deck-nav")) interrupt();
  }, { passive: true });
  window.addEventListener("scroll", () => {
    if (resizeFrame) return;
    if (pending) {
      if (Math.abs(window.scrollY - pageTop(target)) <= 1) pending = false;
      return;
    }
    const index = visiblePage();
    if (index !== target) select(index);
  }, { passive: true });

  window.addEventListener("scrollend", () => {
    if (pending && !resizeFrame) goTo(target, true);
  });

  function realign() {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => {
      resizeFrame = 0;
      goTo(target, true);
    });
  }

  // A phone's retracting address bar also fires resize. Do not jump back to
  // the start of a long section while someone is reading it.
  let viewportWidth = root.clientWidth;
  window.addEventListener("resize", () => {
    const widthChanged = viewportWidth !== root.clientWidth;
    viewportWidth = root.clientWidth;
    if (desktop.matches || widthChanged || !matchMedia("(pointer: coarse)").matches) realign();
  });
  window.addEventListener("orientationchange", realign);
  document.addEventListener("fullscreenchange", realign);
  desktop.addEventListener("change", realign);
  window.addEventListener("hashchange", () => goTo(pageFromHash(), true));
  window.addEventListener("pageshow", () => goTo(pageFromHash(), true));
  goTo(pageFromHash(), true);
}

if (typeof document !== "undefined" && document.body?.dataset.page === "home") setupSlides();
