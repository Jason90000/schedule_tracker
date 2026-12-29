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
  const raw = document.getElementById("mealInput").value;
  const queryItems = raw
    .toLowerCase()
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const box = document.getElementById("matchResults");
  const statusEl = document.getElementById("finderStatus");
  if (!queryItems.length) {
    statusEl.textContent = "Type a meal name or ingredients separated by commas.";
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
    statusEl.textContent = "No saved recipes match yet. Click Copy Prompt & Open Gemini!";
    box.innerHTML = "";
    return;
  }

  statusEl.textContent = "";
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

function copyTextSync(text) {
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.style.position = "fixed";
  textarea.style.left = "-9999px";
  textarea.style.top = "0";
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();

  let copied = false;
  try {
    copied = document.execCommand("copy");
  } catch {
    copied = false;
  }
  document.body.removeChild(textarea);
  return copied;
}

async function copyPromptAndOpenGemini() {
  const meal = document.getElementById("mealInput").value.trim();
  const statusEl = document.getElementById("finderStatus");
  if (!meal) {
    statusEl.textContent = "Type a meal name or ingredients first.";
    return;
  }

  const categoryHint = activeRecipeFilter === "all" ? "cooking, baking, or meal-prep" : activeRecipeFilter;
  const prompt = [
    `Give me one practical ${categoryHint} recipe for: "${meal}".`,
    `At the end of your reply, include a single JSON code block with this exact shape so I can import it back into my planner:`,
    "```json",
    "{",
    '  "title": "Recipe Name",',
    '  "category": "baking",',
    '  "prepMinutes": 15,',
    '  "cookMinutes": 30,',
    '  "ingredients": ["item 1", "item 2"],',
    '  "steps": "1. Step one\\n2. Step two",',
    '  "notes": "Short tip or storage note"',
    "}",
    "```"
  ].join("\n");

  // 1. Copy synchronously first so focus stays on this tab
  let copied = copyTextSync(prompt);

  // 2. Fallback to modern Clipboard API if needed
  if (!copied && navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(prompt);
      copied = true;
    } catch {
      copied = false;
    }
  }

  if (copied) {
    statusEl.textContent = "Prompt copied! Paste it into Gemini, then copy Gemini's JSON reply into box 2 above.";
    showToast("Prompt copied!");
  } else {
    statusEl.innerHTML = `Could not auto-copy. Copy this prompt manually:<br><textarea readonly style="width:100%; min-height:110px; margin-top:0.4rem;">${escapeHtml(prompt)}</textarea>`;
  }

  // 3. Open Gemini only after copying finishes
  window.open("https://gemini.google.com/app", "_blank", "noopener");
}

function parseGeminiReply(rawText) {
  const fallbackTitle = document.getElementById("mealInput").value.trim() || "Gemini Recipe";

  // 1. Try extracting JSON inside ```json ... ``` or a raw { ... } object
  const fenceMatch = rawText.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch
    ? fenceMatch[1].trim()
    : (rawText.match(/\{[\s\S]*\}/) || [null])[0];

  if (candidate) {
    try {
      const parsed = JSON.parse(candidate);
      const validCat = ["baking", "cooking", "meal-prep"].includes(parsed.category)
        ? parsed.category
        : (activeRecipeFilter === "all" ? "cooking" : activeRecipeFilter);

      return {
        id: "rec_" + Date.now(),
        title: (parsed.title || fallbackTitle).trim(),
        category: validCat,
        sourceType: "gemini",
        sourceValue: Array.isArray(parsed.steps)
          ? parsed.steps.join("\n")
          : String(parsed.steps || parsed.instructions || "").trim(),
        prepMinutes: Number(parsed.prepMinutes) || 0,
        cookMinutes: Number(parsed.cookMinutes) || 0,
        ingredients: Array.isArray(parsed.ingredients)
          ? parsed.ingredients.map((i) => String(i).trim()).filter(Boolean)
          : [],
        notes: String(parsed.notes || "").trim()
      };
    } catch {
      // Fall through to plain-text import below
    }
  }

  // 2. Plain-text fallback if no valid JSON was pasted
  return {
    id: "rec_" + Date.now(),
    title: fallbackTitle,
    category: activeRecipeFilter === "all" ? "cooking" : activeRecipeFilter,
    sourceType: "gemini",
    sourceValue: rawText.trim(),
    prepMinutes: 0,
    cookMinutes: 0,
    ingredients: [],
    notes: "Imported as plain text from Gemini."
  };
}

function importFromGeminiPaste(redirectToSchedule) {
  const pasteBox = document.getElementById("geminiPasteBox");
  const statusEl = document.getElementById("finderStatus");
  const raw = pasteBox.value.trim();

  if (!raw) {
    statusEl.textContent = "Paste Gemini's reply into box 2 first.";
    return;
  }

  const recipe = parseGeminiReply(raw);
  recipesData.unshift(recipe);
  saveCollection("recipes", recipesData);
  renderRecipes();

  pasteBox.value = "";
  statusEl.textContent = `Imported "${recipe.title}" into your Recipe Library!`;
  showToast("Recipe imported!");

  if (redirectToSchedule) {
    window.location.href = `index.html?scheduleRecipe=${encodeURIComponent(recipe.id)}`;
  }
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

  document.getElementById("openGeminiBtn").addEventListener("click", copyPromptAndOpenGemini);
  document.getElementById("matchIngredientsBtn").addEventListener("click", matchByIngredients);
  document.getElementById("importGeminiBtn").addEventListener("click", () => importFromGeminiPaste(false));
  document.getElementById("importAndScheduleBtn").addEventListener("click", () => importFromGeminiPaste(true));

  document.getElementById("clearFinderBtn").addEventListener("click", () => {
    document.getElementById("mealInput").value = "";
    document.getElementById("geminiPasteBox").value = "";
    document.getElementById("finderStatus").textContent = "";
    document.getElementById("matchResults").innerHTML = "";
  });

  document.getElementById("mealInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      matchByIngredients();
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
