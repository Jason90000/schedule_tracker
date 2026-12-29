let recipesData = [];
let activeRecipeFilter = "all";
let lastGeneratedRecipe = null;

const GEMINI_KEY_STORAGE = "planner_gemini_api_key";
const GEMINI_MODEL = "gemini-3.8-flash";

function getGeminiApiKey() {
  return (localStorage.getItem(GEMINI_KEY_STORAGE) || "").trim();
}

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
  const raw = document.getElementById("geminiMealInput").value;
  const queryItems = raw
    .toLowerCase()
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const box = document.getElementById("matchResults");
  if (!queryItems.length) {
    box.innerHTML = `<div class="muted">Type a meal name or ingredients separated by commas.</div>`;
    return;
  }

  const scored = recipesData
    .map((r) => {
      const recipeText = [r.title, ...(r.ingredients || [])].map((i) => i.toLowerCase());
      const matched = queryItems.filter((q) =>
        recipeText.some((ri) => ri.includes(q) || q.includes(ri))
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
    box.innerHTML = `<div class="muted">No saved recipes match yet. Click <strong>Get Recipe from Gemini</strong> to generate one!</div>`;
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
        ${missing.length ? ` · Missing: ${missing.map(escapeHtml).join(", ")}` : ""}
      </div>
      <div class="slot-actions">
        <a class="btn btn-sm btn-primary" href="index.html?scheduleRecipe=${encodeURIComponent(recipe.id)}">Schedule this</a>
      </div>
    </div>
  `).join("");
}

function renderGeminiPreview(recipe) {
  const preview = document.getElementById("geminiPreview");
  preview.innerHTML = `
    <div class="recipe-card" style="border-color: var(--primary); background:#f8fafc;">
      <div class="card-header" style="margin-bottom:0;">
        <strong>✨ ${escapeHtml(recipe.title)}</strong>
        <span class="badge badge-kitchen">${escapeHtml(recipe.category)}</span>
      </div>
      <div class="slot-meta">
        <span class="badge">Source: gemini</span>
        <span class="muted">Prep ${recipe.prepMinutes}m · Cook ${recipe.cookMinutes}m</span>
      </div>
      <div style="font-size:0.88rem;">
        <strong>Ingredients:</strong>
        <ul style="padding-left:1.25rem; margin-top:0.25rem;">
          ${(recipe.ingredients || []).map((i) => `<li>${escapeHtml(i)}</li>`).join("")}
        </ul>
      </div>
      <pre>${escapeHtml(recipe.sourceValue)}</pre>
      ${recipe.notes ? `<div class="muted"><strong>Notes:</strong> ${escapeHtml(recipe.notes)}</div>` : ""}
      <div class="slot-actions">
        <button type="button" class="btn-sm btn-primary" id="saveGeneratedBtn">Save to Recipe Library</button>
        <button type="button" class="btn-sm" id="scheduleGeneratedBtn">Save &amp; Schedule</button>
      </div>
    </div>
  `;

  document.getElementById("saveGeneratedBtn").addEventListener("click", () => {
    saveGeneratedRecipe(false);
  });
  document.getElementById("scheduleGeneratedBtn").addEventListener("click", () => {
    saveGeneratedRecipe(true);
  });
}

function saveGeneratedRecipe(redirectToSchedule) {
  if (!lastGeneratedRecipe) return;
  const saved = { ...lastGeneratedRecipe, id: "rec_" + Date.now() };
  recipesData.unshift(saved);
  saveCollection("recipes", recipesData);
  renderRecipes();
  document.getElementById("geminiPreview").innerHTML = "";
  document.getElementById("geminiStatus").textContent = `Saved "${saved.title}" to your library.`;
  lastGeneratedRecipe = null;
  showToast("Recipe saved!");

  if (redirectToSchedule) {
    window.location.href = `index.html?scheduleRecipe=${encodeURIComponent(saved.id)}`;
  }
}

async function generateRecipeWithGemini() {
  const meal = document.getElementById("geminiMealInput").value.trim();
  const statusEl = document.getElementById("geminiStatus");
  const previewEl = document.getElementById("geminiPreview");

  if (!meal) {
    statusEl.textContent = "Please type a meal name or ingredients first.";
    return;
  }

  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    document.getElementById("apiKeyPanel").style.display = "block";
    statusEl.textContent = "Add your Gemini API key above once, then click Get Recipe from Gemini.";
    return;
  }

  const btn = document.getElementById("generateGeminiBtn");
  btn.disabled = true;
  statusEl.textContent = `Asking Gemini for "${meal}"...`;
  previewEl.innerHTML = "";

  const categoryHint = activeRecipeFilter === "all" ? "cooking, baking, or meal-prep" : activeRecipeFilter;
  const prompt = [
    `Create one practical ${categoryHint} recipe for: "${meal}".`,
    `Respond ONLY with valid JSON (no markdown fences, no extra text) using this exact shape:`,
    `{`,
    `  "title": "Recipe Name",`,
    `  "category": "baking" | "cooking" | "meal-prep",`,
    `  "prepMinutes": 15,`,
    `  "cookMinutes": 30,`,
    `  "ingredients": ["item 1", "item 2"],`,
    `  "steps": "1. Step one\\n2. Step two\\n3. Step three",`,
    `  "notes": "Short tip or storage note"`,
    `}`
  ].join("\n");

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: "application/json"
          }
        })
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`HTTP ${res.status}: ${errText.slice(0, 180)}`);
    }

    const data = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const cleaned = rawText.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
    const parsed = JSON.parse(cleaned);

    const validCategory = ["baking", "cooking", "meal-prep"].includes(parsed.category)
      ? parsed.category
      : "cooking";

    lastGeneratedRecipe = {
      id: "rec_preview",
      title: parsed.title || meal,
      category: validCategory,
      sourceType: "gemini",
      sourceValue: parsed.steps || "",
      prepMinutes: Number(parsed.prepMinutes) || 0,
      cookMinutes: Number(parsed.cookMinutes) || 0,
      ingredients: Array.isArray(parsed.ingredients) ? parsed.ingredients : [],
      notes: parsed.notes || ""
    };

    statusEl.textContent = "Recipe ready! Review below and save it to your library.";
    renderGeminiPreview(lastGeneratedRecipe);
  } catch (err) {
    console.error(err);
    statusEl.textContent = `Could not generate recipe: ${err.message}`;
  } finally {
    btn.disabled = false;
  }
}

async function initRecipes() {
  recipesData = await loadCollection("recipes", "data/default-recipes.json");

  const apiKeyInput = document.getElementById("geminiApiKey");
  apiKeyInput.value = getGeminiApiKey();

  document.getElementById("toggleApiKeyBtn").addEventListener("click", () => {
    const panel = document.getElementById("apiKeyPanel");
    panel.style.display = panel.style.display === "none" ? "block" : "none";
  });

  document.getElementById("saveApiKeyBtn").addEventListener("click", () => {
    const key = apiKeyInput.value.trim();
    if (key) {
      localStorage.setItem(GEMINI_KEY_STORAGE, key);
      showToast("API key saved in browser");
    } else {
      localStorage.removeItem(GEMINI_KEY_STORAGE);
      showToast("API key cleared");
    }
    document.getElementById("apiKeyPanel").style.display = "none";
  });

  document.querySelectorAll(".pill[data-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".pill[data-filter]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      activeRecipeFilter = btn.dataset.filter;
      renderRecipes();
    });
  });

  document.getElementById("generateGeminiBtn").addEventListener("click", generateRecipeWithGemini);
  document.getElementById("matchIngredientsBtn").addEventListener("click", matchByIngredients);
  document.getElementById("clearMatchBtn").addEventListener("click", () => {
    document.getElementById("geminiMealInput").value = "";
    document.getElementById("geminiStatus").textContent = "";
    document.getElementById("geminiPreview").innerHTML = "";
    document.getElementById("matchResults").innerHTML = "";
    lastGeneratedRecipe = null;
  });

  document.getElementById("geminiMealInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      generateRecipeWithGemini();
    }
  });

  document.getElementById("recipeForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const ingredientsRaw = document.getElementById("recIngredients").value;
    recipesData.unshift({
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
