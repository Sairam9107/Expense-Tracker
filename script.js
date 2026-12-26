const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const pad = (n) => String(n).padStart(2, "0");
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const money = (n) => "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
const round = (n) => Math.round(n * 100) / 100;

const mem = {};
const read = (k, s = "localStorage") => {
  try {
    return JSON.parse(window[s].getItem(k));
  } catch (e) {
    return mem[k] ?? null;
  }
};
const write = (k, v, s = "localStorage") => {
  mem[k] = v;
  try {
    window[s].setItem(k, JSON.stringify(v));
  } catch (e) {}
};
const users = () => read("expense-users") || [];

async function hash(text) {
  if (window.crypto?.subtle) {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  let h = 5381;
  for (const c of text) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0;
  return String(h);
}

function toast(msg, bad) {
  const t = $("toast");
  try {
    t.hidePopover();
    t.showPopover();
  } catch (e) {}
  t.textContent = msg;
  t.offsetWidth;
  t.className = bad ? "on bad" : "on";
  clearTimeout(t.timer);
  t.timer = setTimeout(() => (t.className = ""), 2600);
}

function setSession(name, remember) {
  write("expense-session", null, "sessionStorage");
  write("expense-session", null);
  if (name) write("expense-session", name, remember ? "localStorage" : "sessionStorage");
}

/* ---------- login pages ---------- */
const MODES = {
  login: {
    sub: "Welcome back. Log in to continue.",
    fields: ["user", "pass", "remember"],
    go: "Log in",
    links: [
      ["signup", "Create account"],
      ["forgot", "Forgot password?"],
    ],
  },
  signup: {
    sub: "Create your account.",
    fields: ["user", "pass", "remember"],
    go: "Sign up",
    links: [["login", "I already have an account"]],
  },
  forgot: {
    sub: "Use your recovery code to set a new password.",
    fields: ["user", "code", "pass"],
    go: "Change password",
    links: [["login", "Back to login"]],
  },
};
let mode = "login",
  user = null,
  data = null;

function showAuth(m) {
  mode = m;
  const c = MODES[m];
  $("auth").hidden = false;
  $("app").hidden = true;
  $("dock").hidden = true;
  $("asub").textContent = c.sub;
  $("ago").textContent = c.go;
  document
    .querySelectorAll("[data-f]")
    .forEach((l) => (l.hidden = !c.fields.includes(l.dataset.f)));
  $("plabel").textContent = m === "forgot" ? "New password" : "Password";
  $("pass").autocomplete = m === "login" ? "current-password" : "new-password";
  $("pass").value = "";
  $("code").value = "";
  $("pass").type = "password";
  $("show").checked = false;
  $("alinks").innerHTML = c.links
    .map(([to, t]) => `<button type="button" class="link" data-mode="${to}">${t}</button>`)
    .join("");
}

const clean = (c) => c.toUpperCase().replace(/[^A-Z0-9]/g, "");

// Makes a new code, stores only its hash and shows it once
async function giveCode(name) {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const code = [...crypto.getRandomValues(new Uint8Array(8))]
    .map((n) => letters[n % letters.length])
    .join("");
  const list = users(),
    u = list.find((u) => u.name === name);
  u.codeHash = await hash(u.salt + code);
  write("expense-users", list);
  $("rcode").textContent = code.slice(0, 4) + "-" + code.slice(4);
  $("cdlg").showModal();
}

$("aform").onsubmit = async (e) => {
  e.preventDefault();
  const name = $("user").value.trim(),
    pass = $("pass").value,
    remember = $("remember").checked,
    list = users();
  const u = list.find((u) => u.name.toLowerCase() === name.toLowerCase());
  if (mode === "login") {
    if (!u) return toast("No account with this name in this browser. Please sign up", true);
    if (u.hash !== (await hash(u.salt + pass))) return toast("Wrong password", true);
    setSession(u.name, remember);
    login(u);
    if (!u.codeHash) await giveCode(u.name);
  } else if (mode === "signup") {
    if (name.length < 3) return toast("Username needs 3 or more letters", true);
    if (pass.length < 6) return toast("Password needs 6 or more characters", true);
    if (u) return toast("That username is taken", true);
    const salt = String(Math.random()).slice(2),
      account = { name, salt, hash: await hash(salt + pass) };
    write("expense-users", users().concat(account));
    setSession(name, remember);
    login(account);
    await giveCode(name);
  } else {
    if (!u || u.codeHash !== (await hash(u.salt + clean($("code").value))))
      return toast("Wrong username or recovery code", true);
    if (pass.length < 6) return toast("Password needs 6 or more characters", true);
    u.hash = await hash(u.salt + pass);
    write("expense-users", list);
    showAuth("login");
    toast("Password changed. Log in now ✓");
    await giveCode(u.name);
  }
};

/* ---------- app ---------- */
const CATEGORIES = ["Food and Drinks", "Travel", "Clothes", "Groceries", "Other"];
const budgetNow = () => data.budgets[$("month").value] || 0;
const monthName = () =>
  new Date($("month").value + "-15").toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });

