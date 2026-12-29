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
