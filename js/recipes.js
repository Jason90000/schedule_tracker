let recipesData = [];
let activeRecipeFilter = "all";

function renderRecipes() {
  const grid = document.getElementById("recipeGrid");
  const filtered = recipesData.filter(
    (r) => activeRecipeFilter === "all" || r.category === activeRecipeFilter
  );

  if (!filtered.length) {
    grid.innerHTML = `<div class="empty-state full-width">No recipes in this category yet.</div>`;
    return;
  }

  grid.innerHTML = filtered.map((r) => {
    const sourceBlock = r.sourceType === "website"
      ? `<a class="btn btn-sm" href="${escapeHtml(r.sourceValue)}" target="_blank" rel="noopener">Open website ↗</a>`
      : `<pre>${escapeHtml(r.sourceValue)}</pre>`;

    return `
      <div class="recipe-card">
        <div class="card-header" style="margin-bottom:0;">
          <strong>${escapeHtml(r.title)}</strong>
          <span class="badge badge-kitchen">${escapeHtml(r.category)}</span>
        </div>
        <div class="slot-meta">
          <span class="badge">Source: ${escapeHtml(r.sourceType)}</span>
          <span class="muted">Prep ${r.prepMinutes}m · Cook ${r.cookMinutes}m</span>
        </div>
        <div style="font-size:0.86rem;">
          <strong>Ingredients:</strong> ${(r.ingredients || []).map(escapeHtml).join(", ")}
        </div>
        ${sourceBlock}
        ${r.notes ? `<div class="muted">${escapeHtml(r.notes)}</div>` : ""}
        <div class="slot-actions" style="margin-top:auto;">
          <a class="btn btn-sm btn-primary" href="index.html?scheduleRecipe=${encodeURIComponent(r.id)}">Schedule this</a>
          <button type="button" class="btn-sm btn-danger" onclick="deleteRecipe('${escapeHtml(r.id)}')">Delete</button>
        </div>
      </div>
    `;
  }).join("");
}

function deleteRecipe(id) {
  recipesData = recipesData.filter((r) => r.id !== id);
  saveCollection("recipes", recipesData);
  renderRecipes();
  showToast("Recipe removed");
}

function matchByIngredients() {
  const raw = document.getElementById("ingredientQuery").value;
  const queryItems = raw
    .toLowerCase()
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const box = document.getElementById("matchResults");
  if (!queryItems.length) {
    box.innerHTML = `<div class="muted">Type one or more ingredients separated by commas.</div>`;
    return;
  }

  const scored = recipesData
    .map((r) => {
      const recipeIngs = (r.ingredients || []).map((i) => i.toLowerCase());
      const matched = queryItems.filter((q) =>
        recipeIngs.some((ri) => ri.includes(q) || q.includes(ri))
      );
      const missing = (r.ingredients || []).filter((orig) => {
        const lower = orig.toLowerCase();
        return !queryItems.some((q) => lower.includes(q) || q.includes(lower));
      });
      return { recipe: r, matched, missing };
    })
    .filter((item) => item.matched.length > 0)
    .sort((a, b) => b.matched.length - a.matched.length);

  if (!scored.length) {
    box.innerHTML = `<div class="muted">No saved recipes match those ingredients yet. Try <strong>Ask Gemini for Ideas</strong>!</div>`;
    return;
  }

  box.innerHTML = scored.map(({ recipe, matched, missing }) => `
    <div class="recipe-card" style="padding:0.75rem;">
      <div class="card-header" style="margin-bottom:0;">
        <strong>${escapeHtml(recipe.title)}</strong>
        <span class="badge badge-sports">${matched.length} match${matched.length > 1 ? "es" : ""}</span>
      </div>
      <div class="muted">
        Matched: ${matched.map(escapeHtml).join(", ")}
        ${missing.length ? ` · Missing: ${missing.map(escapeHtml).join(", ")}` : " · You have everything!"}
      </div>
      <div class="slot-actions">
        <a class="btn btn-sm btn-primary" href="index.html?scheduleRecipe=${encodeURIComponent(recipe.id)}">Schedule this</a>
      </div>
    </div>
  `).join("");
}

function askGeminiForRecipes() {
  const raw = document.getElementById("ingredientQuery").value.trim();
  const cat = activeRecipeFilter === "all" ? "cooking, baking, or meal prep" : activeRecipeFilter;
  const prompt = raw
    ? `Suggest 3 ${cat} recipes using mostly these ingredients: ${raw}. For each recipe, include title, prep/cook time, full ingredient list, and short step-by-step instructions so I can paste it into my planner.`
    : `Suggest 3 ${cat} recipes for the week with prep/cook times, ingredient list, and short step-by-step instructions.`;

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(prompt)
      .then(() => showToast("Prompt copied! Paste it into Gemini."))
      .catch(() => showToast("Opening Gemini..."));
  }
  window.open("https://gemini.google.com/app", "_blank", "noopener");
}

async function initRecipes() {
  recipesData = await loadCollection("recipes", "data/default-recipes.json");

  document.querySelectorAll(".pill[data-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".pill[data-filter]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      activeRecipeFilter = btn.dataset.filter;
      renderRecipes();
    });
  });

  document.getElementById("matchIngredientsBtn").addEventListener("click", matchByIngredients);
  document.getElementById("askGeminiBtn").addEventListener("click", askGeminiForRecipes);
  document.getElementById("clearMatchBtn").addEventListener("click", () => {
    document.getElementById("ingredientQuery").value = "";
    document.getElementById("matchResults").innerHTML = "";
  });

  document.getElementById("ingredientQuery").addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      matchByIngredients();
    }
  });

  document.getElementById("recipeForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const ingredientsRaw = document.getElementById("recIngredients").value;
    recipesData.push({
      id: "rec_" + Date.now(),
      title: document.getElementById("recTitle").value.trim(),
      category: document.getElementById("recCategory").value,
      sourceType: document.getElementById("recSourceType").value,
      sourceValue: document.getElementById("recSourceValue").value.trim(),
      prepMinutes: Number(document.getElementById("recPrep").value) || 0,
      cookMinutes: Number(document.getElementById("recCook").value) || 0,
      ingredients: ingredientsRaw.split(",").map((s) => s.trim()).filter(Boolean),
      notes: document.getElementById("recNotes").value.trim()
    });
    saveCollection("recipes", recipesData);
    e.target.reset();
    renderRecipes();
    showToast("Recipe saved");
  });

  renderRecipes();
  wireHeaderDataButtons(initRecipes);
}

document.addEventListener("DOMContentLoaded", initRecipes);