// Older saves had one budget for all months: keep it for the current month only
function upgrade() {
  if (!data.budgets) {
    data.budgets = data.budget ? { [today().slice(0, 7)]: data.budget } : {};
    delete data.budget;
  }
  data.items.forEach((x) => {
    if (x.cat === "Food") x.cat = "Food and Drinks";
  });
}

/* ---------- themes ---------- */
const THEMES = {
  midnight: "🌌 Midnight",
  ocean: "🌊 Ocean",
  sunset: "🌅 Sunset",
  forest: "🌲 Forest",
  light: "☀️ Light",
};
function setTheme(name) {
  if (!THEMES[name]) name = "midnight";
  document.documentElement.dataset.skin = name;
  write("expense-theme", name);
  $("themes").innerHTML = Object.entries(THEMES)
    .map(([k, label]) => `<button data-skin="${k}" aria-pressed="${k === name}">${label}</button>`)
    .join("");
}
setTheme(read("expense-theme"));
const PAGES = {
  dashboard: "Your dashboard",
  expenses: "All expenses of the month",
  account: "Account",
};
let page = "dashboard",
  editing = null;
const key = () => "expense-data-" + user.name.toLowerCase();
const save = () => write(key(), data);

function login(u) {
  user = u;
  data = read(key());
  if (!data) {
    const old = read("expense-v1");
    data = old && users().length === 1 ? old : { budgets: {}, items: [] };
  }
  upgrade();
  save();
  $("auth").hidden = true;
  $("app").hidden = false;
  $("dock").hidden = false;
  $("aform").reset();
  $("search").value = "";
  $("month").value = today().slice(0, 7);
  $("hello").textContent = `Hi, ${u.name} 👋`;
  $("who").textContent = u.name;
  go("dashboard");
}

function go(p) {
  page = p;
  Object.keys(PAGES).forEach((k) => ($(k).hidden = k !== p));
  $("ptitle").textContent = PAGES[p];
  document
    .querySelectorAll("[data-page]")
    .forEach((b) =>
      b.dataset.page === p
        ? b.setAttribute("aria-current", "page")
        : b.removeAttribute("aria-current"),
    );
  render(true);
  scrollTo(0, 0);
}

const color = (c) => {
  let h = 0;
  for (const x of c.toLowerCase()) h = (h * 31 + x.charCodeAt(0)) % 360;
  return `hsl(${h} 80% 65%)`;
};

function render(animate) {
  $("month").max = today().slice(0, 7);
  const items = data.items.filter((x) => x.date.startsWith($("month").value));
  const total = round(items.reduce((s, x) => s + x.amount, 0)),
    budget = budgetNow(),
    left = round(budget - total);
  $("spent").textContent = money(total);
  $("count").textContent = items.length + " expense" + (items.length === 1 ? "" : "s");
  $("budget").textContent = money(budget);
  $("blabel").textContent = "🎯 Budget for " + monthName();
  $("left").textContent = budget ? money(left) : "Not set";
  $("left").style.color = budget && left < 0 ? "var(--bad)" : "var(--ok)";
  const used = budget ? (total / budget) * 100 : 0;
  $("meter").style.transform = `scaleX(${Math.min(1, used / 100)})`;
  $("warn").hidden = used < 80;
  $("warn").textContent =
    left < 0
      ? `⚠️ You are over budget by ${money(-left)}.`
      : `⚠️ Careful: ${Math.floor(used)}% of your budget is used.`;

  const by = new Map();
  items.forEach((x) => by.set(x.cat, (by.get(x.cat) || 0) + x.amount));
  let angle = 0;
  const sorted = [...by]
    .sort((a, b) => b[1] - a[1])
    .map(([c, v], i) => ({ c, v, col: `hsl(${(255 + i * 137.5) % 360} 80% 65%)` }));
  $("piebox").hidden = !sorted.length;
  $("nopie").hidden = !!sorted.length;
  $("nopie").textContent = 'No expenses this month. Press "Add new expense" to see your pie chart.';
  $("pie").style.background = `conic-gradient(${sorted.map((s) => {
    const a = angle;
    angle += (s.v / total) * 360;
    return `${s.col} ${a}deg ${angle}deg`;
  })})`;
  $("legend").innerHTML = sorted
    .map(
      (s) =>
        `<div><span><i style="background:${s.col}"></i>${esc(s.c)}</span><strong>${money(round(s.v))} · ${Math.round((s.v / total) * 100)}%</strong></div>`,
    )
    .join("");
  if (animate) {
    $("pie").classList.remove("spin");
    void $("pie").offsetWidth;
    $("pie").classList.add("spin");
  }
  renderList(items);
}

