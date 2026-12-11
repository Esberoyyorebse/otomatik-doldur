(() => {
  if (window.__otoDoldur2) return;
  window.__otoDoldur2 = true;

  const KEY = "oto2:" + location.host;
  const DEF = {
    src: "", dst: "", btn: "",      // boş = otomatik bul
    delay: 0,                        // harf arası bekleme (ms), 0 = anında
    settle: 600,                     // yazı bu kadar ms değişmezse "bitti" say
    clear: true,
    click: true,
    btnText: "tamam|ok",
    running: false,
  };
  let cfg = { ...DEF };
  let timer = null;
  let busy = false;
  let seen = "", seenAt = 0, done = "";
  let chip = null;
  const changed = new WeakMap(); // eleman -> { t, at }

  const load = () =>
    new Promise((res) =>
      chrome.storage.local.get(KEY, (r) => {
        if (r[KEY]) cfg = { ...DEF, ...r[KEY] };
        res();
      })
    );
  const save = () => chrome.storage.local.set({ [KEY]: cfg });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const clean = (t) => (t || "").replace(/ /g, " ").replace(/\s+/g, " ").trim();
  const q = (sel) => {
    try {
      return sel ? document.querySelector(sel) : null;
    } catch {
      return null;
    }
  };

  function visible(el) {
    if (!el || !el.isConnected) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const s = getComputedStyle(el);
    return s.visibility !== "hidden" && s.display !== "none" && parseFloat(s.opacity) > 0.05;
  }

  // ---------- Tamam düğmesi ----------
  function btnRegex() {
    try {
      return new RegExp("^\\s*(" + cfg.btnText + ")\\s*[.!]?\\s*$", "i");
    } catch {
      return /^\s*(tamam|ok)\s*$/i;
    }
  }

  function findButton() {
    const m = q(cfg.btn);
    if (m) return m;
    const re = btnRegex();
    const els = document.querySelectorAll(
      "button, input[type=button], input[type=submit], [role=button], a, [class*=btn], [class*=button]"
    );
    for (const el of els) {
      const t = clean(el.tagName === "INPUT" ? el.value : el.innerText || el.textContent);
      if (t && re.test(t) && visible(el)) return el;
    }
    return null;
  }

  // ---------- Yazılacak kutu ----------
  const TEXT_TYPES = ["text", "password", "tel", "number", "search", "email", "url", ""];
  function isField(el) {
    if (!el || el.disabled || el.readOnly) return false;
    if (el.tagName === "TEXTAREA") return true;
    if (el.tagName === "INPUT") return TEXT_TYPES.includes((el.getAttribute("type") || "").toLowerCase());
    return el.isContentEditable;
  }

  function findField(btn) {
    const m = q(cfg.dst);
    if (m) return m;
    const fields = [...document.querySelectorAll("input, textarea, [contenteditable='']")]
      .concat([...document.querySelectorAll("[contenteditable=true]")])
      .filter((el) => isField(el) && visible(el));
    if (!fields.length) return null;
    const pickFrom = (list) => (list.includes(document.activeElement) ? document.activeElement : list[0]);
    if (btn) {
      // Tamam düğmesine en yakın kutuyu seç
      let node = btn.parentElement;
      while (node) {
        const inside = fields.filter((f) => node.contains(f));
        if (inside.length) return pickFrom(inside);
        node = node.parentElement;
      }
    }
    return pickFrom(fields);
  }

  // ---------- Ekrandaki yazı ----------
  const SKIP = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "INPUT", "TEXTAREA", "BUTTON", "SELECT", "OPTION", "SVG", "HEAD", "TITLE", "META", "LINK"]);

  function ownText(el) {
    let t = "";
    for (const n of el.childNodes) if (n.nodeType === 3) t += n.nodeValue;
    t = clean(t);
    if (t) return t;
    // Her harf ayrı etikette ise: <span>a</span><span>b</span>
    const kids = el.children;
    if (
      kids.length >= 2 &&
      kids.length <= 60 &&
      [...kids].every((k) => k.children.length === 0 && clean(k.textContent).length <= 2)
    )
      return clean(el.textContent);
    return "";
  }

  const stripLabel = (t) =>
    t.replace(/^\s*(şifre|sifre|parola|password|kod|code|kelime|word)\s*[:：=-]\s*/i, "");

  function readSource(btnRe) {
    const m = q(cfg.src);
    if (m) return stripLabel(clean("value" in m && m.tagName !== "LI" ? m.value : m.innerText || m.textContent));

    const now = Date.now();
    const cands = [];
    for (const el of document.body.querySelectorAll("*")) {
      if (SKIP.has(el.tagName.toUpperCase()) || el.isContentEditable) continue;
      const t = ownText(el);
      if (!t || t.length > 60 || btnRe.test(t)) continue;
      if (el.closest("button, [role=button], label, #__oto_chip")) continue;
      if (!visible(el)) continue;
      const prev = changed.get(el);
      if (!prev) changed.set(el, { t, at: 0 });
      else if (prev.t !== t) changed.set(el, { t, at: now });
      cands.push({
        t,
        size: parseFloat(getComputedStyle(el).fontSize) || 0,
        fresh: now - (changed.get(el).at || 0) < 60000,
      });
    }
    if (!cands.length) return "";
    // Yakın zamanda değişen yazılar öncelikli, sonra en büyük font, sonra en uzun yazı
    cands.sort((a, b) => b.fresh - a.fresh || b.size - a.size || b.t.length - a.t.length);
    return stripLabel(cands[0].t);
  }

  // ---------- Yazma ve tıklama ----------
  const getVal = (el) => (el.isContentEditable ? el.textContent : el.value);

  function setValue(el, v) {
    if (el.isContentEditable) {
      el.textContent = v;
    } else {
      const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, "value").set.call(el, v);
    }
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }

  const keyEv = (el, type, ch) =>
    el.dispatchEvent(new KeyboardEvent(type, { key: ch, bubbles: true, cancelable: true, composed: true }));

  async function typeInto(el, text) {
    el.focus();
    if (!cfg.delay) {
      setValue(el, (cfg.clear ? "" : getVal(el)) + text);
    } else {
      if (cfg.clear) setValue(el, "");
      for (const ch of text) {
        keyEv(el, "keydown", ch);
        keyEv(el, "keypress", ch);
        setValue(el, getVal(el) + ch);
        keyEv(el, "keyup", ch);
        await sleep(cfg.delay);
      }
    }
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function clickEl(el) {
    const r = el.getBoundingClientRect();
    const o = { bubbles: true, cancelable: true, view: window, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
    for (const t of ["pointerdown", "mousedown", "pointerup", "mouseup"]) el.dispatchEvent(new MouseEvent(t, o));
    el.click();
  }

  async function press(btn, field) {
    if (btn) {
      for (let i = 0; i < 10 && btn.disabled; i++) await sleep(100);
      clickEl(btn);
    } else if (field) {
      for (const t of ["keydown", "keypress", "keyup"]) keyEv(field, t, "Enter");
    }
  }

  // ---------- Ana döngü ----------
  async function step() {
    if (!cfg.running || busy) return;
    busy = true;
    try {
      const text = readSource(btnRegex());
      showChip(text);
      const now = Date.now();
      if (text !== seen) {
        seen = text;
        seenAt = now;
        return;
      }
      if (!text || text === done || now - seenAt < cfg.settle) return;
      const btn = findButton();
      const field = findField(btn);
      if (!field) return;
      done = text;
      await typeInto(field, text);
      if (cfg.click) {
        await sleep(150);
        await press(btn || findButton(), field);
      }
    } finally {
      busy = false;
    }
  }

  function showChip(text) {
    if (!chip) {
      chip = document.createElement("div");
      chip.id = "__oto_chip";
      chip.style.cssText =
        "position:fixed;left:8px;bottom:8px;z-index:2147483647;background:#222;color:#fff;font:12px/1.3 system-ui,sans-serif;padding:4px 8px;border-radius:6px;opacity:.85;pointer-events:none;max-width:60vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap";
      document.documentElement.appendChild(chip);
    }
    chip.textContent = "Otomatik doldur ▸ " + (text || "yazı bulunamadı");
  }
  const hideChip = () => {
    if (chip) chip.remove();
    chip = null;
  };

  function start() {
    stop(false);
    cfg.running = true;
    seen = done = "";
    seenAt = 0;
    save();
    timer = setInterval(step, 400);
  }
  function stop(persist = true) {
    cfg.running = false;
    if (persist) save();
    clearInterval(timer);
    timer = null;
    hideChip();
  }

  // ---------- Elle seçim (isteğe bağlı) ----------
  const TIPS = {
    src: "Okunacak yazıya tıklayın (Esc: iptal)",
    dst: "Yazılacak kutuya tıklayın (Esc: iptal)",
    btn: "Tamam düğmesine tıklayın (Esc: iptal)",
  };

  function cssPath(el) {
    if (el.id) return "#" + CSS.escape(el.id);
    const parts = [];
    while (el && el.nodeType === 1 && el !== document.documentElement) {
      if (el.id) {
        parts.unshift("#" + CSS.escape(el.id));
        break;
      }
      let part = el.tagName.toLowerCase();
      const sibs = Array.from(el.parentNode.children).filter((c) => c.tagName === el.tagName);
      if (sibs.length > 1) part += `:nth-of-type(${sibs.indexOf(el) + 1})`;
      parts.unshift(part);
      el = el.parentNode;
    }
    return parts.join(" > ");
  }

  function pick(kind) {
    return new Promise((resolve) => {
      const box = document.createElement("div");
      box.style.cssText =
        "position:fixed;z-index:2147483647;pointer-events:none;border:2px solid #e8590c;background:rgba(232,89,12,.15);";
      const tip = document.createElement("div");
      tip.textContent = TIPS[kind];
      tip.style.cssText =
        "position:fixed;z-index:2147483647;top:8px;left:50%;transform:translateX(-50%);background:#222;color:#fff;padding:6px 12px;border-radius:6px;font:14px sans-serif;pointer-events:none;";
      document.documentElement.append(box, tip);
      const move = (e) => {
        const r = e.target.getBoundingClientRect();
        Object.assign(box.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" });
      };
      const finish = (val) => {
        document.removeEventListener("mousemove", move, true);
        document.removeEventListener("click", click, true);
        document.removeEventListener("keydown", key, true);
        box.remove();
        tip.remove();
        resolve(val);
      };
      const click = (e) => {
        e.preventDefault();
        e.stopPropagation();
        finish(cssPath(e.target));
      };
      const key = (e) => {
        if (e.key === "Escape") finish(null);
      };
      document.addEventListener("mousemove", move, true);
      document.addEventListener("click", click, true);
      document.addEventListener("keydown", key, true);
    });
  }

  // ---------- Popup ile haberleşme ----------
  chrome.runtime.onMessage.addListener((msg, _s, reply) => {
    (async () => {
      if (msg.type === "pick") {
        const sel = await pick(msg.kind);
        if (sel) {
          cfg[msg.kind] = sel;
          save();
        }
      } else if (msg.type === "set") {
        Object.assign(cfg, msg.values);
        save();
      } else if (msg.type === "reset") {
        cfg.src = cfg.dst = cfg.btn = "";
        save();
      } else if (msg.type === "start") start();
      else if (msg.type === "stop") stop();
      reply({ ...cfg });
    })();
    return true;
  });

  load().then(() => {
    if (cfg.running) start();
  });
})();
