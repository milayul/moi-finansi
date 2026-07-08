// ===== Касса: учёт доходов и расходов, хранение в localStorage =====

const STORAGE_KEY = "kassa-transactions-v1";

const CATEGORIES = {
  expense: ["Продукты", "Транспорт", "Жильё", "Кафе", "Здоровье", "Развлечения", "Покупки", "Другое"],
  income: ["Зарплата", "Подработка", "Подарок", "Другое"],
};

const DONUT_COLORS = ["#c2452d", "#d97e36", "#3e7cb1", "#4e9b8f", "#8a5fbf", "#b8a23a", "#7a6a5c", "#5c6b7a"];

// ---- Состояние ----
let transactions = load();
let currentType = "expense";

function load() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch {
    return [];
  }
}

function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
}

// ---- Форматирование ----
const fmtMoney = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });

function money(n) {
  return fmtMoney.format(Math.round(n)) + " ₽";
}

function monthKey(dateStr) {
  return dateStr.slice(0, 7); // "2026-07"
}

function monthName(key, short = false) {
  const [y, m] = key.split("-");
  const d = new Date(Number(y), Number(m) - 1, 1);
  return d.toLocaleDateString("ru-RU", short ? { month: "short" } : { month: "long", year: "numeric" });
}

// ---- Элементы ----
const el = {
  period: document.getElementById("period-label"),
  balance: document.getElementById("balance"),
  monthIncome: document.getElementById("month-income"),
  monthExpense: document.getElementById("month-expense"),
  form: document.getElementById("entry-form"),
  amount: document.getElementById("amount"),
  category: document.getElementById("category"),
  date: document.getElementById("date"),
  note: document.getElementById("note"),
  submit: document.getElementById("submit-btn"),
  chartMonths: document.getElementById("chart-months"),
  donutWrap: document.getElementById("donut-wrap"),
  donutPeriod: document.getElementById("donut-period"),
  history: document.getElementById("history"),
  emptyState: document.getElementById("empty-state"),
  demoBtn: document.getElementById("demo-btn"),
  clearBtn: document.getElementById("clear-btn"),
};

// ---- Инициализация формы ----
const now = new Date();
const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
el.date.value = today;
el.period.textContent = monthName(monthKey(today));

function fillCategories() {
  el.category.innerHTML = CATEGORIES[currentType]
    .map((c) => `<option value="${c}">${c}</option>`)
    .join("");
}
fillCategories();

document.querySelectorAll(".type-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    currentType = btn.dataset.type;
    document.querySelectorAll(".type-btn").forEach((b) => b.classList.toggle("is-active", b === btn));
    el.submit.textContent = currentType === "income" ? "Добавить доход" : "Добавить расход";
    el.submit.classList.toggle("income-mode", currentType === "income");
    fillCategories();
  });
});

el.form.addEventListener("submit", (e) => {
  e.preventDefault();
  const amount = parseFloat(el.amount.value);
  if (!amount || amount <= 0) return;
  transactions.push({
    id: Date.now() + Math.random().toString(36).slice(2, 7),
    type: currentType,
    amount,
    category: el.category.value,
    date: el.date.value,
    note: el.note.value.trim(),
  });
  save();
  el.amount.value = "";
  el.note.value = "";
  el.amount.focus();
  render();
});

el.demoBtn.addEventListener("click", () => {
  transactions = makeDemoData();
  save();
  render();
});

el.clearBtn.addEventListener("click", () => {
  if (!confirm("Удалить все операции? Действие необратимо.")) return;
  transactions = [];
  save();
  render();
});

el.history.addEventListener("click", (e) => {
  const btn = e.target.closest(".row-delete");
  if (!btn) return;
  transactions = transactions.filter((t) => t.id !== btn.dataset.id);
  save();
  render();
});

