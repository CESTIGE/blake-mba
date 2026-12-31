(function () {
  "use strict";

  const PRODUCTION_HOSTS = new Set(["blake.mba", "www.blake.mba"]);
  const isProduction = (() => {
    try {
      return PRODUCTION_HOSTS.has(window.location.hostname);
    } catch {
      return false;
    }
  })();

  const GTM_ID = "GTM-KLVS6KVH";
  const STORAGE_KEY = "blake_analytics_consent_v1";
  const ENTRY_KEY = "blake_entry_v1";
  const GRANTED = "granted";
  const DENIED = "denied";
  const EVENT_NAME_PATTERN = /^[a-z][a-z0-9_]{0,39}$/;
  const ALLOWED_EVENT_PARAMETERS = new Set([
    "content_type",
    "item_id",
    "link_text",
    "form_name",
    "inquiry_type",
    "lead_source",
    "click_url",
    "file_name",
    "course_name",
    "method",
  ]);
  const MAX_PARAMETER_LENGTH = 100;

  window.dataLayer = window.dataLayer || [];
  window.gtag =
    (isProduction && window.gtag) ||
    function () {
      if (isProduction) window.dataLayer.push(arguments);
    };

  function readChoice() {
    try {
      const choice = window.localStorage.getItem(STORAGE_KEY);
      return choice === GRANTED || choice === DENIED ? choice : null;
    } catch {
      return null;
    }
  }

  const currentChoice = readChoice();
  if (isProduction) {
    const initialAnalyticsConsent = currentChoice === DENIED ? DENIED : GRANTED;
    window.gtag("consent", "default", {
      ad_storage: DENIED,
      analytics_storage: initialAnalyticsConsent,
      ad_user_data: DENIED,
      ad_personalization: DENIED,
      wait_for_update: 500,
    });
    window.gtag("set", "ads_data_redaction", true);

    if (currentChoice === DENIED) {
      window.gtag("consent", "update", { analytics_storage: DENIED });
    } else if (currentChoice === GRANTED) {
      window.gtag("consent", "update", { analytics_storage: GRANTED });
    }

    const gtmScript = document.createElement("script");
    gtmScript.async = true;
    gtmScript.dataset.blakeGtm = GTM_ID;
    gtmScript.src = `https://www.googletagmanager.com/gtm.js?id=${GTM_ID}`;
    window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
    document.head.appendChild(gtmScript);
  }

  function sanitizeParameters(parameters) {
    return Object.fromEntries(
      Object.entries(parameters || {}).flatMap(([key, value]) => {
        if (!ALLOWED_EVENT_PARAMETERS.has(key)) return [];
        if (typeof value === "number" && Number.isFinite(value)) {
          return [[key, value]];
        }
        if (typeof value !== "string") return [];
        const normalizedValue = value.trim().slice(0, MAX_PARAMETER_LENGTH);
        return normalizedValue ? [[key, normalizedValue]] : [];
      }),
    );
  }

  function trackEvent(name, parameters) {
    if (!isProduction) return;
    if (currentChoice === DENIED || readChoice() === DENIED || !EVENT_NAME_PATTERN.test(name)) return;
    window.dataLayer.push({
      event: name,
      ...sanitizeParameters(parameters),
    });
  }

  function referrerDomain() {
    if (!document.referrer) return "direct";
    try {
      const { hostname } = new URL(document.referrer);
      const site = (host) => host.replace(/^www\./, "");
      return hostname && site(hostname) !== site(window.location.hostname)
        ? hostname
        : "direct";
    } catch {
      return "direct";
    }
  }

  function rememberEntry() {
    if (currentChoice === DENIED) return;
    try {
      if (window.sessionStorage.getItem(ENTRY_KEY) !== null) return;
      const { pathname, searchParams } = new URL(window.location.href);
      // Keep only the route and campaign labels, never a full URL or form data.
      if (/@|%40/i.test(pathname)) return;
      const campaignLabel = (key) => {
        const value = searchParams.get(key)?.trim() || "";
        return /[@｜\r\n]|%40|^(?:\+?886|0)9\d{8}$/i.test(value) ? "" : value;
      };
      window.sessionStorage.setItem(ENTRY_KEY, JSON.stringify({
        pathname,
        referrer: referrerDomain(),
        utm_source: campaignLabel("utm_source"),
        utm_medium: campaignLabel("utm_medium"),
        utm_campaign: campaignLabel("utm_campaign"),
      }));
    } catch {
      // Storage may be unavailable in private browsing.
    }
  }

  function entrySuffix() {
    if (currentChoice === DENIED || readChoice() === DENIED) return "";
    try {
      const entry = JSON.parse(window.sessionStorage.getItem(ENTRY_KEY));
      if (!entry?.pathname) return "";
      const source = entry.utm_source
        ? [entry.utm_source, entry.utm_medium].filter(Boolean).join("/")
        : entry.referrer || "direct";
      return `｜進站 ${entry.pathname}｜${source}`;
    } catch {
      return "";
    }
  }

  rememberEntry();
  window.blakeAnalytics = { trackEvent, entrySuffix };

  function bindClickTracking() {
    document.addEventListener("click", (event) => {
      const cta = event.target.closest(
        "a.button, a.btn, button.button, [data-inquiry-type], [data-print-page], a[download]",
      );
      const target = cta || event.target.closest("a[href]");
      if (!target) return;

      const href = target.getAttribute("href") || "";
      let url;
      try {
        if (href) url = new URL(href, window.location.href);
      } catch {
        return;
      }
      const internal = url?.origin === window.location.origin;
      const isWeb = url && /^https?:$/.test(url.protocol);
      const isPdf = isWeb && url.pathname.endsWith(".pdf");
      let contentType = "cta";
      let destination = url && (internal ? url.pathname : url.hostname + url.pathname);

      if (url?.protocol === "mailto:") {
        if (!cta) contentType = "email";
        destination = "mailto";
      } else if (!cta && !isPdf) {
        if (internal && ["/contact/", "/speaking/"].includes(url.pathname)) {
          contentType = "inquiry_link";
        } else if (isWeb && /(^|\.)(facebook\.com|instagram\.com|threads\.(com|net)|linkedin\.com)$/.test(url.hostname)) {
          contentType = "social";
          destination = url.hostname;
        } else {
          return;
        }
      }

      const label = (target.textContent || "")
        .replace(/\S+@\S+/g, "Email")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 80);
      if (isPdf) {
        trackEvent("file_download", {
          content_type: "pdf",
          file_name: href.split("/").pop()?.split("?")[0] || "document.pdf",
          link_text: label || "下載 PDF",
        });
      }

      trackEvent("select_content", {
        content_type: contentType,
        item_id: destination || label || "unlabeled_cta",
        link_text: label || undefined,
      });
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bindClickTracking, { once: true });
  } else {
    bindClickTracking();
  }
})();
