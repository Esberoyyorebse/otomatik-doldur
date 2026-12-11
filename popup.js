const $ = (id) => document.getElementById(id);
let tabId;

async function send(msg) {
  try {
    return await chrome.tabs.sendMessage(tabId, msg);
  } catch (e) {
    $("status").textContent = "Sayfayı yenileyip tekrar deneyin.";
    return null;
  }
}

function render(s) {
  if (!s) return;
  $("settle").value = s.settle;
  $("delay").value = s.delay;
  $("clear").checked = s.clear;
  $("click").checked = s.click;
  $("btnText").value = s.btnText;
  $("srcInfo").textContent = s.src || "otomatik";
  $("dstInfo").textContent = s.dst || "otomatik";
  $("btnInfo").textContent = s.btn || "otomatik";
  $("toggle").textContent = s.running ? "Durdur" : "Başlat";
  $("toggle").className = s.running ? "off" : "on";
  $("status").textContent = s.running ? "Çalışıyor ✔" : "Durdu";
}

const values = () => ({
  settle: Math.max(0, parseInt($("settle").value) || 0),
  delay: Math.max(0, parseInt($("delay").value) || 0),
  clear: $("clear").checked,
  click: $("click").checked,
  btnText: $("btnText").value.trim() || "tamam|ok",
});

(async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  tabId = tab.id;
  render(await send({ type: "set", values: {} }));

  ["settle", "delay", "clear", "click", "btnText"].forEach((id) => {
    $(id).onchange = async () => render(await send({ type: "set", values: values() }));
  });

  $("toggle").onclick = async () => {
    const s = await send({ type: "set", values: values() });
    if (!s) return;
    render(await send({ type: s.running ? "stop" : "start" }));
  };

  for (const [id, kind] of [["pickSrc", "src"], ["pickDst", "dst"], ["pickBtn", "btn"]]) {
    $(id).onclick = () => {
      send({ type: "pick", kind });
      window.close(); // seçim sayfada yapılır
    };
  }
  $("reset").onclick = async () => render(await send({ type: "reset" }));
})();
