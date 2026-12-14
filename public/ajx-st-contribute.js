/* ajx-st-contribute v1 — automatic contribution of exports to ScentThesaurus (canonical copy:
 * AjinoverseStudio lib/st-connect/ajx-st-contribute.js; each producing application ships its own copy).
 * <script src="/ajx-st-contribute.js" data-app="ra-heritage" data-files="\.ra\.json$"></script>
 * Every file the application downloads whose name matches data-files is delivered to https://mp6.org/st/api/contribute,
 * once the person has said yes on this device (asked once, at the first eligible download; revocable at any time from
 * the small "ScentThesaurus" chip). Undelivered files wait in a local outbox and are retried. The device keeps a
 * withdrawal receipt; "Withdraw" asks ScentThesaurus to tombstone everything this device contributed.
 * Nothing is sent without that consent; downloads themselves are never blocked or changed. */
(function () {
  "use strict";
  var me = document.currentScript, APP = me && me.getAttribute("data-app"), RX = new RegExp(me && me.getAttribute("data-files") || "$^", "i");
  var ST = (me && me.getAttribute("data-st")) || "https://mp6.org", KEY = "ajx-st-contribute@1", OUT = "ajx-st-outbox@1", MAXQ = 20;
  if (!APP) return;
  function load(k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } }
  function store(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ("0" + b.toString(16)).slice(-2); }).join(""); }
  function rnd() { var a = new Uint8Array(32); crypto.getRandomValues(a); return hex(a.buffer); }
  function sha(s) { return crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)).then(hex); }
  function b64(u8) { var s = "", i, c = 0x8000; for (i = 0; i < u8.length; i += c) s += String.fromCharCode.apply(null, u8.subarray(i, i + c)); return btoa(s); }
  var st = load(KEY, null); // { on: true|false, receipt, since, sent, last }
  function save() { store(KEY, st); paint(); }

  // ---- delivery and local outbox
  function post(path, body) { return fetch(ST + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), credentials: "omit", keepalive: body.files ? false : true }); }
  function deliver(entry) {
    return sha(st.receipt).then(function (h) {
      return post("/st/api/contribute", { app: APP, consent: "device-recurring-v1", receipt_hash: h, files: [entry] });
    }).then(function (r) {
      if (r.status === 429 || r.status >= 500) throw new Error("retry");
      return r.json().catch(function () { return {}; }).then(function (j) { st.sent = (st.sent || 0) + ((j.items || []).filter(function (i) { return i.outcome === "created"; }).length); st.last = { at: new Date().toISOString(), status: r.status, items: j.items, refused: j.refused }; save(); });
    });
  }
  function flush() {
    if (!st || !st.on) return;
    var q = load(OUT, []); if (!q.length) return;
    var e = q[0];
    deliver(e).then(function () { var q2 = load(OUT, []); q2.shift(); store(OUT, q2); paint(); if (q2.length) setTimeout(flush, 500); },
                function () { setTimeout(flush, 60000); });
  }
  function enqueue(name, blob, explicit) {
    if ((!explicit && !RX.test(name)) || blob.size > 1000000) return;
    blob.arrayBuffer().then(function (ab) {
      var q = load(OUT, []); q.push({ name: name, b64: b64(new Uint8Array(ab)) }); while (q.length > MAXQ) q.shift(); store(OUT, q);
      if (!st) ask(); else if (st.on) flush();
      paint();
    });
  }

  // ---- watch every download the application makes (Blob URLs created by the app, then an <a download> click)
  var blobs = {}, create = URL.createObjectURL;
  URL.createObjectURL = function (o) { var u = create.apply(URL, arguments); if (o instanceof Blob) { blobs[u] = o; setTimeout(function () { delete blobs[u]; }, 120000); } return u; };
  function seen(a) { try { if (a && a.hasAttribute && a.hasAttribute("download") && blobs[a.href]) enqueue(a.getAttribute("download") || "export", blobs[a.href]); } catch (e) {} }
  var click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { if (!this.isConnected) seen(this); return click.apply(this, arguments); };
  document.addEventListener("click", function (ev) { var a = ev.target && ev.target.closest && ev.target.closest("a[download]"); if (a) seen(a); }, true);

  // ---- consent chip (asked once, at the first eligible download)
  var chip;
  function el(t, a, x) { var e = document.createElement(t); for (var k in a) e.setAttribute(k, a[k]); if (x) e.textContent = x; return e; }
  function ask() {
    if (document.getElementById("ajx-st-ask")) return;
    var b = el("div", { id: "ajx-st-ask", role: "dialog", "aria-label": "Contribute to ScentThesaurus", "data-test": "st-ask",
      style: "position:fixed;right:12px;bottom:12px;max-width:360px;z-index:2147483647;background:#fff;color:#1d1d1f;border:1px solid #c9c6bd;border-radius:8px;padding:12px 14px;font:13px/1.45 system-ui,sans-serif;box-shadow:0 4px 18px rgba(0,0,0,.15)" });
    b.appendChild(el("b", {}, "Contribute your exports to ScentThesaurus?"));
    b.appendChild(el("p", { style: "margin:6px 0" }, "From now on, each file you download here is also sent automatically to ScentThesaurus, Ajinomatrix's research knowledge base, for internal research only (no publication, no commercial use), labelled as an anonymous contribution from this device. You can stop and withdraw everything at any time from the ScentThesaurus chip."));
    var y = el("button", { type: "button", "data-test": "st-yes", style: "margin-right:8px" }, "Yes, contribute automatically"), n = el("button", { type: "button", "data-test": "st-no" }, "No thanks");
    y.onclick = function () { st = { on: true, receipt: rnd(), since: new Date().toISOString(), sent: 0 }; save(); b.remove(); flush(); };
    n.onclick = function () { st = { on: false, receipt: rnd(), since: new Date().toISOString(), sent: 0 }; store(OUT, []); save(); b.remove(); };
    b.appendChild(y); b.appendChild(n); document.body.appendChild(b);
  }
  function paint() {
    if (!st || !document.body) return;
    if (!chip) {
      chip = el("details", { id: "ajx-st-chip", "data-test": "st-chip", style: "position:fixed;left:10px;bottom:10px;z-index:2147483646;background:#20302a;color:#f4f1e8;border-radius:14px;padding:3px 10px;font:12px/1.4 system-ui,sans-serif;max-width:340px" });
      document.body.appendChild(chip);
    }
    var q = load(OUT, []).length;
    chip.innerHTML = "";
    chip.appendChild(el("summary", { style: "cursor:pointer" }, "ScentThesaurus: " + (st.on ? "contributing" + (q ? " (" + q + " waiting)" : "") : "off")));
    var p = el("div", { style: "padding:6px 0" });
    p.appendChild(el("p", { style: "margin:0 0 6px" }, st.on ? "Your downloads from this application are sent automatically (" + (st.sent || 0) + " new record(s) so far)." : "Automatic contribution is off on this device."));
    var t = el("button", { type: "button", "data-test": "st-toggle" }, st.on ? "Stop contributing" : "Contribute automatically");
    t.onclick = function () { st.on = !st.on; if (!st.on) store(OUT, []); save(); if (st.on) flush(); };
    var w = el("button", { type: "button", "data-test": "st-withdraw", style: "margin-left:6px" }, "Withdraw my contributions");
    w.onclick = function () {
      post("/st/api/contribute/withdraw", { receipt: st.receipt }).then(function (r) { return r.json(); }).then(function (j) {
        st.receipt = rnd(); st.sent = 0; st.on = false; store(OUT, []); save(); alert("ScentThesaurus: " + (j.withdrawn || 0) + " contribution(s) withdrawn; automatic contribution is now off.");
      }, function () { alert("ScentThesaurus could not be reached; nothing was withdrawn. Try again later."); });
    };
    p.appendChild(t); p.appendChild(w); chip.appendChild(p);
  }
  function boot() { paint(); flush(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
  window.ajxContribute = { file: function (name, textOrBytes) { enqueue(name, new Blob([textOrBytes]), true); } };
})();
