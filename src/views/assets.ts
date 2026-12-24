export const CSS = `
:root {
  --bg: #f5f6f8; --panel: #fff; --text: #1f2933; --muted: #6b7280; --line: #e5e7eb;
  --primary: #0f766e; --primary-dark: #115e59; --danger: #b91c1c; --warn: #b45309; --ok: #15803d;
}
* { box-sizing: border-box; }
body {
  margin: 0; background: var(--bg); color: var(--text); font-size: 15px; line-height: 1.6;
  font-family: "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", system-ui, sans-serif;
}
a { color: var(--primary); text-decoration: none; }
a:hover { text-decoration: underline; }
.topbar { display: flex; align-items: center; gap: 1.5rem; background: #0b3b38; color: #fff; padding: 0 1.5rem; height: 56px; }
.brand { font-weight: 700; font-size: 1.1rem; color: #fff; white-space: nowrap; }
.nav { display: flex; gap: .25rem; flex: 1; overflow-x: auto; }
.nav a { color: #cde7e4; padding: .4rem .75rem; border-radius: 6px; white-space: nowrap; }
.nav a.active, .nav a:hover { background: rgba(255,255,255,.12); color: #fff; text-decoration: none; }
.who { display: flex; align-items: center; gap: .75rem; font-size: .9rem; white-space: nowrap; }
.who form { margin: 0; }
.container { max-width: 1200px; margin: 0 auto; padding: 1.5rem; }
.page-header { display: flex; align-items: center; justify-content: space-between; gap: 1rem; margin-bottom: 1rem; flex-wrap: wrap; }
.page-header h1 { margin: 0; font-size: 1.5rem; }
.actions { display: flex; gap: .5rem; flex-wrap: wrap; align-items: center; }
.actions form { margin: 0; }
.panel { background: var(--panel); border: 1px solid var(--line); border-radius: 10px; padding: 1.25rem; margin-bottom: 1.25rem; }
.panel h2 { margin: 0 0 .75rem; font-size: 1.1rem; }
.grid { display: grid; gap: 1rem; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); }
.grid-2 { display: grid; gap: 1.25rem; grid-template-columns: repeat(auto-fit, minmax(420px, 1fr)); }
.card { background: var(--panel); border: 1px solid var(--line); border-radius: 10px; padding: 1rem 1.25rem; }
.card .label { color: var(--muted); font-size: .85rem; }
.card .value { font-size: 1.5rem; font-weight: 700; margin-top: .25rem; }
.card .sub { color: var(--muted); font-size: .8rem; }
table { width: 100%; border-collapse: collapse; background: var(--panel); }
th, td { padding: .55rem .7rem; border-bottom: 1px solid var(--line); text-align: left; vertical-align: middle; }
th { background: #f9fafb; font-weight: 600; font-size: .85rem; color: #374151; white-space: nowrap; }
td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; }
tr.total td { font-weight: 700; background: #f9fafb; }
tr.warn td { background: #fff7ed; }
.table-wrap { overflow-x: auto; border: 1px solid var(--line); border-radius: 10px; }
.table-wrap table { border: 0; }
.btn, button { display: inline-block; border: 1px solid var(--line); background: #fff; color: var(--text); padding: .45rem .9rem;
  border-radius: 7px; cursor: pointer; font: inherit; font-size: .92rem; line-height: 1.3; }
.btn:hover, button:hover { background: #f3f4f6; text-decoration: none; }
.btn-primary, button.primary { background: var(--primary); border-color: var(--primary); color: #fff; }
.btn-primary:hover, button.primary:hover { background: var(--primary-dark); }
button.danger { color: var(--danger); border-color: #fecaca; }
button.danger:hover { background: #fef2f2; }
.btn-sm, button.sm { padding: .25rem .6rem; font-size: .85rem; }
form.inline { display: inline; }
.form-grid { display: grid; gap: .9rem 1.25rem; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); }
label { display: flex; flex-direction: column; gap: .3rem; font-size: .9rem; color: #374151; }
label.check { flex-direction: row; align-items: center; gap: .5rem; }
label .hint { color: var(--muted); font-size: .8rem; }
input, select, textarea { font: inherit; padding: .45rem .6rem; border: 1px solid #d1d5db; border-radius: 7px; background: #fff; width: 100%; }
input[type=checkbox] { width: auto; }
input:focus, select:focus, textarea:focus { outline: 2px solid #99f6e4; border-color: var(--primary); }
.full { grid-column: 1 / -1; }
.form-actions { margin-top: 1.1rem; display: flex; gap: .5rem; }
.search { display: flex; gap: .5rem; margin-bottom: 1rem; flex-wrap: wrap; }
.search input, .search select { width: auto; min-width: 220px; }
.flash { padding: .75rem 1rem; border-radius: 8px; margin-bottom: 1rem; }
.flash.ok { background: #ecfdf5; color: #065f46; border: 1px solid #a7f3d0; }
.flash.err { background: #fef2f2; color: #991b1b; border: 1px solid #fecaca; }
.badge { display: inline-block; padding: .1rem .55rem; border-radius: 999px; font-size: .8rem; background: #e5e7eb; }
.badge.draft { background: #fef3c7; color: #92400e; }
.badge.received, .badge.shipped { background: #d1fae5; color: #065f46; }
.badge.cancelled { background: #f3f4f6; color: #6b7280; text-decoration: line-through; }
.badge.paid { background: #dbeafe; color: #1e40af; }
.muted { color: var(--muted); }
.text-danger { color: var(--danger); }
.text-ok { color: var(--ok); }
.summary { margin-left: auto; width: 320px; max-width: 100%; }
.summary td { border: 0; padding: .3rem .7rem; }
.bar { height: 10px; background: #99f6e4; border-radius: 4px; }
.login-box { max-width: 380px; margin: 10vh auto; }
.login-box h1 { text-align: center; font-size: 1.4rem; }
.empty { text-align: center; color: var(--muted); padding: 2rem; }
@media print { .topbar, .actions, .no-print { display: none !important; } body { background: #fff; } .panel { border: 0; } }
`;

