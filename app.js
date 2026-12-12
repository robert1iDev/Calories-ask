const $ = (id) => document.getElementById(id);
let selected = null,
  activeMeal = "All",
  diary = [];
try {
  diary = JSON.parse(localStorage.getItem("nutricount-diary") || "[]");
} catch (e) {
  diary = [];
}
const fmt = (n) =>
  Number.isFinite(n)
    ? (Math.round(n * 10) / 10).toLocaleString(undefined, {
        maximumFractionDigits: 1,
      })
    : "—";
const nutrient = (p, key) => {
  const v = p?.[key];
  return v === undefined ||
    v === null ||
    v === "" ||
    !Number.isFinite(Number(v))
    ? null
    : Number(v);
};
function esc(s) {
  return String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[
        c
      ])
  );
}
async function search() {
  const q = $("query").value.trim();
  if (!q) return;
  $("searchBtn").disabled = true;
  $("searchBtn").textContent = "Searching…";
  $("results").innerHTML = '<div class="empty">Searching food database…</div>';
  $("selected").classList.remove("show");
  try {
    const url =
      "https://world.openfoodfacts.org/cgi/search.pl?search_terms=" +
      encodeURIComponent(q) +
      "&search_simple=1&action=process&json=1&page_size=12&fields=code,product_name,brands,nutriments,serving_size,quantity";
    const r = await fetch(url);
    if (!r.ok) throw new Error("Food database request failed");
    const data = await r.json();
    const products = (data.products || []).filter(
      (p) => p.product_name && p.nutriments
    );
    if (!products.length) {
      $("results").innerHTML =
        '<div class="empty">No matching products with nutrition data were found. Try a more specific name or another spelling.</div>';
      return;
    }
    $("results").innerHTML = products
      .map((p, i) => {
        const n = p.nutriments || {};
        const kcal =
          nutrient(n, "energy-kcal_100g") ??
          (nutrient(n, "energy_100g") !== null
            ? nutrient(n, "energy_100g") / 4.184
            : null);
        return `<div class="result"><div><strong>${esc( p.product_name )}</strong><small>${esc(p.brands || "Brand not listed")} · ${ kcal === null ? "Calories unavailable" : fmt(kcal) + " kcal / 100 g" }</small></div><button data-index="${i}">Select</button></div>`;
      })
      .join("");
    [...$("results").querySelectorAll("button")].forEach((b) =>
      b.addEventListener("click", () =>
        choose(products[Number(b.dataset.index)])
      )
    );
  } catch (e) {
    $("results").innerHTML =
      '<div class="empty">Could not reach the food database. Check your internet connection and try again.</div>';
  } finally {
    $("searchBtn").disabled = false;
    $("searchBtn").textContent = "Search food";
  }
}
function choose(p) {
  const n = p.nutriments || {};
  const kcal =
    nutrient(n, "energy-kcal_100g") ??
    (nutrient(n, "energy_100g") !== null
      ? nutrient(n, "energy_100g") / 4.184
      : null);
  selected = {
    name: p.product_name,
    brand: p.brands || "",
    source: "Open Food Facts · product " + (p.code || "ID unavailable"),
    serving: p.serving_size || "",
    per100: {
      kcal,
      protein: nutrient(n, "proteins_100g"),
      carbs: nutrient(n, "carbohydrates_100g"),
      fat: nutrient(n, "fat_100g"),
      fiber: nutrient(n, "fiber_100g"),
      sugar: nutrient(n, "sugars_100g"),
      sodium: nutrient(n, "sodium_100g"),
    },
  };
  $("foodName").textContent = p.product_name;
  $("foodSource").textContent = selected.brand + " · " + selected.source;
  $("servingHint").textContent = selected.serving
    ? "Serving listed by product: " +
      selected.serving +
      ". Serving weight is not automatically inferred; enter grams or kilograms for a precise calculation."
    : "No serving size supplied. Use grams or kilograms.";
  $("unit").value = "g";
  $("amount").value = "100";
  $("selected").classList.add("show");
  renderNutrition();
}
function grams() {
  const a = Number($("amount").value);
  if (!(a > 0)) return 0;
  const u = $("unit").value;
  return (
    a *
    (u === "kg" ? 1000 : u === "oz" ? 28.349523125 : u === "lb" ? 453.59237 : 1)
  );
}
function renderNutrition() {
  if (!selected) return;
  const g = grams(),
    f = g / 100,
    p = selected.per100;
  const vals = [
    ["Calories", p.kcal, "kcal"],
    ["Protein", p.protein, "g"],
    ["Carbs", p.carbs, "g"],
    ["Fat", p.fat, "g"],
    ["Fiber", p.fiber, "g"],
    ["Sugar", p.sugar, "g"],
  ];
  $("nutrition").innerHTML = vals
    .map(
      ([name, v, u]) =>
        `<div class="nutri"><span>${name}</span><b>${ v === null ? "—" : fmt(v * f) }</b> <em>${v === null ? "not listed" : u}</em></div>`
    )
    .join("");
}
function totals(items) {
  return items.reduce(
    (a, x) => {
      for (const k of Object.keys(a))
        if (x.values[k] !== null) a[k] += x.values[k];
      return a;
    },
    { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, sugar: 0 }
  );
}
function persist() {
  localStorage.setItem("nutricount-diary", JSON.stringify(diary));
  renderDiary();
}
function add() {
  const g = grams();
  if (!selected || g <= 0) {
    alert("Enter an amount greater than zero.");
    return;
  }
  const f = g / 100,
    p = selected.per100;
  const values = {};
  for (const k of Object.keys(p)) values[k] = p[k] === null ? null : p[k] * f;
  diary.push({
    id: Date.now() + Math.random(),
    name: selected.name,
    brand: selected.brand,
    grams: g,
    meal: $("meal").value,
    values,
    source: selected.source,
  });
  persist();
  $("amount").value = "100";
  renderNutrition();
}
function renderDiary() {
  const items =
    activeMeal === "All" ? diary : diary.filter((x) => x.meal === activeMeal);
  $("diary").innerHTML = items.length
    ? items
        .map(
          (x) =>
            `<div class="foodline"><div><strong>${esc( x.name )}</strong><small>${esc(x.meal)} · ${fmt(x.grams)} g · ${ x.values.kcal === null ? "Calories unavailable" : fmt(x.values.kcal) + " kcal" }</small></div><button class="remove" data-id="${ x.id }">Remove</button></div>`
        )
        .join("")
    : '<div class="empty">No foods in this view yet.</div>';
  [...$("diary").querySelectorAll(".remove")].forEach((b) =>
    b.addEventListener("click", () => {
      diary = diary.filter((x) => String(x.id) !== b.dataset.id);
      persist();
    })
  );
  const t = totals(diary),
    goal = Math.max(1, Number($("goal").value) || 2000),
    pct = Math.min(100, (t.kcal / goal) * 100);
  $("totalKcal").innerHTML =
    fmt(t.kcal) + ' <span style="font-size:14px;font-weight:600">kcal</span>';
  $("totalP").textContent = fmt(t.protein) + " g";
  $("totalC").textContent = fmt(t.carbs) + " g";
  $("totalF").textContent = fmt(t.fat) + " g";
  $("totalFiber").textContent = fmt(t.fiber) + " g";
  $("totalSugar").textContent = fmt(t.sugar) + " g";
  $("bar").style.width = pct + "%";
  $("goalText").textContent =
    fmt(t.kcal) + " / " + goal.toLocaleString() + " kcal";
  $("percent").textContent = Math.round((t.kcal / goal) * 100) + "%";
}
$("searchBtn").addEventListener("click", search);
$("query").addEventListener("keydown", (e) => {
  if (e.key === "Enter") search();
});
$("amount").addEventListener("input", renderNutrition);
$("unit").addEventListener("change", renderNutrition);
$("addBtn").addEventListener("click", add);
$("goal").addEventListener("input", renderDiary);
$("tabs").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-meal]");
  if (!b) return;
  activeMeal = b.dataset.meal;
  document
    .querySelectorAll(".tab")
    .forEach((t) => t.classList.toggle("active", t === b));
  renderDiary();
});
$("clearBtn").addEventListener("click", () => {
  if (confirm("Clear all foods from today’s diary?")) {
    diary = [];
    persist();
  }
});
renderDiary();