// ---- Отрисовка ----
function render() {
  const nowKey = monthKey(today);
  const balance = transactions.reduce((s, t) => s + (t.type === "income" ? t.amount : -t.amount), 0);
  const monthTx = transactions.filter((t) => monthKey(t.date) === nowKey);
  const mIn = monthTx.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
  const mOut = monthTx.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);

  el.balance.textContent = money(balance);
  el.balance.classList.toggle("negative", balance < 0);
  el.monthIncome.textContent = "+" + money(mIn);
  el.monthExpense.textContent = "−" + money(mOut);

  renderMonthChart();
  renderDonut(monthTx, nowKey);
  renderHistory();
}

// Зеркальный график: доходы вверх, расходы вниз от нулевой линии
function renderMonthChart() {
  const keys = [];
  const d = new Date();
  for (let i = 5; i >= 0; i--) {
    const dt = new Date(d.getFullYear(), d.getMonth() - i, 1);
    keys.push(`${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`);
  }

  const data = keys.map((k) => {
    const tx = transactions.filter((t) => monthKey(t.date) === k);
    return {
      key: k,
      inSum: tx.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0),
      outSum: tx.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0),
    };
  });

  const max = Math.max(1, ...data.flatMap((m) => [m.inSum, m.outSum]));
  const W = 560, H = 230, zero = 115, barH = 82, colW = W / 6, barW = 30;

  let svg = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Доходы и расходы по месяцам">`;

  data.forEach((m, i) => {
    const cx = colW * i + colW / 2;
    const hIn = (m.inSum / max) * barH;
    const hOut = (m.outSum / max) * barH;
    if (m.inSum > 0) {
      svg += `<rect class="bar-in" x="${cx - barW - 2}" y="${zero - hIn}" width="${barW}" height="${Math.max(hIn, 2)}" rx="3"><title>Доход: ${money(m.inSum)}</title></rect>`;
      svg += `<text class="bar-value v-in" x="${cx - barW / 2 - 2}" y="${zero - hIn - 5}" text-anchor="middle">${compact(m.inSum)}</text>`;
    }
    if (m.outSum > 0) {
      svg += `<rect class="bar-out" x="${cx + 2}" y="${zero}" width="${barW}" height="${Math.max(hOut, 2)}" rx="3"><title>Расход: ${money(m.outSum)}</title></rect>`;
      svg += `<text class="bar-value v-out" x="${cx + barW / 2 + 2}" y="${zero + hOut + 13}" text-anchor="middle">${compact(m.outSum)}</text>`;
    }
    svg += `<text class="bar-label" x="${cx}" y="${H - 6}" text-anchor="middle">${monthName(m.key, true).replace(".", "")}</text>`;
  });

  svg += `<line class="bar-zero" x1="0" y1="${zero}" x2="${W}" y2="${zero}"/>`;
  svg += `</svg>`;
  el.chartMonths.innerHTML = svg;
}

function compact(n) {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1).replace(".", ",") + " млн";
  if (n >= 10_000) return Math.round(n / 1000) + " тыс";
  return fmtMoney.format(Math.round(n));
}

// Донат: расходы текущего месяца по категориям
function renderDonut(monthTx, nowKey) {
  el.donutPeriod.textContent = "— " + monthName(nowKey);
  const spend = monthTx.filter((t) => t.type === "expense");

  if (spend.length === 0) {
    el.donutWrap.innerHTML = `<div class="donut-empty">Пока нет расходов за этот месяц</div>`;
    return;
  }

  const byCat = {};
  spend.forEach((t) => { byCat[t.category] = (byCat[t.category] || 0) + t.amount; });
  const items = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  const total = items.reduce((s, [, v]) => s + v, 0);

  const R = 60, C = 2 * Math.PI * R;
  let offset = 0;
  let circles = "";
  let legend = "";

  items.forEach(([cat, sum], i) => {
    const frac = sum / total;
    const color = DONUT_COLORS[i % DONUT_COLORS.length];
    circles += `<circle r="${R}" cx="75" cy="75" fill="none" stroke="${color}" stroke-width="26"
      stroke-dasharray="${frac * C} ${C}" stroke-dashoffset="${-offset * C}"
      transform="rotate(-90 75 75)"><title>${cat}: ${money(sum)}</title></circle>`;
    offset += frac;
    legend += `<li>
      <span class="legend-dot" style="background:${color}"></span>
      <span class="legend-name">${cat}</span>
      <span class="legend-sum">${money(sum)}</span>
      <span class="legend-pct">${Math.round(frac * 100)}%</span>
    </li>`;
  });

  el.donutWrap.innerHTML = `
    <svg viewBox="0 0 150 150" width="150" height="150" role="img" aria-label="Расходы по категориям">${circles}</svg>
    <ul class="donut-legend">${legend}</ul>`;
}