export const JS = `
(function () {
  function fmt(n) { return Math.round(n).toLocaleString("zh-TW"); }
  function recalc(form) {
    var subtotal = 0;
    form.querySelectorAll("tr.item-row").forEach(function (row) {
      var pid = row.querySelector("[name=product_id]").value;
      var qty = Number(row.querySelector("[name=qty]").value) || 0;
      var price = Number(row.querySelector("[name=unit_price]").value) || 0;
      var amount = pid ? qty * price : 0;
      row.querySelector(".amount").textContent = fmt(amount);
      subtotal += amount;
    });
    var tax = Math.round(subtotal * 0.05);
    var set = function (id, v) { var el = form.querySelector("#" + id); if (el) el.textContent = fmt(v); };
    set("subtotal", subtotal); set("tax", tax); set("total", subtotal + tax);
  }
  document.addEventListener("submit", function (e) {
    var msg = e.target.getAttribute("data-confirm");
    if (msg && !window.confirm(msg)) e.preventDefault();
  });
  document.addEventListener("change", function (e) {
    var el = e.target;
    var form = el.closest && el.closest("form.order-form");
    if (!form) return;
    if (el.name === "product_id") {
      var row = el.closest("tr");
      var opt = el.selectedOptions[0];
      if (opt && opt.dataset.price !== undefined) row.querySelector("[name=unit_price]").value = opt.dataset.price;
      var qty = row.querySelector("[name=qty]");
      if (el.value && !qty.value) qty.value = 1;
    }
    recalc(form);
  });
  document.addEventListener("input", function (e) {
    var form = e.target.closest && e.target.closest("form.order-form");
    if (form) recalc(form);
  });
  document.addEventListener("click", function (e) {
    if (e.target.closest && e.target.closest("[data-print]")) { window.print(); return; }
    var btn = e.target.closest && e.target.closest("[data-add-row]");
    if (!btn) return;
    e.preventDefault();
    var tbody = document.querySelector(btn.getAttribute("data-add-row"));
    var last = tbody.querySelector("tr:last-child");
    var clone = last.cloneNode(true);
    clone.querySelectorAll("input, select").forEach(function (i) { i.value = ""; });
    clone.querySelector(".amount").textContent = "0";
    tbody.appendChild(clone);
  });
  document.querySelectorAll("form.order-form").forEach(recalc);
})();
`;
