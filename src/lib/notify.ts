import { Resend } from 'resend';

const NOTIFY_EMAIL = 'lucas@makennakoffee.com';
const GITHUB_OWNER = 'lucasmakenna';
const GITHUB_REPO = 'makenna-recipe-app';
const SEED_PATH = 'src/data/recipes-seed.json';

// Send email notification about a recipe change
export async function notifyRecipeChange(action: 'added' | 'updated' | 'deleted', drinkName: string) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return;

  try {
    const resend = new Resend(key);
    await resend.emails.send({
      from: 'Makenna Recipe App <onboarding@resend.dev>',
      to: NOTIFY_EMAIL,
      subject: `Recipe ${action}: ${drinkName}`,
      html: `<p>The recipe "<strong>${drinkName}</strong>" was <strong>${action}</strong> in the Makenna Recipe App.</p><p style="color:#888;font-size:12px;">Time: ${new Date().toLocaleString('en-US', { timeZone: 'America/Los_Angeles' })} PT</p>`,
    });
  } catch (err) {
    console.error('Email notify failed:', err);
  }
}

// Update the seed JSON file in GitHub so the recipe is backed up in git
export async function backupRecipeToGitHub(
  action: 'upsert' | 'delete',
  recipe: { drink: string; category: string; recipe: string },
) {
  const token = process.env.GITHUB_TOKEN;
  if (!token) return;

  const apiBase = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${SEED_PATH}`;
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'Content-Type': 'application/json',
  };

  try {
    // Get current file + SHA
    const res = await fetch(apiBase, { headers });
    if (!res.ok) return;
    const { content, sha } = await res.json();
    const seed: Array<{ drink: string; category: string; mela_category?: string; recipe: string; hidden: boolean }> =
      JSON.parse(Buffer.from(content, 'base64').toString('utf-8'));

    if (action === 'upsert') {
      const idx = seed.findIndex((r) => r.drink === recipe.drink);
      if (idx >= 0) {
        seed[idx] = { ...seed[idx], category: recipe.category, mela_category: recipe.category, recipe: recipe.recipe };
      } else {
        seed.push({ drink: recipe.drink, category: recipe.category, mela_category: recipe.category, recipe: recipe.recipe, hidden: false });
      }
    } else {
      const idx = seed.findIndex((r) => r.drink === recipe.drink);
      if (idx >= 0) seed.splice(idx, 1);
    }

    const updated = Buffer.from(JSON.stringify(seed, null, 2) + '\n').toString('base64');
    const verb = action === 'upsert' ? (seed.find((r) => r.drink === recipe.drink) ? 'Update' : 'Add') : 'Remove';

    await fetch(apiBase, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        message: `${verb} recipe: ${recipe.drink}`,
        content: updated,
        sha,
      }),
    });
  } catch (err) {
    console.error('GitHub backup failed:', err);
  }
}