function renderList(items) {
  const q = $("search").value.toLowerCase();
  items = items || data.items.filter((x) => x.date.startsWith($("month").value));
  $("list").innerHTML =
    items
      .filter((x) => (x.title + " " + x.cat).toLowerCase().includes(q))
      .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
      .map(
        (x, i) =>
          `<div class="row enter" style="animation-delay:${Math.min(i, 10) * 40}ms"><span class="dot" style="background:${color(x.cat)}">${esc([...x.cat][0].toUpperCase())}</span><div class="t">${esc(x.title)}<div class="mute">${esc(x.cat)} · ${x.date}</div></div><strong>${money(x.amount)}</strong><button data-edit="${x.id}" aria-label="Edit">✏️</button><button data-del="${x.id}" aria-label="Delete">🗑️</button></div>`,
      )
      .join("") || '<div class="empty">Nothing to show.</div>';
}

function openExpense(item) {
  editing = item ? item.id : null;
  $("etitle").textContent = item ? "Edit expense" : "Add new expense";
  $("esave").textContent = item ? "Save changes" : "Add expense";
  $("desc").value = item ? item.title : "";
  $("amount").value = item ? item.amount : "";
  $("cat").value = item ? (CATEGORIES.includes(item.cat) ? item.cat : "Other") : "";
  $("date").value = item ? item.date : today();
  $("date").max = today();

  $("edlg").showModal();
}

$("eform").onsubmit = (e) => {
  e.preventDefault();
  const title = $("desc").value.trim(),
    amount = round(+$("amount").value),
    date = $("date").value;
  const cat = $("cat").value;
  if (!title) return toast("Type a description", true);
  if (!(amount > 0 && amount <= 1e9)) return toast("Enter an amount above 0", true);
  if (!cat) return toast("Select a category", true);
  if (!date || date < "2000-01-01" || date > today())
    return toast("Date must be from 2000 to today", true);

  data.items = data.items
    .filter((x) => x.id !== editing)
    .concat({ id: editing || Date.now(), title, amount, cat, date });
  save();
  $("edlg").close();
  $("month").value = date.slice(0, 7);
  render(true);
  toast(editing ? "Changes saved ✓" : "Expense added ✓");
};

$("bform").onsubmit = (e) => {
  e.preventDefault();
  const v = $("binput").value;
  if (v === "" || !(+v >= 0 && +v <= 1e9)) return toast("Enter a budget of 0 or more", true);
  data.budgets[$("month").value] = round(+v);
  save();
  $("bdlg").close();
  render();
  toast("Budget updated ✓");
};

const actions = {
  add: () => openExpense(),
  budget: () => {
    $("btitle").textContent = "Budget for " + monthName();
    $("binput").value = budgetNow() || "";
    $("bdlg").showModal();
  },
  logout: () => {
    user = data = null;
    setSession(null);
    showAuth("login");
  },
  newcode: () => giveCode(user.name),
  sample: () => {
    const month = today().slice(0, 7),
      day = new Date().getDate();
    [
      ["Canteen lunch", 120, "Food and Drinks"],
      ["Metro card", 500, "Travel"],
      ["Vegetables and milk", 450, "Groceries"],
      ["Mobile recharge", 299, "Other"],
      ["Movie night", 350, "Other"],
      ["New shoes", 1800, "Clothes"],
    ].forEach(([title, amount, cat], i) =>
      data.items.push({
        id: Date.now() + i,
        title,
        amount,
        cat,
        date: `${month}-${pad(Math.max(1, day - i * 3))}`,
      }),
    );
    if (!data.budgets[month]) data.budgets[month] = 8000;
    save();
    $("month").value = month;
    go("dashboard");
    toast("Sample expenses added ✓");
  },
};

document.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const r = b.getBoundingClientRect(),
    bubble = document.createElement("span"),
    size = Math.max(r.width, r.height) / 2;
  bubble.className = "bub";
  bubble.style.cssText = `width:${size}px;height:${size}px;left:${(e.clientX || r.left + r.width / 2) - r.left - size / 2}px;top:${(e.clientY || r.top + r.height / 2) - r.top - size / 2}px`;
  b.append(bubble);
  setTimeout(() => bubble.remove(), 600);
  const d = b.dataset;
  if (d.mode) showAuth(d.mode);
  if (d.skin) setTheme(d.skin);
  if (d.page) go(d.page);
  if (d.act) actions[d.act]();
  if ("close" in d) b.closest("dialog").close();
  if (d.edit) openExpense(data.items.find((x) => x.id == d.edit));
  if (d.del) {
    data.items = data.items.filter((x) => x.id != d.del);
    save();
    render();
    toast("Deleted");
  }
});
$("month").onchange = () => {
  if (!$("month").value) $("month").value = today().slice(0, 7);
  render(true);
};
$("search").oninput = () => renderList();
$("show").onchange = () => ($("pass").type = $("show").checked ? "text" : "password");
$("copy").onclick = () =>
  navigator.clipboard.writeText($("rcode").textContent).then(
    () => toast("Copied ✓"),
    () => toast("Select the code and copy it", true),
  );
$("cdlg").onclose = () => ($("rcode").textContent = "");

const session = read("expense-session", "sessionStorage") || read("expense-session"),
  found = users().find((u) => u.name === session);
if (found) login(found);
else showAuth("login");