function renderHistory() {
  const sorted = [...transactions].sort((a, b) => b.date.localeCompare(a.date) || String(b.id).localeCompare(String(a.id)));
  const recent = sorted.slice(0, 50);

  el.emptyState.hidden = transactions.length > 0;
  el.clearBtn.hidden = transactions.length === 0;

  el.history.innerHTML = recent
    .map((t) => {
      const sign = t.type === "income" ? "+" : "−";
      const cls = t.type === "income" ? "in" : "out";
      const [y, m, dd] = t.date.split("-");
      return `<div class="history-row">
        <span class="row-date">${dd}.${m}.${y.slice(2)}</span>
        <span class="row-cat">${t.category}${t.note ? `<span class="row-note">${escapeHtml(t.note)}</span>` : ""}</span>
        <span class="row-sum ${cls}">${sign}${money(t.amount)}</span>
        <button type="button" class="row-delete" data-id="${t.id}" aria-label="Удалить операцию">✕</button>
      </div>`;
    })
    .join("");
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// ---- Демо-данные: 6 месяцев правдоподобной истории ----
function makeDemoData() {
  const out = [];
  const now = new Date();
  const rnd = (min, max) => Math.round(min + Math.random() * (max - min));

  for (let i = 5; i >= 0; i--) {
    const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const y = dt.getFullYear(), m = dt.getMonth();
    const pad = (n) => String(n).padStart(2, "0");
    const day = (d) => `${y}-${pad(m + 1)}-${pad(d)}`;

    out.push({ id: `demo-${i}-salary`, type: "income", amount: rnd(85000, 95000), category: "Зарплата", date: day(5), note: "" });
    if (Math.random() > 0.5) out.push({ id: `demo-${i}-side`, type: "income", amount: rnd(8000, 20000), category: "Подработка", date: day(rnd(12, 25)), note: "" });

    out.push({ id: `demo-${i}-rent`, type: "expense", amount: 35000, category: "Жильё", date: day(3), note: "аренда" });
    out.push({ id: `demo-${i}-food1`, type: "expense", amount: rnd(9000, 14000), category: "Продукты", date: day(rnd(6, 12)), note: "" });
    out.push({ id: `demo-${i}-food2`, type: "expense", amount: rnd(8000, 13000), category: "Продукты", date: day(rnd(15, 27)), note: "" });
    out.push({ id: `demo-${i}-transport`, type: "expense", amount: rnd(2500, 4500), category: "Транспорт", date: day(rnd(8, 20)), note: "" });
    out.push({ id: `demo-${i}-cafe`, type: "expense", amount: rnd(3000, 8000), category: "Кафе", date: day(rnd(10, 26)), note: "" });
    if (Math.random() > 0.4) out.push({ id: `demo-${i}-fun`, type: "expense", amount: rnd(2000, 7000), category: "Развлечения", date: day(rnd(14, 27)), note: "" });
    if (Math.random() > 0.6) out.push({ id: `demo-${i}-health`, type: "expense", amount: rnd(1500, 6000), category: "Здоровье", date: day(rnd(5, 25)), note: "" });
  }
  return out;
}

render();
