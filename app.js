/* Crèmcipe - plain JavaScript, no build step. */
(function () {
  'use strict';

  const CATS = ['Breakfast', 'Dinner', 'Snack', 'Dessert', 'Drinks', 'Seasonings/Spices'];
  // Assumed to be in every kitchen, so they never block a "What's in the fridge?" match.
  const PANTRY = new Set(['salt', 'sea salt', 'kosher salt', 'pepper', 'black pepper', 'whole peppercorns', 'peppercorns', 'black peppercorns', 'oil', 'olive oil', 'vegetable oil', 'water']);
  // Plain salt, pepper, oils and water in any wording ("salt & pepper", "extra virgin olive oil", "ground black pepper").
  // Garlic salt, cayenne pepper, bell peppers and so on are different ingredients and are NOT included.
  const PANTRY_RE = /^((sea|kosher|table|fine|coarse|flaky|himalayan|ground|black|white|cracked|fresh|freshly|cracked)\s+)*(salt|pepper)(\s*(,|&|and|\/)\s*((sea|kosher|table|fine|coarse|ground|black|white|cracked|freshly|fresh)\s+)*(salt|pepper))?(\s+to taste)?$|(^|\s)oil$|^((filtered|tap|cold|warm|hot|boiling|ice)\s+)?water$/;
  const isPantry = n => { n = norm(n); return PANTRY.has(n) || PANTRY_RE.test(n); };

  // ---------------------------------------------------------------- helpers
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = s => String(s || '').trim().toLowerCase();
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  // ---- standard measurements + Title Case for ingredients
  const SMALLW = new Set(['and', 'or', 'of', 'a', 'an', 'the', 'to', 'in', 'on', 'for', 'with', 'per', 'at', 'by', 'from', 'but', 'nor', 'as']);
  const UNITW = new Set(['tsp', 'oz', 'lb', 'g', 'kg', 'ml', 'l', 'qt', 'pt', 'gal', 'pkg', 'fl']);
  const MEAS = [
    [/\b(?:tablespoons?|tbsps?|tbs|tblsp|tbl)\b\.?/gi, 'Tbsp'], [/\b(?:teaspoons?|tsps?)\b\.?/gi, 'tsp'],
    [/(\d)\s*T\b\.?/g, '$1 Tbsp'], [/(\d)\s*t\b\.?/g, '$1 tsp'], [/(\d)\s*c\b\.?/gi, '$1 cup'],
    [/\b(?:fluid ounces?|fl\.? ?ozs?)\b\.?/gi, 'fl oz'], [/\b(?:ounces?|ozs?)\b\.?/gi, 'oz'], [/\b(?:pounds?|lbs?)\b\.?/gi, 'lb'],
    [/\b(?:kilograms?|kilos?|kgs?)\b\.?/gi, 'kg'], [/\b(?:grams?|gms?)\b\.?/gi, 'g'],
    [/\b(?:milliliters?|millilitres?|mls)\b\.?/gi, 'ml'], [/\b(?:liters?|litres?)\b\.?/gi, 'l'],
    [/\bquarts?\b\.?/gi, 'qt'], [/\bpints?\b\.?/gi, 'pt'], [/\bgallons?\b\.?/gi, 'gal'], [/\b(?:packages?|pkgs?)\b\.?/gi, 'pkg'],
    [/\blg\b\.?/gi, 'large'], [/\bmed\b\.?/gi, 'medium'], [/\bsm\b\.?/gi, 'small']
  ];
  const stdMeasure = s => MEAS.reduce((t, m) => t.replace(m[0], m[1]), String(s || ''));
  const titleCase = s => String(s || '').replace(/(^|[\s(\-\/])([A-Za-zÀ-ÿ])([A-Za-zÀ-ÿ'’]*)/g, (m, p, f, r, off) => {
    const w = (f + r).toLowerCase();
    if (UNITW.has(w) || w === 'tbsp') return m;
    if (SMALLW.has(w) && off > 0) return p + w;
    return p + f.toUpperCase() + r;
  });
  const fmtIng = s => titleCase(stdMeasure(s).replace(/\s+/g, ' ').trim());
  const fmtStep = s => stdMeasure(s);
  const icImg = (file, fb) => `<img src="assets/${file}" alt="" onerror="this.outerHTML='${fb}'">`;
  const fridgeIcons = m => {
    const miss = m.missing.length ? `<span class="ico-tip" role="button" tabindex="0" aria-label="Missing items">${icImg('miss-required.png', '❗')}<span class="tip-box"><b>You're missing:</b><ul>${m.missing.map(x => `<li>${esc(x)}</li>`).join('')}</ul></span></span>` : '';
    const ass = m.assumed.length ? `<span class="ico-tip" role="button" tabindex="0" aria-label="What we assumed">${icImg('assumption.png', 'ℹ️')}<span class="tip-box"><b>We assumed:</b><ul>${m.assumed.map(x => `<li>${esc(x)}</li>`).join('')}</ul></span></span>` : '';
    return miss || ass ? `<span class="ico-wrap">${ass}${miss}</span>` : '';
  };
  const QTY_BOLD = /^([\d½¼¾⅓⅔][\d\s\/.\-–½¼¾⅓⅔]*(?:\([^)]*\)\s*)?(?:(?:Tbsp|tsp|Cups?|fl oz|oz|lb|g|kg|ml|l|qt|pt|gal|pkg|Cans?|Cloves?|Pinch(?:es)?|Dash(?:es)?|Bunch(?:es)?|Sticks?|Slices?|Sprigs?)\b)?)/;
  const ingHtml = s => { const t = fmtIng(s), m = t.match(QTY_BOLD); return m ? '<b>' + esc(m[1].trimEnd()) + '</b>' + esc(t.slice(m[1].trimEnd().length)) : esc(t); };

  const disp = s => titleCase(s).replace(/ alt$/i, ' Alt');
  // Menu icons (assets/nav-<name>.png, emoji if the file is missing). Used in the bottom menu and next to page titles.
  const NAVEMOJI = { recipes: '📖', fridge: '🧊', combos: '🥣', admin: '⭐', planner: '🗓️' };
  const navImg = (name, cls) => `<img class="${cls}" src="assets/nav-${name}.png" alt="" onerror="this.outerHTML='<span class=emo>${NAVEMOJI[name]}</span>'">`;
  // Small icons you can replace with your own files: assets/bell.png, close.png, back.png, arrow-down.png, star.png (emoji/symbol if missing).
  const ic = (name, fb) => `<img class="ic ic-${name}" src="assets/${name}.png" alt="" onerror="this.outerHTML='<span class=emo>${fb}</span>'">`;
  const pageH = (name, text) => `<h1 class="page-h"><span>${text}</span></h1>`;
  const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);
  const clone = o => JSON.parse(JSON.stringify(o));
  const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { /* ignore */ } };

  // ------------------------------------------------ ingredient families
  // [name, fridge category, family, flag]   flag: m = meat, p = plant protein
  // Anything in the same family can stand in for the others (any tomato for a tomato, any flour for a flour...).
  const TAX = [
    ['tofu', 'Plant-Based Proteins', 'protein', 'p'], ['tempeh', 'Plant-Based Proteins', 'protein', 'p'], ['seitan', 'Plant-Based Proteins', 'protein', 'p'],
    ['beef alt', 'Plant-Based Proteins', 'protein', 'p'], ['ground beef alt', 'Plant-Based Proteins', 'protein', 'p'],
    ['ground chicken alt', 'Plant-Based Proteins', 'protein', 'p'], ['ground turkey alt', 'Plant-Based Proteins', 'protein', 'p'],
    ['ground pork alt', 'Plant-Based Proteins', 'protein', 'p'], ['chicken alt', 'Plant-Based Proteins', 'protein', 'p'], ['beef steak alt', 'Plant-Based Proteins', 'protein', 'p'],
    ['sausage alt', 'Plant-Based Proteins', 'protein', 'p'], ['bacon alt', 'Plant-Based Proteins', 'protein', 'p'], ['shrimp alt', 'Plant-Based Proteins', 'protein', 'p'], ['fish alt', 'Plant-Based Proteins', 'protein', 'p'],
    ['chorizo alt', 'Plant-Based Proteins', 'protein', 'p'], ['pork alt', 'Plant-Based Proteins', 'protein', 'p'], ['turkey alt', 'Plant-Based Proteins', 'protein', 'p'], ['chorizo', 'Animal Proteins', 'protein', 'm'],
    ['ground chicken', 'Animal Proteins', 'protein', 'm'], ['ground pork', 'Animal Proteins', 'protein', 'm'], ['ground beef', 'Animal Proteins', 'protein', 'm'], ['beef steak', 'Animal Proteins', 'protein', 'm'], ['beef', 'Animal Proteins', 'protein', 'm'],
    ['chicken', 'Animal Proteins', 'protein', 'm'], ['ground turkey', 'Animal Proteins', 'protein', 'm'], ['pork', 'Animal Proteins', 'protein', 'm'],
    ['sausage', 'Animal Proteins', 'protein', 'm'], ['bacon', 'Animal Proteins', 'protein', 'm'], ['shrimp', 'Animal Proteins', 'protein', 'm'],
    ['fish', 'Animal Proteins', 'protein', 'm'], ['taco meat', 'Animal Proteins', 'protein', 'm'],
    ['chickpeas', 'Legumes', 'legumes'], ['black beans', 'Legumes', 'legumes'], ['white beans', 'Legumes', 'legumes'],
    ['kidney beans', 'Legumes', 'legumes'], ['pinto beans', 'Legumes', 'legumes'],
    ['red lentils', 'Legumes', 'legumes'], ['brown lentils', 'Legumes', 'legumes'], ['green lentils', 'Legumes', 'legumes'],
    ['tomato', 'Vegetables', 'tomato'], ['heirloom tomato', 'Vegetables', 'tomato'], ['roma tomato', 'Vegetables', 'tomato'],
    ['beefsteak tomato', 'Vegetables', 'tomato'], ['cherry tomato', 'Vegetables', 'tomato'], ['canned tomatoes', 'Vegetables', 'tomato'],
    ['onion', 'Vegetables', 'onion'], ['yellow onion', 'Vegetables', 'onion'], ['red onion', 'Vegetables', 'onion'],
    ['white onion', 'Vegetables', 'onion'], ['shallot', 'Vegetables', 'onion'], ['green onion', 'Vegetables', 'onion'],
    ['garlic', 'Vegetables', 'garlic'], ['leek', 'Vegetables', 'leek'],
    ['red bell pepper', 'Vegetables', 'bell pepper'], ['yellow bell pepper', 'Vegetables', 'bell pepper'],
    ['green bell pepper', 'Vegetables', 'bell pepper'], ['orange bell pepper', 'Vegetables', 'bell pepper'],
    ['jalapeño', 'Vegetables', 'hot pepper'], ['serrano pepper', 'Vegetables', 'hot pepper'], ['chili pepper', 'Vegetables', 'hot pepper'],
    ['habanero', 'Vegetables', 'hot pepper'], ['poblano', 'Vegetables', 'hot pepper'],
    ['eggplant', 'Vegetables', 'eggplant'], ['zucchini', 'Vegetables', 'summer squash'], ['yellow squash', 'Vegetables', 'summer squash'],
    ['butternut squash', 'Vegetables', 'winter squash'], ['carrot', 'Vegetables', 'carrot'], ['celery', 'Vegetables', 'celery'],
    ['russet potato', 'Vegetables', 'potato'], ['yellow potato', 'Vegetables', 'potato'], ['red potato', 'Vegetables', 'potato'],
    ['sweet potato', 'Vegetables', 'sweet potato'], ['mushrooms', 'Vegetables', 'mushrooms'],
    ['spinach', 'Vegetables', 'leafy greens'], ['kale', 'Vegetables', 'leafy greens'], ['arugula', 'Vegetables', 'leafy greens'],
    ['lettuce', 'Vegetables', 'lettuce'], ['cabbage', 'Vegetables', 'cabbage'], ['broccoli', 'Vegetables', 'broccoli'],
    ['cauliflower', 'Vegetables', 'cauliflower'], ['cucumber', 'Vegetables', 'cucumber'], ['corn', 'Vegetables', 'corn'], ['peas', 'Vegetables', 'peas'], ['green beans', 'Vegetables', 'green beans'],
    ['lemon', 'Fruits', 'citrus'], ['lime', 'Fruits', 'citrus'], ['orange', 'Fruits', 'citrus'],
    ['apple', 'Fruits', 'apple'], ['banana', 'Fruits', 'banana'], ['avocado', 'Fruits', 'avocado'],
    ['strawberries', 'Fruits', 'berries'], ['blueberries', 'Fruits', 'berries'], ['raspberries', 'Fruits', 'berries'], ['mango', 'Fruits', 'mango'],
    ['eggs', 'Dairy & Eggs', 'eggs'],
    ['butter', 'Dairy & Eggs', 'butter'], ['vegan butter', 'Dairy & Eggs', 'butter'],
    ['milk', 'Dairy & Eggs', 'milk'], ['oat milk', 'Dairy & Eggs', 'milk'], ['almond milk', 'Dairy & Eggs', 'milk'],
    ['soy milk', 'Dairy & Eggs', 'milk'], ['coconut milk', 'Dairy & Eggs', 'milk'],
    ['heavy cream', 'Dairy & Eggs', 'cream'], ['coconut cream', 'Dairy & Eggs', 'cream'], ['half and half', 'Dairy & Eggs', 'cream'],
    ['sour cream', 'Dairy & Eggs', 'sour cream'], ['yogurt', 'Dairy & Eggs', 'sour cream'],
    ['cheddar cheese', 'Dairy & Eggs', 'cheese'], ['mozzarella', 'Dairy & Eggs', 'cheese'], ['pepper jack cheese', 'Dairy & Eggs', 'cheese'],
    ['parmesan', 'Dairy & Eggs', 'cheese'], ['feta', 'Dairy & Eggs', 'cheese'], ['cotija', 'Dairy & Eggs', 'cheese'],
    ['all purpose flour', 'Grains & Baking', 'flour'], ['bread flour', 'Grains & Baking', 'flour'], ['semolina flour', 'Grains & Baking', 'flour'],
    ['whole wheat flour', 'Grains & Baking', 'flour'],
    ['lasagna noodles', 'Grains & Baking', 'pasta'], ['spaghetti', 'Grains & Baking', 'pasta'], ['penne', 'Grains & Baking', 'pasta'],
    ['pasta shells', 'Grains & Baking', 'pasta'], ['macaroni', 'Grains & Baking', 'pasta'],
    ['white rice', 'Grains & Baking', 'rice'], ['brown rice', 'Grains & Baking', 'rice'], ['basmati rice', 'Grains & Baking', 'rice'],
    ['bread', 'Grains & Baking', 'bread'], ['white bread', 'Grains & Baking', 'bread'], ['pita bread', 'Grains & Baking', 'bread'],
    ['flour tortillas', 'Grains & Baking', 'tortilla'], ['corn tortillas', 'Grains & Baking', 'tortilla'],
    ['sugar', 'Grains & Baking', 'sweetener'], ['vegan sugar', 'Grains & Baking', 'sweetener'], ['brown sugar', 'Grains & Baking', 'sweetener'],
    ['honey', 'Grains & Baking', 'sweetener'], ['maple syrup', 'Grains & Baking', 'sweetener'],
    ['instant yeast', 'Grains & Baking', 'yeast'], ['yeast', 'Grains & Baking', 'yeast'],
    ['cornstarch', 'Grains & Baking', 'cornstarch'], ['baking powder', 'Grains & Baking', 'baking powder'], ['baking soda', 'Grains & Baking', 'baking soda'],
    ['frozen fries', 'Grains & Baking', 'frozen fries'],
    ['basil', 'Spices & Herbs', 'basil'], ['dried basil', 'Spices & Herbs', 'basil'], ['oregano', 'Spices & Herbs', 'oregano'],
    ['thyme', 'Spices & Herbs', 'thyme'], ['parsley', 'Spices & Herbs', 'parsley'], ['cilantro', 'Spices & Herbs', 'cilantro'], ['fenugreek leaves', 'Spices & Herbs', 'fenugreek'], ['ginger', 'Vegetables', 'ginger'],
    ['chives', 'Spices & Herbs', 'chives'], ['rosemary', 'Spices & Herbs', 'rosemary'], ['mint', 'Spices & Herbs', 'mint'],
    ['cumin', 'Spices & Herbs', 'cumin'], ['paprika', 'Spices & Herbs', 'paprika'], ['chili powder', 'Spices & Herbs', 'chili powder'],
    ['cayenne pepper', 'Spices & Herbs', 'cayenne pepper'], ['red pepper flakes', 'Spices & Herbs', 'red pepper flakes'],
    ['garlic powder', 'Spices & Herbs', 'garlic powder'], ['onion powder', 'Spices & Herbs', 'onion powder'],
    ['garlic salt', 'Spices & Herbs', 'garlic salt'], ['italian seasoning', 'Spices & Herbs', 'italian seasoning'],
    ['taco seasoning', 'Spices & Herbs', 'taco seasoning'], ['coriander', 'Spices & Herbs', 'coriander'],
    ['aleppo pepper', 'Spices & Herbs', 'aleppo pepper'], ['celery seed', 'Spices & Herbs', 'celery seed'],
    ['turmeric', 'Spices & Herbs', 'turmeric'], ['cinnamon', 'Spices & Herbs', 'cinnamon'], ['curry powder', 'Spices & Herbs', 'curry powder'],
    ['vegetable broth', 'Pantry & Other', 'broth'], ['chicken broth', 'Pantry & Other', 'broth'], ['beef broth', 'Pantry & Other', 'broth'], ['vegetable stock', 'Pantry & Other', 'broth'], ['chicken stock', 'Pantry & Other', 'broth'], ['beef stock', 'Pantry & Other', 'broth'],
    ['vegetable bouillon', 'Pantry & Other', 'bouillon'], ['chicken bouillon', 'Pantry & Other', 'bouillon'], ['beef bouillon', 'Pantry & Other', 'bouillon'],
    ['tomato paste', 'Pantry & Other', 'tomato paste'],
    ['marinara sauce', 'Pantry & Other', 'tomato sauce'], ['tomato sauce', 'Pantry & Other', 'tomato sauce'], ['pasta sauce', 'Pantry & Other', 'tomato sauce'],
    ['mayonnaise', 'Pantry & Other', 'mayonnaise'], ['tahini', 'Pantry & Other', 'tahini'], ['pickled jalapeños', 'Pantry & Other', 'pickled jalapeños'],
    ['soy sauce', 'Pantry & Other', 'soy sauce'], ['vinegar', 'Pantry & Other', 'vinegar'], ['green tea bag', 'Pantry & Other', 'green tea bag']
  ];
  const FCATS = ['Animal Proteins', 'Plant-Based Proteins', 'Vegetables', 'Fruits', 'Dairy & Eggs', 'Grains & Baking', 'Legumes', 'Pantry & Other', 'Spices & Herbs'];
  const ENTRY = {}; const SWAPS = {};
  TAX.forEach(t => {
    const e = { label: t[0], cat: t[1], group: t[2], flag: t[3] || '' };
    ENTRY[e.label] = e; (SWAPS[e.group] = SWAPS[e.group] || []).push(e);
  });
  // Old names still work, so existing recipes keep matching.
  ENTRY['garlic clove'] = ENTRY['garlic cloves'] = ENTRY['garlic']; ['lime', 'lemon', 'orange'].forEach(f => { ENTRY[f + ' juice'] = ENTRY[f + ' zest'] = ENTRY[f]; }); ENTRY['beef crumbles'] = ENTRY['beef alt']; ENTRY['green chilies'] = ENTRY['green chili'] = ENTRY['green chilli'] = ENTRY['green chillies'] = ENTRY['chili pepper']; ENTRY['double cream'] = ENTRY['heavy whipping cream'] = ENTRY['heavy cream']; ENTRY['coriander seeds'] = ENTRY['coriander seed'] = ENTRY['coriander']; ENTRY['fenugreek'] = ENTRY['dried fenugreek leaves'] = ENTRY['fenugreek leaves']; ENTRY['chicken thighs'] = ENTRY['chicken thigh'] = Object.assign({}, ENTRY['chicken'], { label: 'chicken thighs' }); ENTRY['black bean soup'] = ENTRY['black beans']; ENTRY['steak'] = ENTRY['beef steak']; ENTRY['steak alt'] = ENTRY['beef steak alt'];
  const canon = l => (ENTRY[l] ? ENTRY[l].label : l);
  // Proteins are grouped by animal (beef, chicken...), then listed alphabetically inside each group.
  const ANIMALS = ['beef', 'chicken', 'chorizo', 'fish', 'pork', 'sausage', 'shrimp', 'turkey'];
  const animalOf = l => { if (l.includes('bacon')) return 'pork'; for (const a of ANIMALS) if (l.includes(a)) return a; return l === 'taco meat' ? 'beef' : 'zzz'; };
  const skey = l => { const e = ENTRY[l]; if (!(e && e.group === 'protein')) return l; if (e.flag === 'p') return / alt$/.test(l) ? '1|' + animalOf(l) + '|' + l : '0|' + l; return animalOf(l) + '|' + l; };
  const scmp = (a, b) => skey(a).localeCompare(skey(b));
  const MEATS = TAX.filter(x => x[3] === 'm').map(x => x[0]).sort();
  const PLANTS = TAX.filter(x => x[3] === 'p').map(x => x[0]).sort();
  Object.keys(SWAPS).forEach(g => SWAPS[g].sort((a, b) => scmp(a.label, b.label)));
  // Keyword fallbacks, in order. A single-item entry means "treat this as its own thing".
  const KW = [['onion powder'], ['garlic powder'], ['garlic salt'], ['tomato paste'], ['marinara', 'tomato sauce'], ['pasta sauce', 'tomato sauce'],
    ['tomato', 'tomato'], ['tortilla', 'tortilla'], ['flour', 'flour'], ['onion', 'onion'], ['shallot', 'onion'], ['bell pepper', 'bell pepper'],
    ['pickled'], ['jalape', 'hot pepper'], ['serrano', 'hot pepper'], ['chili pepper', 'hot pepper'], ['squash', 'summer squash'],
    ['zucchini', 'summer squash'], ['potato', 'potato'], ['cheese', 'cheese'], ['milk', 'milk'], ['cream', 'cream'], ['butter', 'butter'],
    ['lentil', 'legumes'], ['chickpea', 'legumes'], ['beans', 'legumes'], ['bouillon', 'bouillon'], ['bullion', 'bouillon'], ['boullion', 'bouillon'], ['broth', 'broth'], ['stock', 'broth'], ['noodle', 'pasta'],
    ['pasta', 'pasta'], ['rice', 'rice'], ['bread', 'bread'], ['lemon', 'citrus'], ['lime', 'citrus'], ['sugar', 'sweetener'], ['yeast', 'yeast']
  ].map(k => [new RegExp('(^|[^a-z])' + k[0]), k[1]]);
  const groupCache = {};
  function groupOf(name) {
    const n = norm(name);
    if (groupCache[n]) return groupCache[n];
    let res;
    if (ENTRY[n]) res = { group: ENTRY[n].group, entry: ENTRY[n] };
    else {
      res = { group: n, entry: null };
      for (const k of KW) if (k[0].test(n)) { res = { group: k[1] || n, entry: null }; break; }
    }
    return (groupCache[n] = res);
  }
  function guessCat(n) {
    if (/powder|seasoning|flakes|cumin|paprika|oregano|basil|thyme|parsley|cilantro|chive|coriander|cayenne|spice|herb|seed|salt/.test(n)) return 'Spices & Herbs';
    if (/broth|stock|bouillon|sauce|paste|oil|vinegar|extract|juice|water|tea/.test(n)) return 'Pantry & Other';
    if (/beef|chicken|pork|turkey|sausage|bacon|shrimp|fish|steak|chorizo|lamb|meat/.test(n)) return 'Animal Proteins';
    if (/bean|lentil|chickpea/.test(n)) return 'Legumes';
    if (/tofu|tempeh|seitan/.test(n)) return 'Plant-Based Proteins';
    if (/flour|sugar|yeast|bread|pasta|noodle|rice|fries|starch/.test(n)) return 'Grains & Baking';
    if (/cheese|cream|milk|butter|egg|yogurt/.test(n)) return 'Dairy & Eggs';
    if (/pepper|squash|potato|carrot|leek|onion|garlic|greens|cabbage|tomato|zucchini|eggplant/.test(n)) return 'Vegetables';
    return 'Pantry & Other';
  }
  const GROUPCAT = {}; TAX.forEach(x => { if (!GROUPCAT[x[2]]) GROUPCAT[x[2]] = x[1]; });
  const catOf = name => { const n = norm(name), g = groupOf(n); return g.entry ? g.entry.cat : (GROUPCAT[g.group] || guessCat(n)); };


  // ------------------------------------------------------- matching logic
  // A recipe needs the *kind* of ingredient (a tomato), not the exact one (heirloom).
  function reqGroups(sections) {
    const out = new Set();
    (sections || []).forEach(sec => (sec.ingredients || []).forEach(i => {
      const n = norm(i.name);
      if (i.required && n && !isPantry(n)) out.add(groupOf(n).group);
    }));
    return out;
  }
  function allMet(req, have) {
    if (!req.size) return false;
    for (const g of req) if (!have.has(g)) return false;
    return true;
  }
  function comboQualifies(c) {
    const up = Number(c.up) || 0, heart = Number(c.heart) || 0;
    return up >= 3 || heart >= 2 || (up >= 1 && heart >= 1);
  }
  function guessName(text) {
    let s = norm(text).replace(/\(.*?\)/g, ' ').split(',')[0].replace(/[^a-z0-9À-ɏ\s\/.\-']/g, ' ');
    const units = /^(cups?|tbsp|tablespoons?|tsp|teaspoons?|oz|ounces?|lbs?|pounds?|cans?|jars?|bags?|boxes?|packages?|cloves?|bulbs?|sprigs?|pinch(es)?|dollop|large|medium|small|regular|good|of|a|an|or|to|fresh|chopped|diced|minced)\b\s*/;
    let prev;
    do { prev = s; s = s.replace(/^[\s\d\/.\-]+/, '').replace(units, ''); } while (s !== prev);
    return s.replace(/^(juice|zest) of (\d+\s+|an?\s+)?/, '').replace(/\bgarlic cloves?\b/, 'garlic').replace(/\b(lime|lemon|orange)\s+(juice|zest|wedges?|slices?)\b/, '$1').trim();
  }

  // Spices and herbs never block a fridge match; they are listed as "You need: ..." instead.
  function reqSplit(sections) {
    const core = new Set(), spices = [];
    (sections || []).forEach(sec => (sec.ingredients || []).forEach(i => {
      const n = norm(i.name); if (!i.required || !n || isPantry(n)) return;
      const g = groupOf(n).group;
      if (catOf(n) === 'Spices & Herbs') spices.push({ n, g }); else core.add(g);
    }));
    return { core, spices };
  }
  function fridgeMatch(sections, have) {
    const { core, spices } = reqSplit(sections);
    if (!core.size) return null;
    for (const g of core) if (!have.has(g)) return null;
    return { missing: [...new Set(spices.filter(s => !have.has(s.g)).map(s => s.n))] };
  }

  // One step per line; any numbers typed or pasted are removed because the app numbers the steps itself.
  const cleanSteps = text => String(text || '').split('\n').map(s => s.trim().replace(/^(step\s*)?\d+\s*[.):\-]\s*/i, '').trim()).filter(Boolean);
  // The steps box shows its numbers while you type: Enter starts the next numbered line.
  const STEP_PREFIX = /^\s*(step\s*)?\d+\s*[.):\-]\s*/i;
  function renumber(ta) {
    const pos = ta.selectionStart, lines = ta.value.split('\n');
    let start = 0, li = 0;
    for (let i = 0; i < lines.length; i++) { li = i; if (pos <= start + lines[i].length) break; start += lines[i].length + 1; }
    const col = pos - start, m = lines[li].match(STEP_PREFIX), oldLen = m ? m[0].length : 0;
    const out = lines.map((l, i) => (i + 1) + '. ' + l.replace(STEP_PREFIX, ''));
    const joined = out.join('\n');
    if (joined === ta.value) return;
    let newStart = 0; for (let i = 0; i < li; i++) newStart += out[i].length + 1;
    ta.value = joined;
    const np = newStart + String(li + 1).length + 2 + Math.max(0, col - oldLen);
    ta.setSelectionRange(np, np);
  }
  const numberedSteps = list => (list || []).map((s, i) => (i + 1) + '. ' + s).join('\n');

  // Lets the matching rules be tested outside a browser.
  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined') module.exports = { reqGroups, reqSplit, fridgeMatch, catOf, allMet, comboQualifies, guessName, groupOf, isPantry, SWAPS, TAX, FCATS };
    return;
  }

  // ----------------------------------------------------------------- state
  const S = {
    token: lsGet('rb_token'), user: null, recipes: [], combos: [], checks: new Set(), notifs: [], unread: 0, households: [], offline: false,
    auth: { mode: 'login', username: '', msg: null },
    q: '', cat: 'All', sub: '', diet: '', fridge: new Set(), fqty: {}, reviews: {}, fq: '', fopen: new Set(), swaps: {},
    draft: null, editor: null, editorKey: null, admin: null, adminLoading: false, lastRoute: null, lastArg: null
  };

  // ------------------------------------------------------------------- API
  async function rpc(fn, args) {
    let res;
    try {
      res = await fetch(CONFIG.SUPABASE_URL + '/rest/v1/rpc/' + fn, {
        method: 'POST',
        headers: { apikey: CONFIG.SUPABASE_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify(args || {})
      });
    } catch (e) {
      const err = new Error('No connection. Check your internet and try again.');
      err.network = true;
      throw err;
    }
    let data = null;
    try { data = await res.json(); } catch (e) { /* empty body */ }
    if (!res.ok) {
      const err = new Error((data && (data.message || data.hint)) || 'Something went wrong (' + res.status + ').');
      err.auth = /log in again/i.test(err.message);
      throw err;
    }
    if (fn === 'rb_get_recipes' && Array.isArray(data)) data.forEach(r => { if (Array.isArray(r.categories) && r.categories.includes('Lunch')) r.categories = [...new Set(r.categories.map(c => c === 'Lunch' ? 'Dinner' : c))]; });
    return data;
  }
  const T = () => ({ p_token: S.token });
  const isAdmin = () => !!S.user && S.user.role === 'admin';
  const myHouseholds = () => isAdmin() ? (S.households || []) : ((S.user && S.user.households) || []);
  const canAdd = () => isAdmin() || ((S.user && S.user.households) || []).length > 0;
  const canEdit = r => isAdmin() || (S.user && r.created_by === S.user.id);

  function setNotifs(list) {
    S.notifs = list || []; S.unread = S.notifs.filter(n => !n.read).length;
    const bell = document.querySelector('.bell');
    if (bell) {
      const dot = bell.querySelector('.dot');
      if (S.unread) { if (dot) dot.textContent = S.unread; else bell.insertAdjacentHTML('beforeend', `<span class="dot">${S.unread}</span>`); }
      else if (dot) dot.remove();
    }
  }
  async function loadAll() {
    try {
      const calls = [rpc('rb_get_recipes', T()), rpc('rb_get_combos', T()), rpc('rb_get_checks', T()), rpc('rb_get_notifications', T())];
      if (isAdmin()) calls.push(rpc('rb_get_households', T()));
      const [recipes, combos, checks, notifs, hh] = await Promise.all(calls);
      S.recipes = recipes || []; S.combos = combos || []; S.checks = new Set(checks || []); S.households = hh || [];
      setNotifs(notifs);
      S.offline = false;
      lsSet('rb_recipes', JSON.stringify(S.recipes));
    } catch (e) {
      if (!e.network) throw e;
      const cached = lsGet('rb_recipes');
      if (cached) { S.recipes = JSON.parse(cached); S.offline = true; } else throw e;
    }
  }
  async function reloadRecipes() { S.recipes = await rpc('rb_get_recipes', T()); lsSet('rb_recipes', JSON.stringify(S.recipes)); }
  async function reloadCombos() { S.combos = await rpc('rb_get_combos', T()); }

  // Quietly refresh in the background so admin changes show up on other devices.
  function safeToRender() {
    const r = route().name, a = document.activeElement;
    if (r === 'edit' || r === 'combo-new') return false;
    return !(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
  }
  async function sync() {
    if (!S.token || !S.user) return;
    try {
      const calls = [rpc('rb_me', T()), rpc('rb_get_recipes', T()), rpc('rb_get_combos', T()), rpc('rb_get_notifications', T())];
      if (isAdmin()) calls.push(rpc('rb_get_households', T()));
      const [me, recipes, combos, notifs, hh] = await Promise.all(calls);
      const changed = JSON.stringify([me, recipes, combos, hh || []]) !== JSON.stringify([S.user, S.recipes, S.combos, S.households]);
      S.user = me; S.recipes = recipes; S.combos = combos; S.households = hh || S.households;
      lsSet('rb_recipes', JSON.stringify(recipes)); S.offline = false;
      setNotifs(notifs);
      if (changed && safeToRender()) render();
    } catch (e) { if (e.auth) signOut(true); }
  }

  // ----------------------------------------------------------------- toast
  function toast(msg) {
    const old = document.querySelector('.toast'); if (old) old.remove();
    const d = document.createElement('div'); d.className = 'toast'; d.textContent = msg;
    document.body.appendChild(d); setTimeout(() => d.remove(), 2600);
  }
  async function guard(fn) {
    try { await fn(); } catch (e) {
      if (e.auth) { await signOut(true); return; }
      toast(e.message || 'Something went wrong.');
    }
  }

  // ------------------------------------------------------------------ auth
  async function startSession(res) {
    S.token = res.token; S.user = res.user;
    lsSet('rb_token', S.token); lsSet('rb_user', JSON.stringify(S.user));
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* ignore */ }
    await loadAll();
    S.fridge = new Set(); S.fqty = {}; S.reviews = {}; S.plans = {}; S.admin = null; S.swaps = {};
    location.hash = '#/recipes';
    render();
  }
  async function signOut(expired) {
    if (S.token && !expired) { try { await rpc('rb_logout', T()); } catch (e) { /* ignore */ } }
    S.token = null; S.user = null; S.notifs = []; S.unread = 0; S.households = [];
    lsSet('rb_token', null); lsSet('rb_user', null);
    S.auth = { mode: 'login', username: '', msg: expired ? { t: 'err', m: 'Please log in again.' } : null };
    location.hash = '';
    render();
  }
  const pinOk = p => /^\d{4,8}$/.test(p || '');

  function authHtml() {
    const a = S.auth, m = a.msg ? `<div class="msg ${a.msg.t}">${esc(a.msg.m)}</div>` : '';
    const hero = '<img class="hero" src="assets/login.png" alt="" onerror="this.remove()">';
    const pinField = (id, label, auto) => `<label class="field">${label}<input id="${id}" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="8" autocomplete="${auto}" required></label>`;
    let body = '';
    if (a.mode === 'login') {
      body = `<h1 class="center app-name">Crèmcipe</h1>${m}
        <form id="f-login" class="card">
          <p class="small muted">Log in once on this device and it stays signed in.</p>
          <label class="field">Username<input id="u" type="text" autocapitalize="none" autocomplete="username" value="${esc(a.username)}" required></label>
          ${pinField('p', 'PIN', 'current-password')}
          <button class="btn" style="width:100%">Log in</button>
        </form>
        <p class="center"><button class="ghost" data-act="auth" data-mode="signup">Create an account</button></p>
        <p class="center"><button class="ghost tiny" data-act="auth" data-mode="forgot">Forgot my PIN</button></p>`;
    } else if (a.mode === 'signup') {
      body = `<h1 class="center">Create account</h1>${m}
        <form id="f-signup" class="card">
          <label class="field">Username (3-20 letters or numbers)<input id="u" type="text" autocapitalize="none" autocomplete="username" value="${esc(a.username)}" required></label>
          ${pinField('p', 'PIN (4-8 numbers)', 'new-password')}
          ${pinField('p2', 'Enter PIN again', 'new-password')}
          <p class="small muted">This device will stay signed in after you sign up. Other devices will ask for your username and PIN once.</p>
          <button class="btn" style="width:100%">Sign up</button>
        </form>
        <p class="center"><button class="ghost" data-act="auth" data-mode="login">Back to log in</button></p>`;
    } else if (a.mode === 'forgot') {
      body = `<h1 class="center">Reset my PIN</h1>${m}
        <form id="f-forgot" class="card">
          <p class="small">Enter your username. An admin will approve the reset, and then you'll choose a new PIN the next time you log in.</p>
          <label class="field">Username<input id="u" type="text" autocapitalize="none" value="${esc(a.username)}" required></label>
          <button class="btn" style="width:100%">Send reset request</button>
        </form>
        <p class="center"><button class="ghost" data-act="auth" data-mode="login">Back to log in</button></p>`;
    } else if (a.mode === 'newpin') {
      body = `<h1 class="center">Choose a new PIN</h1>${m}
        <form id="f-newpin" class="card">
          <p class="small">Your reset was approved, <b>${esc(a.username)}</b>. Pick a new PIN (4-8 numbers).</p>
          ${pinField('p', 'New PIN', 'new-password')}
          ${pinField('p2', 'Enter new PIN again', 'new-password')}
          <button class="btn" style="width:100%">Save new PIN</button>
        </form>
        <p class="center"><button class="ghost" data-act="auth" data-mode="login">Cancel</button></p>`;
    }
    return `<div class="auth">${hero}${body}</div>`;
  }
  function renderAuth() { $app.innerHTML = authHtml(); }

  async function onAuthSubmit(id) {
    const v = x => (document.getElementById(x) || {}).value || '';
    const username = v('u').trim();
    S.auth.username = username;
    if (id === 'f-login') {
      const res = await rpc('rb_login', { p_username: username, p_pin: v('p') });
      if (res.needs_reset) { S.auth = { mode: 'newpin', username, msg: null }; return renderAuth(); }
      return startSession(res);
    }
    if (id === 'f-signup') {
      if (!pinOk(v('p'))) throw new Error('PIN must be 4 to 8 numbers.');
      if (v('p') !== v('p2')) throw new Error("The two PINs don't match.");
      const res = await rpc('rb_signup', { p_username: username, p_pin: v('p'), p_want_admin: false });
      return startSession(res);
    }
    if (id === 'f-forgot') {
      await rpc('rb_request_reset', { p_username: username });
      S.auth = { mode: 'login', username, msg: { t: 'ok', m: 'Request sent. Once an admin approves it, log in and you will be asked for a new PIN.' } };
      return renderAuth();
    }
    if (id === 'f-newpin') {
      if (!pinOk(v('p'))) throw new Error('PIN must be 4 to 8 numbers.');
      if (v('p') !== v('p2')) throw new Error("The two PINs don't match.");
      const res = await rpc('rb_set_new_pin', { p_username: S.auth.username, p_pin: v('p') });
      return startSession(res);
    }
  }

  // -------------------------------------------------------------- chrome
  const $app = document.getElementById('app');

  function route() {
    const parts = location.hash.replace(/^#\/?/, '').split('/');
    return { name: parts[0] || 'recipes', arg: parts[1] };
  }
  function header() {
    const u = S.user, hh = (u.households || []).map(h => esc(h.name)).join(', ');
    const adminLine = u.role === 'admin' ? '' :
      (u.admin_requested ? '<p class="msg ok small">Your admin request is waiting for review.</p>'
        : '<button class="alt tiny" data-act="req-admin" style="width:100%">Request admin access</button>');
    return `<header class="topbar"><img class="logo" src="assets/logo-transparent.png" alt="" onerror="this.remove()">
      <span class="title">${esc(CONFIG.APP_NAME || 'Crèmcipe')}</span>
      <button class="bell" data-go="notifications" aria-label="Notifications">${ic('bell', '🔔')}${S.unread ? `<span class="dot">${S.unread}</span>` : ''}</button>
      <div class="usermenu"><button class="who-btn" data-act="menu" aria-haspopup="true">${esc(u.username)} ${ic('arrow-down', '▾')}</button>
        <div class="dropdown hide" id="umenu">
          <div class="dd-name">${esc(u.username)}</div>
          <p style="margin:4px 0 8px"><span class="badge ${u.role === 'admin' ? 'good' : ''}">${u.role === 'admin' ? 'Admin' : 'Viewer'}</span></p>
          <p class="small muted" style="margin:0 0 10px">${hh ? 'Household: ' + hh : 'No household yet'}</p>
          ${adminLine}
          ${isAdmin() ? '<button class="alt dd-admin" data-go="admin" style="width:100%;margin-bottom:6px">' + navImg('admin', 'ddico') + ' Admin</button>' : ''}
          <button class="ghost" data-go="username" style="width:100%;margin-bottom:6px">Change username</button>
          <button class="ghost" data-act="logout" style="width:100%;margin-top:8px">Log out</button>
        </div></div></header>
      ${S.offline ? '<div class="offline">Offline - showing your saved recipes</div>' : ''}`;
  }
  function nav(name) {
    const active = { recipe: 'recipes', edit: 'recipes', 'combo-new': 'combos' }[name] || name;
    const tabs = [['recipes', '📖', 'Recipes'], ['fridge', '🧊', 'Fridge'], ['combos', '🥣', 'Combos'], ['planner', '🗓️', 'Planner']];
    // Uses assets/nav-<name>.png when present, and the emoji if the file is missing.
    const ico = t => navImg(t[0], 'nico');
    return `<nav class="nav">${tabs.map(t => `<button class="${active === t[0] ? 'on' : ''}" data-go="${t[0]}"><span class="ico">${ico(t)}</span>${t[2]}</button>`).join('')}</nav>`;
  }

  // ----------------------------------------------------------------- views
  const views = {};

  // ---- recipes list
  function distinctSubs() {
    const set = new Set();
    S.recipes.forEach(r => { if (S.cat === 'All' || (r.categories || []).includes(S.cat)) (r.subcategories || []).forEach(s => set.add(s)); });
    return [...set].sort((a, b) => a.localeCompare(b));
  }
  function filteredRecipes() {
    const q = norm(S.q);
    return S.recipes.filter(r => {
      if (S.cat !== 'All' && !(r.categories || []).includes(S.cat)) return false;
      if (S.sub && !(r.subcategories || []).includes(S.sub)) return false;
      if (S.diet === 'vegan' && r.diet !== 'vegan') return false;
      if (S.diet === 'vegetarian' && r.diet !== 'vegan' && r.diet !== 'vegetarian') return false;
      if (!q) return true;
      if (norm(r.name).includes(q)) return true;
      return (r.sections || []).some(s => (s.ingredients || []).some(i => norm(i.text).includes(q) || norm(i.name).includes(q)));
    });
  }
  const tagsLite = r => (r.diet ? `<span class="tag diet">${r.diet === 'vegan' ? 'Vegan' : 'Vegetarian'}</span> ` : '') +
    ((r.subcategories || [])[0] ? `<span class="tag sub">${esc(r.subcategories[0])}</span>` : '');
  const myHH = () => ((S.user && S.user.households) || []).map(h => h.id);
  const untestedState = r => {
    if (!r.untested) return '';
    const th = r.tested_households || [], mine = myHH();
    if (th.some(h => mine.includes(h))) return '';
    return th.length ? 'reviewed' : 'untested';
  };
  const ribbonHtml = r => {
    const st = untestedState(r); if (!st) return '';
    return `<span class="ribbon ico-tip ${st}" role="button" tabindex="0">${st === 'reviewed' ? 'Reviewed' : 'Untested'}<span class="tip-box">${st === 'reviewed' ? 'Someone has tried this recipe, but not you.' : 'No one has tried this recipe yet.'}</span></span>`;
  };
  function tags(r) {
    return (r.diet ? `<span class="tag diet">${r.diet === 'vegan' ? 'Vegan' : 'Vegetarian'}</span> ` : '') +
      (r.visibility === 'household' ? `<span class="tag house">Household${r.household_name ? ': ' + esc(r.household_name) : ''}</span> ` : '') +
      (r.categories || []).map(c => `<span class="tag">${esc(c)}</span>`).join(' ') +
      ' ' + (r.subcategories || []).map(c => `<span class="tag sub">${esc(c)}</span>`).join(' ');
  }
  function recipeCards() {
    const list = filteredRecipes();
    if (!list.length) return '<p class="empty">No recipes here yet.</p>';
    return list.map(r => `<div class="card tap" data-go="recipe/${esc(r.id)}">
      ${ribbonHtml(r)}
      <h3>${esc(r.name)}</h3><div class="row">${tags(r)}</div>
      <div class="muted" style="margin-top:6px">${[r.prep_time && 'Prep ' + r.prep_time, r.cook_time && 'Cook ' + r.cook_time, r.servings && 'Serves ' + r.servings].filter(Boolean).map(esc).join(' · ')}</div></div>`).join('');
  }
  const dietChips = () => `<div class="chips" style="margin-bottom:10px">${[['', 'Any diet'], ['vegetarian', 'Vegetarian'], ['vegan', 'Vegan']].map(d => `<button class="chip diet ${S.diet === d[0] ? 'on' : ''}" data-act="diet" data-v="${d[0]}">${d[1]}</button>`).join('')}</div>`;
  function catChips() {
    const subs = distinctSubs();
    return `<div class="chips">${['All', ...CATS].map(c => `<button class="chip ${S.cat === c ? 'on' : ''}" data-act="cat" data-v="${c}">${c}</button>`).join('')}</div>
      ${subs.length ? `<details class="subs" ${S.subOpen ? 'open' : ''}><summary>Subcategories${S.sub ? ': <b>' + esc(S.sub) + '</b>' : ''}</summary><div class="chips">${subs.map(s => `<button class="chip sub ${S.sub === s ? 'on' : ''}" data-act="sub" data-v="${esc(s)}">${esc(s)}</button>`).join('')}</div></details>` : ''}`;
  }
  const subImg = () => {
    if (!S.sub) return '';
    const b = S.sub.toLowerCase().replace(/[^a-z]/g, '');
    const alt = b.replace(/sandwich/, 'sandwhich');
    const c = [...new Set([b, b + 's', b.replace(/s$/, ''), alt, alt + 's'])].map(x => 'assets/' + x + '.png');
    return `<img class="subimg" src="${c[0]}" data-c="${c.slice(1).join('|')}" alt="" onerror="var n=(this.dataset.c||'').split('|').filter(Boolean);if(n.length){this.src=n.shift();this.dataset.c=n.join('|')}else this.remove()">`;
  };
  views.recipes = () => `<div class="row spread">${pageH('recipes', 'Recipes')}<span id="subimg">${subImg()}</span>${canAdd() ? '<button class="alt" data-go="edit/new">+ New recipe</button>' : ''}</div>
    ${!canAdd() ? '<div class="banner">Ask an admin to add you to a household, and then you can add your own recipes.</div>' : ''}
    <div id="dietchips">${dietChips()}</div>
    <input type="search" id="q" placeholder="Search recipes or ingredients" value="${esc(S.q)}" style="margin-bottom:10px">
    <div id="catchips">${catChips()}</div><div id="rlist">${recipeCards()}</div>`;

  // ================================================================ meal planner
  const pad2 = n => String(n).padStart(2, '0');
  const isoOf = d => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  const dateOf = s => { const p = s.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); };
  const addDays = (s, n) => { const d = dateOf(s); d.setDate(d.getDate() + n); return isoOf(d); };
  const diffDays = (a, b) => Math.round((dateOf(a) - dateOf(b)) / 86400000);
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const FREQ = { daily: 1, weekly: 7, biweekly: 14, monthly: 0 };
  const planHouseholds = () => { const m = new Map(); ((S.user && S.user.households) || []).forEach(h => m.set(h.id, h.name)); if (isAdmin()) (S.households || []).forEach(h => { if (!m.has(h.id)) m.set(h.id, h.name); }); return [...m].map(x => ({ id: x[0], name: x[1] })); };
  const curPlan = () => (S.plans || {})[S.planHid];
  const todayISO = () => isoOf(new Date());
  function loadPlan(hid) {
    if (!S.plans) S.plans = {};
    if (S.plans[hid] || (S.planLoading && S.planLoading[hid])) return;
    if (!S.planLoading) S.planLoading = {};
    S.planLoading[hid] = true;
    rpc('rb_get_plan', { p_token: S.token, p_household_id: hid }).catch(() => ({}))
      .then(p => { S.plans[hid] = Object.assign({ people: 4, frequency: 'weekly', blocks: [], basics: {} }, p || {}); S.plans[hid].blocks = S.plans[hid].blocks || []; S.plans[hid].basics = S.plans[hid].basics || {}; })
      .then(() => { delete S.planLoading[hid]; if (route().name === 'planner') render(); });
  }
  let planTimer = null;
  function savePlan() {
    clearTimeout(planTimer);
    planTimer = setTimeout(() => { const p = curPlan(); if (!p) return; rpc('rb_save_plan', { p_token: S.token, p_household_id: S.planHid, p_plan: p }).catch(e => toast(e.message || 'Could not save the plan')); }, 400);
  }
  const planRecipes = hid => S.recipes.filter(r => (r.categories || []).includes('Dinner'));
  const servNum = r => parseInt(String(r.servings || '').match(/\d+/) || [0], 10);
  const daysFor = (r, people) => { const s = servNum(r); return s ? Math.max(1, Math.min(4, Math.ceil(s / Math.max(1, people)))) : 1; };
  const typeKey = r => ((r.subcategories || [])[0] || '').toLowerCase() || 'recipe:' + r.id;
  const PERISH = new Set(['Animal Proteins', 'Plant-Based Proteins', 'Vegetables', 'Fruits', 'Dairy & Eggs']);
  const perishOf = r => { const s = new Set(); (r.sections || []).forEach(sec => (sec.ingredients || []).forEach(i => { const n = norm(i.name) || guessName(i.text || ''); if (n && !isPantry(n) && PERISH.has(catOf(n))) s.add(groupOf(n).group); })); return s; };
  function dayMap(p) { const m = {}; (p.blocks || []).forEach(b => { for (let k = 0; k < b.n; k++) m[addDays(b.date, k)] = { b, k }; }); return m; }
  function tripKeyOf(p, d) {
    if (p.frequency === 'monthly') return d.slice(0, 7) + '-01';
    const L = FREQ[p.frequency] || 7; if (!p.base) p.base = d;
    return addDays(p.base, Math.floor(diffDays(d, p.base) / L) * L);
  }
  function tripRange(p, key) {
    if (p.frequency === 'monthly') { const d = dateOf(key); return [key, isoOf(new Date(d.getFullYear(), d.getMonth() + 1, 0))]; }
    return [key, addDays(key, (FREQ[p.frequency] || 7) - 1)];
  }
  function placeBlock(p, date, rid, n, manual, mult) {
    const end = addDays(date, n - 1);
    p.blocks = p.blocks.filter(b => { const bEnd = addDays(b.date, b.n - 1); return bEnd < date || b.date > end; });
    p.blocks.push(mult > 1 ? { date, rid, n, manual: !!manual, mult } : { date, rid, n, manual: !!manual });
    p.blocks.sort((x, y) => x.date.localeCompare(y.date));
  }
  // how much of each whole item (onion, package of spinach...) a recipe uses, in whole units
  function needsOf(r, people, mult) {
    const m = new Map();
    (r.sections || []).forEach(sec => (sec.ingredients || []).forEach(i => {
      const nd = needOf(r, i, people, mult); if (!nd || nd.v === null || nd.k === 'raw') return;
      const pk = pkgOf(nd.key); let u = null;
      if (nd.k === 'prod') u = nd.v; else if (pk && pk.k === nd.k) u = nd.v / pk.s;
      if (u) m.set(nd.key, (m.get(nd.key) || 0) + u);
    }));
    return m;
  }
  const wasteOf = x => Math.ceil(x - 1e-6) - x;
  function autoPlan(p) {
    const recs = planRecipes(S.planHid); if (!recs.length) return 0;
    const byId = new Map(S.recipes.map(r => [r.id, r]));
    const first = new Date(S.planMonth.y, S.planMonth.m, 1), last = isoOf(new Date(S.planMonth.y, S.planMonth.m + 1, 0));
    const from = isoOf(first) > todayISO() ? isoOf(first) : todayISO();
    const nmap = new Map(recs.map(r => [r.id, needsOf(r, p.people, 1)]));
    let placed = 0;
    for (let d = from; d <= last; d = addDays(d, 1)) {
      const map = dayMap(p); if (map[d]) continue;
      if (!p.base) p.base = from;
      let run = 0; while (run < 4 && d >= from && addDays(d, run) <= last && !map[addDays(d, run)]) run++;
      const prev = map[addDays(d, -1)], next = map[addDays(d, 1)];
      const prevT = prev && byId.get(prev.b.rid) ? typeKey(byId.get(prev.b.rid)) : null, nextT = next && byId.get(next.b.rid) ? typeKey(byId.get(next.b.rid)) : null;
      const tk = tripKeyOf(p, d), [t0, t1] = tripRange(p, tk), tripNeed = new Map();
      p.blocks.filter(b => b.date >= t0 && b.date <= t1).forEach(b => { const r = byId.get(b.rid); if (r) needsOf(r, p.people, b.mult || 1).forEach((u, k) => tripNeed.set(k, (tripNeed.get(k) || 0) + u)); });
      const wkStart = addDays(d, -((dateOf(d).getDay() + 6) % 7)), wkEnd = addDays(wkStart, 6);
      const typeDays = t => Object.keys(map).filter(k => k >= wkStart && k <= wkEnd && byId.get(map[k].b.rid) && typeKey(byId.get(map[k].b.rid)) === t).length;
      const recent = rid => p.blocks.some(b => b.rid === rid && Math.abs(diffDays(b.date, d)) < 7);
      const uses = rid => p.blocks.filter(b => b.rid === rid).length;
      const score = r => {
        let g = 0; nmap.get(r.id).forEach((u, k) => { const T = tripNeed.get(k) || 0; if (T > 0) g += wasteOf(T) + wasteOf(u) - wasteOf(T + u); });   // waste saved by buying these together
        let h = 0; (d + r.id).split('').forEach(c => { h = (h * 31 + c.charCodeAt(0)) % 997; });
        return Math.min(g, 3) * 2 - uses(r.id) * 4 + h / 1000;   // saving leftovers first, then rotate through every recipe
      };
      const pick = (strict) => recs.filter(r => { const t = typeKey(r), n = Math.min(daysFor(r, p.people), run); return t !== prevT && t !== nextT && (!strict || (!recent(r.id) && typeDays(t) + n <= 3)); }).sort((x, y) => score(y) - score(x))[0];
      const r = pick(true) || pick(false) || recs.filter(x => typeKey(x) !== prevT)[0] || recs[0];
      placeBlock(p, d, r.id, Math.min(daysFor(r, p.people), run), false); placed++;
    }
    return placed;
  }
  function fmtAmt(v) {
    const w = Math.floor(v + 1e-6), f = v - w, opts = [[0, ''], [.25, '1/4'], [.33, '1/3'], [.5, '1/2'], [.67, '2/3'], [.75, '3/4'], [1, '']];
    let best = opts[0], bd = 9; opts.forEach(o => { const dd = Math.abs(f - o[0]); if (dd < bd) { bd = dd; best = o; } });
    let W = w + (best[0] === 1 ? 1 : 0), fr = best[0] === 1 ? '' : best[1];
    return [W || (fr ? '' : 1), fr].filter(x => x !== '').join(' ');
  }
  const UNIT_RE = /(Tbsp|tsp|Cups?|fl oz|oz|lb|g|kg|ml|l|qt|pt|gal|pkg|Cans?|Cloves?|Pinch(?:es)?|Dash(?:es)?|Bunch(?:es)?|Sticks?|Slices?|Sprigs?)\b/i;
  // ---- grocery engine: turns recipe amounts into things you can actually buy
  const WT = { oz: 1, lb: 16, g: 1 / 28.3495, kg: 35.274 };
  const VOLF = { tsp: 1 / 6, tbsp: .5, cup: 8, floz: 1, pt: 16, qt: 32, gal: 128, ml: 1 / 29.5735, l: 33.814 };   // to fl oz
  const SPV = { tsp: 1, tbsp: 3, cup: 48, floz: 6, pt: 96, qt: 192, gal: 768, ml: 1 / 4.9289, l: 202.88 };       // to tsp
  const UWORDS = [[/^(?:tbsps?|tablespoons?)/, 'tbsp'], [/^(?:tsps?|teaspoons?)/, 'tsp'], [/^cups?/, 'cup'], [/^fl\.?\s*oz/, 'floz'], [/^(?:oz|ounces?)/, 'oz'], [/^(?:lbs?|pounds?)/, 'lb'], [/^(?:kg|kilograms?)/, 'kg'], [/^(?:g|grams?)/, 'g'], [/^(?:ml|milliliters?)/, 'ml'], [/^(?:l|liters?|litres?)/, 'l'], [/^(?:qts?|quarts?|quartz)/, 'qt'], [/^(?:pt|pints?)/, 'pt'], [/^gal(?:lons?)?/, 'gal'], [/^cans?/, 'can'], [/^cloves?/, 'clove'], [/^pinch(?:es)?/, 'pinch'], [/^dash(?:es)?/, 'dash'], [/^bunch(?:es)?/, 'bunch'], [/^sticks?/, 'stick'], [/^slices?/, 'slice'], [/^sprigs?/, 'sprig'], [/^box(?:es)?/, 'box'], [/^jars?/, 'jar'], [/^bags?/, 'bag'], [/^(?:packages?|pkgs?|packs?)/, 'pkg'], [/^blocks?/, 'block'], [/^heads?/, 'head'], [/^stalks?/, 'stalk'], [/^bulbs?/, 'head']];
  const NUMRE = '(?:\\d+\\s+\\d+\\/\\d+|\\d+\\/\\d+|\\d*\\.\\d+|\\d+[½¼¾⅓⅔]?|[½¼¾⅓⅔])';
  const UFRAC = { '½': .5, '¼': .25, '¾': .75, '⅓': 1 / 3, '⅔': 2 / 3 };
  function toNum(s) {
    s = String(s).trim(); let m;
    if ((m = s.match(/^(\d+)\s+(\d+)\/(\d+)$/))) return +m[1] + m[2] / m[3];
    if ((m = s.match(/^(\d+)\/(\d+)$/))) return m[1] / m[2];
    if ((m = s.match(/^(\d+)([½¼¾⅓⅔])$/))) return +m[1] + UFRAC[m[2]];
    if (UFRAC[s]) return UFRAC[s];
    return parseFloat(s) || 0;
  }
  const unitFix = u => ({ 'fl oz': 'floz' }[u.toLowerCase()] || u.toLowerCase());
  // "3-4 Cups" uses the high end so you never run short
  function parseIng(text) {
    const t = fmtIng(text).replace(/^Optional:\s*/i, '');
    let m = t.match(/^(\d+)\s+(\d+(?:\.\d+)?)\s*oz\s+cans?\b/i);
    if (m) return { v: +m[1], u: 'can', size: { v: +m[2], u: 'oz' } };
    m = t.match(new RegExp('^(' + NUMRE + ')(?:\\s*(?:-|–|to)\\s*(' + NUMRE + '))?\\s*', 'i'));
    if (!m) return { v: null, u: '' };
    const v = toNum(m[2] || m[1]); let rest = t.slice(m[0].length), size = null;
    const pre = new RegExp('^\\(\\s*(' + NUMRE + ')\\s*(oz|g|fl oz|lb|ml)\\s*\\)\\s*', 'i');
    let pm = rest.match(pre); if (pm) { size = { v: toNum(pm[1]), u: unitFix(pm[2]) }; rest = rest.slice(pm[0].length); }
    const rl = rest.toLowerCase(); let u = '', len = 0;
    for (const [re, x] of UWORDS) { const k = rl.match(re); if (k && !/^[a-z]/.test(rl.slice(k[0].length))) { u = x; len = k[0].length; break; } }
    if (u && !size) { pm = rest.slice(len).trim().match(pre); if (pm) size = { v: toNum(pm[1]), u: unitFix(pm[2]) }; }
    return { v, u, size };
  }
  // ounces per cup, for solids that are bought by weight
  const DENS = [[/almond flour/, 3.4], [/semolina/, 5.6], [/flour/, 4.25], [/powdered sugar|confectioner/, 4], [/brown sugar/, 7.5], [/sugar/, 7], [/cornstarch/, 4.5], [/butter/, 8], [/sour cream|yogurt|mayo/, 8.5], [/tahini|peanut butter|almond butter/, 9], [/honey|syrup|molasses/, 12], [/rice|quinoa/, 6.5], [/lentil/, 7], [/oats/, 3], [/pine nuts/, 5], [/hemp/, 5.5], [/nutritional yeast/, 2.4], [/chickpea|bean/, 6.5], [/parmesan|parmigiano|romano/, 3.5], [/cheese|mozzarella|cheddar|jack/, 4], [/nut|almond|walnut|pecan/, 4.5], [/pasta|noodle|macaroni|spaghetti/, 3.5], [/breadcrumb/, 4], [/cocoa/, 3], [/tomato paste/, 8.5]];
  const LIQ_RE = /\b(milk|cream|broth|stock|juice|vinegar|wine|water|half and half|buttermilk)\b/, NOTLIQ_RE = /sour cream|cream cheese|ice cream|cream of tartar/;
  const LEAFY_RE = /spinach|basil|cilantro|parsley|kale|arugula|lettuce|mint|dill|chive/;
  const PCOUNT = [[/onion|shallot/, 1], [/leek/, 1], [/potato/, 1], [/bell pepper/, 1], [/carrot/, 2], [/celery/, 2], [/zucchini|squash|eggplant/, .5], [/tomato/, 1]];   // items per cup chopped
  const CT_UNITS = ['can', 'box', 'jar', 'bag', 'pkg', 'block', 'bunch', 'head', 'stick', 'slice', 'sprig', 'stalk', 'clove'];
  // sold only in these sizes (kept behind the scenes)
  const PKG = [[/spinach/, { s: 10, k: 'wt', t: 'bag' }], [/basil/, { s: 5, k: 'wt', t: 'container' }], [/mozzarella/, { s: 8, k: 'wt', t: 'bag' }], [/tor+illa (?:strips|chips)/, { s: 11, k: 'wt', t: 'bag' }], [/^honey$/, { s: 12, k: 'wt', t: 'jar' }], [/heavy (?:whipping )?cream/, { s: 16, k: 'vol', t: 'carton' }], [/(?:broth|stock)/, { s: 32, k: 'vol', t: 'box' }], [/pita|pitta/, { s: 6, k: 'ct', t: 'pack' }]];
  const PERSERV = [[/mozzarella/, { k: 'wt', v: 1 }], [/^honey$/, { k: 'wt', v: 21 / 28.3495 }], [/tor+illa (?:strips|chips)/, { k: 'wt', v: 28 / 28.3495 }], [/pita|pitta/, { k: 'ct', v: 1, label: 'pita' }]];
  const CT_SIZE = [[/marinara|pasta sauce/, '24 oz']];
  const pkgOf = key => { for (const [re, d] of PKG) if (re.test(key)) return d; return null; };
  const rowKeyOf = c => /^(?:white |yellow |sweet |spanish )?onions?$/.test(c) ? 'onion' : /^(?:shallots?|red onions?)$/.test(c) ? 'shallot' : c;
  const ROWLABEL = { onion: 'Onion (white or yellow)', shallot: 'Shallot or Red Onion' };
  const isProduce = c => c === 'Vegetables' || c === 'Fruits';
  function needOf(r, i, people, mult) {
    const n = norm(i.name) || guessName(i.text || ''); if (!n || isPantry(n)) return null;
    const cat = catOf(n); let c = canon(n);
    if (isProduce(cat) && !/(?:us|ss)$/.test(c)) c = /(?:ch|sh|x|o)es$/.test(c) ? c.replace(/es$/, '') : c.replace(/s$/, '');
    const key = rowKeyOf(c), f = mult || 1;
    const pr = parseIng(i.text || ''), vt = fmtIng(i.text || '').toLowerCase();
    const vm = vt.match(/(white|yellow|sweet|red) onion|shallot/);
    const base = { key, variety: vm ? vm[0] : null, name: c };
    if (pr.v === null) {
      if (!(r.subcategories || []).some(s => /condiment/i.test(s))) for (const [re, ps] of PERSERV) if (re.test(c)) { const sv = (servNum(r) || people || 4) * f; return Object.assign(base, { k: ps.k, v: ps.v * sv, label: ps.label || '' }); }
      return Object.assign(base, { k: 'raw', v: null, u: '' });
    }
    const v = pr.v * f, u = pr.u;
    if (WT[u]) return Object.assign(base, { k: 'wt', v: v * WT[u] });
    if (u === 'pinch' || u === 'dash') return Object.assign(base, { k: 'sp', v: v / 8 });
    if (SPV[u]) {
      const cups = v * SPV[u] / 48;
      if (cat === 'Spices & Herbs') return Object.assign(base, { k: 'sp', v: v * SPV[u] });
      if (isProduce(cat) || LEAFY_RE.test(c)) {
        if (LEAFY_RE.test(c)) return Object.assign(base, { k: 'wt', v: cups });
        if (/garlic/.test(c)) return Object.assign(base, { k: 'ct', v: v * SPV[u], label: 'clove' });
        for (const [re, per] of PCOUNT) if (re.test(c)) return Object.assign(base, { k: 'prod', v: cups * per });
        return Object.assign(base, { k: 'raw', v, u });
      }
      if (LIQ_RE.test(c) && !NOTLIQ_RE.test(c)) return Object.assign(base, { k: 'vol', v: v * VOLF[u] });
      for (const [re, d] of DENS) if (re.test(c)) return Object.assign(base, { k: 'wt', v: cups * d });
      return Object.assign(base, { k: 'raw', v, u });
    }
    if (u === 'head' && /garlic/.test(c)) return Object.assign(base, { k: 'ct', v: v * 10, label: 'clove' });
    if (CT_UNITS.includes(u)) {
      let label = u; if (pr.size) label += ' (' + pr.size.v + ' ' + (pr.size.u === 'floz' ? 'fl oz' : pr.size.u) + ')';
      else for (const [re, sz] of CT_SIZE) if (re.test(c)) label += ' (' + sz + ')';
      return Object.assign(base, { k: 'ct', v, label });
    }
    if (/\beggs?\b/.test(c)) return Object.assign(base, { k: 'ct', v, label: 'egg' });
    if (/garlic/.test(c)) return Object.assign(base, { k: 'ct', v, label: 'clove' });
    if (isProduce(cat)) return Object.assign(base, { k: 'prod', v });
    return Object.assign(base, { k: 'ct', v, label: '' });
  }
  const r1 = x => String(Math.round(x * 10) / 10).replace(/\.0$/, '');
  const fmtWt = oz => oz >= 16 ? r1(oz) + ' oz (' + r1(oz / 16) + ' lb, ' + Math.round(oz * 28.3495) + ' g)' : r1(oz) + ' oz (' + Math.round(oz * 28.3495) + ' g)';
  const fmtVol = fl => r1(fl) + ' fl oz (' + Math.round(fl * 29.5735) + ' ml)';
  function fmtSp(t) {
    const tb = Math.floor(t / 3 + 1e-6), rest = t - tb * 3, parts = [];
    if (tb) parts.push(fmtAmt(tb) + ' Tbsp');
    if (rest > .06) parts.push((rest < .2 ? '1/8' : fmtAmt(rest)) + ' tsp');
    return parts.join(' ') || '1/8 tsp';
  }
  const plural = (n, w) => !w ? '' : n > 1 ? w.replace(/^(\S+)/, a => /(?:ch|sh|x|s)$/.test(a) ? a + 'es' : a + 's') : w;
  function rowText(row) {
    const parts = [], pk = pkgOf(row.key);
    if (pk && row[pk.k] > 0 && pk.k !== 'ct') {
      const tot = row[pk.k], nPk = Math.ceil(tot / pk.s - 1e-6), unit = pk.k === 'wt' ? 'oz' : 'fl oz';
      parts.push(nPk + ' × ' + pk.s + ' ' + unit + ' ' + pk.t + (nPk > 1 ? (/x$|s$/.test(pk.t) ? 'es' : 's') : '') + ' <small>(using ' + (pk.k === 'wt' ? r1(tot) + ' oz' : r1(tot) + ' fl oz') + ', ' + r1(nPk * pk.s - tot) + ' ' + unit + ' left)</small>');
    } else {
      if (row.wt) parts.push(fmtWt(row.wt));
      if (row.vol) parts.push(fmtVol(row.vol));
    }
    if (row.sp) parts.push(fmtSp(row.sp));
    if (row.prod) { const nb = Math.ceil(row.prod - 1e-6); parts.push('× ' + nb + (Math.abs(nb - row.prod) > .05 ? ' <small>(need ' + fmtAmt(row.prod) + ')</small>' : '')); }
    Object.keys(row.ct).forEach(l => {
      const cnt = row.ct[l], p2 = pkgOf(row.key);
      if (p2 && p2.k === 'ct') { const nPk = Math.ceil(cnt / p2.s - 1e-6); parts.push(nPk + ' × ' + p2.t + ' of ' + p2.s + ' <small>(using ' + r1(cnt) + ')</small>'); }
      else parts.push('At least ' + r1(Math.ceil(cnt - 1e-6)) + (l ? ' ' + (l === 'egg' ? 'eggs' : plural(Math.ceil(cnt - 1e-6), l)) : '') + (l === 'clove' && /garlic/.test(row.key) ? ' <small>(about ' + Math.ceil(cnt / 10 - 1e-6) + ' head' + (cnt > 10 ? 's' : '') + ')</small>' : ''));
    });
    Object.keys(row.raw).forEach(u => { if (row.raw[u]) parts.push(fmtAmt(row.raw[u]) + (u ? ' ' + ({ tbsp: 'Tbsp', tsp: 'tsp', cup: row.raw[u] > 1 ? 'cups' : 'cup', floz: 'fl oz' }[u] || u) : '')); });
    return parts.join(' + ');
  }
  function buildList(p, tripKey) {
    const [t0, t1] = tripRange(p, tripKey), rows = new Map(), byId = new Map(S.recipes.map(r => [r.id, r]));
    const meals = p.blocks.filter(b => b.date >= t0 && b.date <= t1);
    meals.forEach(b => { const r = byId.get(b.rid); if (!r) return;
      (r.sections || []).forEach(sec => (sec.ingredients || []).forEach(i => {
        const nd = needOf(r, i, p.people, b.mult); if (!nd) return;
        let row = rows.get(nd.key); if (!row) rows.set(nd.key, row = { key: nd.key, label: ROWLABEL[nd.key] || '', wt: 0, vol: 0, sp: 0, prod: 0, ct: {}, raw: {}, uses: [] });
        if (nd.k === 'raw') { if (nd.v !== null) row.raw[nd.u] = (row.raw[nd.u] || 0) + nd.v; }
        else if (nd.k === 'ct') row.ct[nd.label || ''] = (row.ct[nd.label || ''] || 0) + nd.v;
        else row[nd.k] += nd.v;
        row.uses.push({ date: b.date, rid: r.id, rname: r.name, variety: nd.variety, v: nd.v, k: nd.k });
      })); });
    (((p.basics || {})[tripKey] || {}).items || []).forEach(x => { if (!rows.has(x)) rows.set(x, { key: x, label: '', wt: 0, vol: 0, sp: 0, prod: 0, ct: {}, raw: {}, uses: [] }); });
    const items = [...rows.values()].map(row => {
      const names = [...new Set(row.uses.map(u => u.rname))];
      const vs = [...new Set(row.uses.map(u => u.variety).filter(Boolean))];
      const note = (ROWLABEL[row.key] && names.length > 1 && vs.length > 1) ? 'Used in ' + names.join(', ') + '. Buy one kind (' + vs[0] + ') and use it in all of them.' : '';
      return Object.assign(row, { text: rowText(row), note });
    });
    return { items, meals: meals.length };
  }
  const amtText = it => it.text;
  // when two recipes in a trip name different onions, tell the later one to use the first one's
  function swapNotes(p, block) {
    const tk = tripKeyOf(p, block.date), L = buildList(p, tk), out = [];
    L.items.forEach(row => { if (!ROWLABEL[row.key]) return;
      const us = row.uses.slice().sort((a, b) => a.date.localeCompare(b.date)), f = us[0];
      us.forEach(u => { if (u.rid === block.rid && u.date === block.date && f && f.rid !== u.rid && f.variety && u.variety && f.variety !== u.variety) out.push('Use the ' + f.variety + ' from ' + f.rname + '.'); });
    });
    return [...new Set(out)];
  }
  function showList(tripKey) {
    const p = curPlan(), [t0, t1] = tripRange(p, tripKey), L = buildList(p, tripKey);
    const ck = new Set(JSON.parse(lsGet('rb_plchk_' + S.planHid + '_' + tripKey) || '[]'));
    p.have = p.have || {}; const have = new Set(p.have[tripKey] || []);
    const bycat = {}; L.items.forEach(it => { const c = catOf(it.key) || 'Pantry & Other'; (bycat[c] = bycat[c] || []).push(it); });
    const row = it => `<div class="gl-item ${have.has(it.key) ? 'have' : ''}"><input type="checkbox" class="gl-got" data-k="${esc(it.key)}" aria-label="Got it" ${ck.has(it.key) ? 'checked' : ''} ${have.has(it.key) ? 'disabled' : ''}><span class="gl-name"><b>${esc(it.label || disp(it.key))}</b>${amtText(it) ? ' <span class="muted">' + amtText(it) + '</span>' : ''}${it.note ? '<br><span class="muted small">' + esc(it.note) + '</span>' : ''}</span><label class="gl-have"><input type="checkbox" data-have="${esc(it.key)}" ${have.has(it.key) ? 'checked' : ''}> In cupboard</label></div>`;
    const html = FCATS.filter(c => bycat[c]).map(c => `<h4 class="gl-cat">${esc(c)}</h4>` + bycat[c].sort((x, y) => x.key.localeCompare(y.key)).map(row).join('')).join('');
    const old = document.querySelector('.modal'); if (old) old.remove();
    const m = document.createElement('div'); m.className = 'modal';
    m.innerHTML = `<div class="modal-card"><h3>Grocery list</h3><p class="muted small">${esc(tripLabel(t0, t1))} &middot; ${L.meals} meal${L.meals === 1 ? '' : 's'}. Tick "In cupboard" for anything you already have, and tick the round box as you shop.</p>${html || '<p class="muted">Nothing to buy yet.</p>'}<div class="row" style="margin-top:12px"><button type="button" class="alt" data-copy="1">Copy list</button><button type="button" class="ghost" data-close="1">Close</button></div></div>`;
    m.addEventListener('click', e => { e.stopPropagation(); if (e.target === m || e.target.dataset.close) return m.remove();
      if (e.target.dataset.copy) { const txt = L.items.filter(it => !have.has(it.key)).map(it => '- ' + (it.label || disp(it.key)) + (amtText(it) ? ' ' + amtText(it).replace(/<[^>]+>/g, '') : '')).join('\n'); try { navigator.clipboard.writeText(txt); toast('Copied'); } catch (x) { toast('Could not copy'); } } });
    m.addEventListener('change', e => {
      const k = e.target.dataset.k, hk = e.target.dataset.have;
      if (k) { e.target.checked ? ck.add(k) : ck.delete(k); lsSet('rb_plchk_' + S.planHid + '_' + tripKey, JSON.stringify([...ck])); return; }
      if (hk) {
        e.target.checked ? have.add(hk) : have.delete(hk); p.have[tripKey] = [...have]; savePlan();
        const rowEl = e.target.closest('.gl-item'); rowEl.classList.toggle('have', e.target.checked); rowEl.querySelector('.gl-got').disabled = e.target.checked;
      }
    });
    document.body.appendChild(m);
  }
  const tripLabel = (a, b) => { const A = dateOf(a), B = dateOf(b); return MONTHS[A.getMonth()].slice(0, 3) + ' ' + A.getDate() + (a === b ? '' : ' - ' + MONTHS[B.getMonth()].slice(0, 3) + ' ' + B.getDate()); };
  function askBasics(tripKey) {
    const p = curPlan(), old = document.querySelector('.modal'); if (old) old.remove();
    const m = document.createElement('div'); m.className = 'modal';
    m.innerHTML = `<div class="modal-card"><h3>Before the list</h3><p>Do you need salt, pepper or cooking oil on this trip? I'll only ask this once per trip.</p><div class="chips" style="margin:8px 0"><label class="chip"><input type="checkbox" data-b="salt"> Salt</label><label class="chip"><input type="checkbox" data-b="black pepper"> Pepper</label><label class="chip"><input type="checkbox" data-b="olive oil"> Cooking oil</label></div><div class="row"><button type="button" data-go-list="1">Show my list</button></div></div>`;
    m.addEventListener('click', e => { e.stopPropagation(); if (e.target.dataset.goList) { const items = [...m.querySelectorAll('[data-b]:checked')].map(x => x.dataset.b); p.basics[tripKey] = { items }; savePlan(); m.remove(); showList(tripKey); } });
    document.body.appendChild(m);
  }
  function dayModal(date) {
    const p = curPlan(), recs = planRecipes(S.planHid), cur = dayMap(p)[date];
    const old = document.querySelector('.modal'); if (old) old.remove();
    const m = document.createElement('div'); m.className = 'modal';
    const list = q => recs.filter(r => !q || r.name.toLowerCase().includes(q)).map(r => `<button type="button" class="chip" data-r="${esc(r.id)}">${esc(r.name)}${daysFor(r, p.people) > 1 ? ' (' + daysFor(r, p.people) + ' days)' : ''}</button>`).join('') || '<p class="muted">No dinner recipes found.</p>';
    m.innerHTML = `<div class="modal-card"><h3>${esc(tripLabel(date, date))}</h3>${cur ? swapNotes(p, Object.assign({ date: cur.b.date, rid: cur.b.rid }, {})).map(x => '<p class="muted small" style="margin:0 0 6px">' + esc(x) + '</p>').join('') : ''}<input type="search" id="plq" placeholder="Search dinners" style="margin-bottom:8px"><div class="chips modal-list" id="pllist">${list('')}</div>${cur ? `<div style="margin-top:10px"><b>Make more</b> <span class="muted small">(more days, bigger grocery amounts)</span><div class="row" style="margin-top:6px">${[1, 2, 3, 4].map(x => `<button type="button" class="${(cur.b.mult || 1) === x ? '' : 'ghost'} tiny" data-mult="${x}">${x === 1 ? 'Single' : x === 2 ? 'Double' : x === 3 ? 'Triple' : 'Quadruple'}</button>`).join('')}</div></div>` : ''}<div class="row" style="margin-top:12px">${cur ? '<button type="button" class="ghost" data-clear="1">Clear this meal</button>' : ''}<button type="button" class="ghost" data-close="1">Cancel</button></div></div>`;
    m.addEventListener('input', e => { if (e.target.id === 'plq') m.querySelector('#pllist').innerHTML = list(e.target.value.trim().toLowerCase()); });
    m.addEventListener('click', e => {
      e.stopPropagation();
      if (e.target === m || e.target.dataset.close) return m.remove();
      if (e.target.dataset.clear) { p.blocks = p.blocks.filter(b => b !== cur.b); m.remove(); savePlan(); return render(); }
      if (e.target.dataset.mult && cur) {
        const x = Number(e.target.dataset.mult), r = S.recipes.find(z => z.id === cur.b.rid); if (!r) return;
        const st = cur.b.date, map = dayMap(p); let run = 0;
        while (run < 28 && (!map[addDays(st, run)] || map[addDays(st, run)].b === cur.b)) run++;
        const want = daysFor(r, p.people) * x, n = Math.max(1, Math.min(want, run));
        p.blocks = p.blocks.filter(z => z !== cur.b);
        placeBlock(p, st, r.id, n, true, x); m.remove(); savePlan(); render();
        if (n < want) toast('Only ' + n + ' free day' + (n === 1 ? '' : 's') + ' in a row - clear later meals to make room.');
        return;
      }
      const b = e.target.closest('[data-r]'); if (!b) return;
      const r = S.recipes.find(x => x.id === b.dataset.r); if (!p.base) p.base = date;
      let run = 0; const map = dayMap(p); while (run < 4 && (!map[addDays(date, run)] || (cur && map[addDays(date, run)].b === cur.b))) run++;
      if (cur) p.blocks = p.blocks.filter(x => x !== cur.b);
      placeBlock(p, date, r.id, Math.max(1, Math.min(daysFor(r, p.people), run)), true); m.remove(); savePlan(); render();
    });
    document.body.appendChild(m);
  }
  views.planner = () => {
    const hhs = planHouseholds();
    const head = pageH('planner', 'Meal planner');
    if (!hhs.length) return head + '<div class="banner">Ask an admin to add you to a household to use the meal planner.</div>';
    if (!S.planHid || !hhs.some(h => h.id === S.planHid)) S.planHid = hhs[0].id;
    const now = new Date(); if (!S.planMonth) S.planMonth = { y: now.getFullYear(), m: now.getMonth() };
    const p = curPlan(); if (!p) { loadPlan(S.planHid); return head + '<p class="muted">Loading...</p>'; }
    const { y, m } = S.planMonth, byId = new Map(S.recipes.map(r => [r.id, r])), map = dayMap(p), first = new Date(y, m, 1), dim = new Date(y, m + 1, 0).getDate();
    let cells = '';
    for (let i = 0; i < first.getDay(); i++) cells += '<span class="cell empty"></span>';
    for (let d = 1; d <= dim; d++) {
      const iso = y + '-' + pad2(m + 1) + '-' + pad2(d), e = map[iso], r = e && byId.get(e.b.rid);
      const dow = new Date(y, m, d).getDay(), nx = e && map[addDays(iso, 1)] && map[addDays(iso, 1)].b === e.b;
      const links = e ? `${e.k && dow !== 0 ? '<i class="lk l"></i>' : ''}${nx && dow !== 6 ? '<i class="lk r"></i>' : ''}${e.k ? '<i class="lkdot"></i>' : ''}` : '';
      cells += `<button type="button" class="cell ${e ? 'filled' + (e.k ? ' cont' : '') : ''} ${iso === todayISO() ? 'today' : ''}" data-act="pl-day" data-d="${iso}"><span class="dn">${d}</span>${r && !e.k ? `<span class="mn">${esc(r.name)}</span>` : ''}${links}</button>`;
    }
    const tl = {}; p.blocks.forEach(b => { const k = tripKeyOf(p, b.date); (tl[k] = tl[k] || []).push(b); });
    const tripHtml = Object.keys(tl).sort().map(k => { const [a, b2] = tripRange(p, k); return `<div class="card"><div class="row spread"><div><b>${esc(tripLabel(a, b2))}</b><div class="muted small">${tl[k].map(b => esc((byId.get(b.rid) || {}).name || '?')).join(', ')}</div></div><button class="alt tiny" data-act="pl-list" data-t="${k}">Grocery list</button></div></div>`; }).join('');
    return `${head}
      ${hhs.length > 1 ? `<select id="pl-hh" style="margin-bottom:10px">${hhs.map(h => `<option value="${esc(h.id)}" ${h.id === S.planHid ? 'selected' : ''}>${esc(h.name)}</option>`).join('')}</select>` : ''}
      <div class="card"><div class="row spread"><span>People eating</span><span class="qs"><button type="button" class="qb" data-act="pl-people" data-d="-1">&minus;</button><b class="qn">${p.people}</b><button type="button" class="qb" data-act="pl-people" data-d="1">+</button></span></div>
        <div class="row spread" style="margin-top:8px"><span>Grocery shopping</span><select id="pl-freq">${Object.keys(FREQ).map(f => `<option value="${f}" ${p.frequency === f ? 'selected' : ''}>${f[0].toUpperCase() + f.slice(1)}</option>`).join('')}</select></div>
        <div class="row" style="margin-top:10px"><button data-act="pl-auto">Auto-plan this month</button><button class="ghost" data-act="pl-clear">Clear auto meals</button></div></div>
      <div class="row spread" style="margin:10px 0"><button class="ghost tiny" data-act="pl-month" data-d="-1">&larr;</button><h2 style="margin:0">${MONTHS[m]} ${y}</h2><button class="ghost tiny" data-act="pl-month" data-d="1">&rarr;</button></div>
      <div class="cal"><span class="wd">S</span><span class="wd">M</span><span class="wd">T</span><span class="wd">W</span><span class="wd">T</span><span class="wd">F</span><span class="wd">S</span>${cells}</div>
      <p class="muted small">Tap a day to pick a dinner. A recipe covers as many days as its servings last.</p>
      ${tripHtml ? '<h2>Shopping trips</h2>' + tripHtml : ''}`;
  };

  // ---- ingredient checklist (shared by recipes and combos)
  function swapUI(r, i) {
    const g = groupOf(i.name || guessName(i.text)).group;
    const custom = i.alt && (i.alts || []).length ? [...new Set(i.alts.map(canon))].map(l => ENTRY[l]).filter(Boolean) : null;
    const opts = custom || SWAPS[g];
    if (!opts || (!custom && opts.length < 2)) return '';
    const key = r.id + '|' + i.id, cur = S.swaps[key] || '';
    const opt = o => `<option value="${esc(o.label)}" ${cur === o.label ? 'selected' : ''}>${esc(disp(o.label))}${o.flag === 'm' ? ' (meat)' : ''}</option>`;
    let body;
    if (opts.some(o => o.group === 'protein')) {
      const by = {}; opts.forEach(o => (by[animalOf(o.label)] = by[animalOf(o.label)] || []).push(o));
      body = Object.keys(by).sort((a, b) => (a === 'zzz') - (b === 'zzz') || a.localeCompare(b))
        .map(a => `<optgroup label="${a === 'zzz' ? 'Other' : esc(cap(a))}">${by[a].sort((x, y) => x.label.localeCompare(y.label)).map(opt).join('')}</optgroup>`).join('');
    } else body = opts.map(opt).join('');
    return `<select class="swap" data-swap="${esc(key)}" aria-label="Swap ingredient"><option value="">${cur ? 'Use original' : 'Swap ingredient'}</option>${body}</select>`;
  }
  // Ingredients can be typed in any order; the recipe page groups them by category, spices and herbs last.
  function ingList(r, sec) {
    const items = (sec.ingredients || []).map((i, idx) => ({ i, idx, c: FCATS.indexOf(catOf(i.name || guessName(i.text))) }));
    items.sort((x, y) => (x.c - y.c) || (x.idx - y.idx));
    const many = new Set(items.map(x => x.c)).size > 1;
    let html = '<ul class="ing-list">', last = null;
    items.forEach(({ i, c }) => {
      if (many && c !== last) { html += `<li class="ing-cat">${esc(FCATS[c] || 'Other')}</li>`; last = c; }
      const k = r.id + '|' + i.id, sw = S.swaps[k];
      html += `<li><label><input type="checkbox" data-key="${esc(k)}" ${S.checks.has(k) ? 'checked' : ''}><span>${ingHtml(i.text)}${sw ? ` <span class="swapped">→ ${esc(disp(sw))}</span>` : ''}${isAdmin() && i.required && !isPantry(i.name) ? ` <span class="star">${ic('star', '★')} required</span>` : ''}</span></label>${swapUI(r, i)}</li>`;
    });
    return html + '</ul>';
  }
  const steps = d => (d && d.length) ? `<ol class="steps">${d.map(s => `<li>${esc(fmtStep(s))}</li>`).join('')}</ol>` : '<p class="muted">No directions yet.</p>';
  const paras = t => String(t || '').split('\n').filter(Boolean).map(p => `<p>${esc(p)}</p>`).join('');
  function meatSwapUsed(r) {
    return (r.sections || []).some(sec => (sec.ingredients || []).some(i => {
      const sw = S.swaps[r.id + '|' + i.id]; return sw && ENTRY[sw] && ENTRY[sw].flag === 'm';
    }));
  }

  // ---- reviews
  const canContribute = () => isAdmin() || myHH().length > 0;
  const STAR_FB = { on: '★', five: '★', off: '☆' };
  const starImg = (kind, cls) => {
    const f = { on: 'star.png', five: '5star.png', off: 'grey-star.png' }[kind];
    return `<img class="${cls || 'sico'}" src="assets/${f}" alt="" onerror="this.outerHTML='<span class=&quot;emo star-${kind}&quot;>${STAR_FB[kind]}</span>'">`;
  };
  const starRow = (n, btn) => [1, 2, 3, 4, 5].map(i => {
    const img = starImg(i <= n ? (i === 5 ? 'five' : 'on') : 'off');
    return btn ? `<button type="button" class="starbtn" data-act="rv-star" data-n="${i}" aria-label="${i} star${i > 1 ? 's' : ''}">${img}</button>` : img;
  }).join('');
  function reviewsHtml(r) {
    const list = S.reviews[r.id];
    if (!list) {
      if (!S.revLoading) S.revLoading = {};
      if (!S.revLoading[r.id]) {
        S.revLoading[r.id] = true;
        rpc('rb_get_reviews', { p_token: S.token, p_recipe_id: r.id }).then(x => { S.reviews[r.id] = x; }).catch(() => { S.reviews[r.id] = []; })
          .then(() => { delete S.revLoading[r.id]; if (location.hash === '#/recipe/' + r.id) render(); });
      }
      return '<div class="card"><h3>Reviews</h3><p class="muted">Loading...</p></div>';
    }
    const mine = list.find(x => x.mine);
    const avg = list.length ? (list.reduce((s, x) => s + x.rating, 0) / list.length).toFixed(1) : '';
    const form = myHH().length ? `<form id="f-review" data-rating="${mine ? mine.rating : 0}" data-recipe="${esc(r.id)}" style="margin-top:10px">
        <div class="stars" id="rv-stars">${starRow(mine ? mine.rating : 0, true)}</div>
        <textarea id="rv-comment" rows="3" maxlength="1000" placeholder="How did it turn out? (optional)">${esc(mine ? mine.comment || '' : '')}</textarea>
        <button type="submit">${mine ? 'Update my review' : 'Post review'}</button></form>`
      : '<p class="muted small" style="margin-top:8px">Ask an admin to add you to a household to leave reviews.</p>';
    return `<div class="card reviews"><h3>Reviews${list.length ? ` <span class="muted small">${avg} average from ${list.length}</span>` : ''}</h3>
      ${list.length ? list.map(x => `<div class="review"><div class="row spread"><span class="stars">${starRow(x.rating)}</span>${(x.mine || isAdmin()) ? `<button class="ghost tiny" data-act="rv-del" data-id="${esc(x.id)}" data-r="${esc(r.id)}">Delete</button>` : ''}</div>
        <div class="small"><b>${esc(x.username)}</b>${(x.households || []).length ? ` <span class="muted">(${x.households.map(esc).join(', ')})</span>` : ''}</div>
        ${x.comment ? `<p style="margin:4px 0 0">${esc(x.comment)}</p>` : ''}</div>`).join('') : '<p class="muted">No reviews yet.</p>'}
      ${form}</div>`;
  }

  // ---- print (Letter, follows the two Figma templates)
  const imgOk = src => new Promise(res => { const i = new Image(); i.onload = () => res(true); i.onerror = () => res(false); i.src = src; });
  function prFill(regs, paras, more) {
    const fits = t => t.scrollHeight <= t.clientHeight + 1;
    let ri = 0; const q = paras.slice();
    while (q.length) {
      if (ri >= regs.length) { if (!more) break; const nr = more(); if (!nr || !nr.length) break; regs = regs.concat(nr); }
      const t = regs[ri], p = q.shift();
      const el = document.createElement('p'); el.className = 'pr-p ' + (p.cls || '') + (p.cont ? ' cont' : ''); el.textContent = p.t;
      t.appendChild(el);
      if (p.cls === 'pr-sec' && q.length) {   // keep a heading together with the line under it
        const pr = document.createElement('p'); pr.className = 'pr-p'; pr.textContent = q[0].t.split(' ')[0]; t.appendChild(pr);
        const ok = fits(t); t.removeChild(pr);
        if (!ok) { t.removeChild(el); q.unshift(p); ri++; continue; }
      }
      if (fits(t)) continue;
      const w = p.t.split(' '); let lo = 0, hi = w.length - 1;
      while (lo < hi) { const m = Math.ceil((lo + hi) / 2); el.textContent = w.slice(0, m).join(' '); if (fits(t)) lo = m; else hi = m - 1; }
      if (lo === 0) { t.removeChild(el); q.unshift(p); ri++; continue; }
      el.textContent = w.slice(0, lo).join(' ');
      q.unshift({ t: w.slice(lo).join(' '), cls: p.cls, cont: true }); ri++;
    }
    return q;
  }
  async function printRecipe(r) {
    const old = document.getElementById('print-root'); if (old) old.remove();
    const root = document.createElement('div'); root.id = 'print-root'; document.body.appendChild(root);
    try { await document.fonts.load('20px "Momo Signature"'); await document.fonts.load('12px Nunito'); await document.fonts.ready; } catch (e) { }
    const [hasBul, hasWm] = await Promise.all([imgOk('assets/print-bullet.png'), imgOk('assets/print-watermark.png')]);
    if (!hasBul) root.classList.add('nobul');
    const IN = 96, ROW = 0.4;
    const img = (src, st, cls) => `<img class="${cls || ''}" src="assets/${src}" style="${st}" alt="" onerror="this.style.display='none'">`;
    const wm = hasWm ? img('print-watermark.png', 'left:4.25in;top:5.9in;width:4.4in;transform:translate(-50%,-50%)', 'pr-wm') : '';
    const mkPage = html => { const d = document.createElement('div'); d.className = 'pp'; d.innerHTML = wm + html; root.appendChild(d); return d; };
    const region = (pg, x, y, w, rows, lines) => {
      const g = document.createElement('div'); g.className = 'pr-rg'; g.style.cssText = `left:${x}in;top:${y}in;width:${w}in;height:${rows * ROW}in`;
      let h = ''; if (lines !== false) for (let k = 1; k <= rows; k++) h += `<i class="pr-ln" style="top:${k * ROW}in"></i>`;
      g.innerHTML = h + '<div class="pr-t"></div>'; pg.appendChild(g); return g.querySelector('.pr-t');
    };
    const multi = (r.sections || []).length > 1;
    // ingredients
    const ing = [], dir = [];
    (r.sections || []).forEach((sec, si) => {
      if (multi) { dir.push({ t: (sec.title || 'Section ' + (si + 1)) + ':', cls: 'pr-sec' }); }
      (sec.ingredients || []).forEach(i => ing.push({ t: fmtIng(i.text), cls: 'ing' }));
      (sec.directions || []).forEach((d, di) => dir.push({ t: (di + 1) + '. ' + fmtStep(d), cls: 'step' }));
    });
    const total = [r.prep_time && 'Prep ' + r.prep_time, r.cook_time && 'Cook ' + r.cook_time].filter(Boolean).join(' · ');
    const p1 = mkPage(`
      <div class="pr-title"><span class="pr-tl">Crèmcipe Recipe</span><div class="pr-name">${esc(r.name)}</div></div>
      <div class="pr-meta" style="left:.34in;top:1.2in"><span>Serves:</span><b style="width:1in">${esc(r.servings || '')}</b></div>
      <div class="pr-meta" style="left:2.25in;top:1.2in"><span>Total Cook/Prep Time:</span><b style="width:2.3in">${esc(total)}</b></div>
      <div class="pr-notes"><div class="pr-nh">Notes</div></div>
      <div class="pr-h" style="left:.34in;top:1.64in">Ingredients:</div>
      <div class="pr-h" style="left:.34in" id="pr-dh">Directions:</div>
      ${img('print-bakers.png', 'left:.34in;bottom:.34in;height:1.4in;max-width:3.4in', 'pr-bk')}`);
    // notes box
    const np = []; String(r.notes || '').split('\n').filter(Boolean).forEach(t => np.push({ t, cls: 'note' }));
    if (r.nutrition) { np.push({ t: 'Nutrition', cls: 'pr-sec' }); String(r.nutrition).split('\n').filter(Boolean).forEach(t => np.push({ t, cls: 'note' })); }
    const nbox = p1.querySelector('.pr-notes');
    if (!np.length) nbox.querySelector('.pr-nh').remove();
    const nt = document.createElement('div'); nt.className = 'pr-nt'; nbox.appendChild(nt);
    const noteLeft = prFill([nt], np);
    // ingredient columns: grow rows until everything fits
    let R = 2, ingLeft;
    for (; R <= 12; R++) {
      p1.querySelectorAll('.pr-rg').forEach(e => e.remove());
      const a = region(p1, .34, 2.04, 2.7, R), b = region(p1, 3.3, 1.64, 2.66, R + 1);
      ingLeft = prFill([a, b], ing); if (!ingLeft.length) break;
    }
    const dTop = 2.84 + R * ROW, dh = p1.querySelector('#pr-dh'); dh.style.top = (dTop - ROW - 0.02) + 'in';
    const rowsAvail = Math.max(0, Math.floor((10.44 - dTop) / ROW + 0.001));
    const sideRows = Math.min(3, rowsAvail), mainRows = rowsAvail - sideRows;
    const regs = [];
    const dirRegs = [];
    if (mainRows > 0) regs.push(region(p1, .34, dTop, 5.62, mainRows, false));
    if (sideRows > 0) regs.push(region(p1, 3.6, dTop + mainRows * ROW, 2.36, sideRows, false));
    regs.forEach(t => dirRegs.push(t));
    if (!mainRows && sideRows) { /* bakers only cover the left; keep side region */ }
    if (noteLeft.length) { dir.push({ t: 'Notes (continued):', cls: 'pr-sec' }); noteLeft.forEach(x => dir.push(x)); }
    const more = () => {
      const pg = mkPage(`<div class="pr-hd">${img('print-bread-icon.png', 'left:.34in;top:.1in;width:.75in', 'pr-bi')}<div class="pr-h" style="left:1.4in;top:.2in">Directions Continued:</div></div><i class="pr-ln" style="left:1.4in;width:6.76in;top:.6in"></i>
        ${img('print-sticker.png', 'right:.34in;bottom:.34in;height:1.1in;max-width:2.9in', 'pr-bk')}`);
      const nr = [region(pg, .34, .6, 7.82, 22, false), region(pg, .34, 9.4, 5.2, 3, false)]; nr.forEach(t => dirRegs.push(t)); return nr;
    };
    prFill(regs, dir, more);
    // ruled lines under every row except the rows a section heading sits on
    dirRegs.forEach(t => {
      const rows = Math.round(t.parentNode.offsetHeight / (ROW * IN)), skip = new Set();
      t.querySelectorAll('.pr-sec').forEach(h => { const a = Math.round(h.offsetTop / (ROW * IN)) - 0, n = Math.max(1, Math.round(h.offsetHeight / (ROW * IN))); for (let k = 0; k < n; k++) skip.add(a + k + 1); });
      let h = ''; for (let k = 1; k <= rows; k++) if (!skip.has(k)) h += `<i class="pr-ln" style="top:${k * ROW}in"></i>`;
      t.parentNode.insertAdjacentHTML('afterbegin', h);
    });
    // shrink the recipe name until it fits on one line
    const nm = p1.querySelector('.pr-name'); let fs = 22; nm.style.fontSize = fs + 'pt';
    while (nm.scrollWidth > nm.clientWidth && fs > 12) { fs -= 1; nm.style.fontSize = fs + 'pt'; }
    await Promise.all([...root.querySelectorAll('img')].map(im => im.complete ? 1 : new Promise(res => { im.onload = im.onerror = res; })));
    const fname = (String(r.name || 'Recipe').replace(/[\\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Recipe');
    const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (ios || window.__forcePdf) return printPdf(root, fname);
    prevTitle = document.title; document.title = fname;   // Save as PDF defaults to the recipe name
    window.print();
  }
  let prevTitle = null;
  const loadJs = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('load ' + src)); document.head.appendChild(s); });
  // iPhone/iPad can't print from the home-screen app, so build a PDF and hand it to the share sheet (Print, Save to Files...)
  async function printPdf(root, fname) {
    toast('Making your PDF...');
    try {
      if (!window.html2canvas) await loadJs('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js');
      if (!window.jspdf) await loadJs('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
      const pdf = new window.jspdf.jsPDF({ unit: 'in', format: 'letter' });
      const pages = [...root.querySelectorAll('.pp')];
      for (let k = 0; k < pages.length; k++) {
        const c = await window.html2canvas(pages[k], { scale: 2, backgroundColor: '#fff', useCORS: true, scrollX: 0, scrollY: 0, windowWidth: 816, onclone: d => { const o = d.getElementById('print-root'); if (o) { o.style.left = '0'; o.style.top = '0'; } } });
        if (k) pdf.addPage('letter');
        pdf.addImage(c.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 8.5, 11);
      }
      const blob = pdf.output('blob'), file = new File([blob], fname + '.pdf', { type: 'application/pdf' });
      root.remove();
      const url = URL.createObjectURL(blob);
      const m = document.createElement('div'); m.className = 'modal';
      m.innerHTML = `<div class="modal-card"><h3>${esc(fname)}</h3><p class="muted small">Your PDF is ready. Use Share to print it or save it to Files.</p>
        <p><button type="button" data-share="1">Share / Print</button> <a class="btnlink" href="${url}" download="${esc(fname)}.pdf">Download</a></p>
        <p style="margin:12px 0 0"><button type="button" class="ghost tiny" data-close="1">Close</button></p></div>`;
      m.addEventListener('click', e => {
        e.stopPropagation();
        if (e.target === m || e.target.dataset.close) { m.remove(); URL.revokeObjectURL(url); return; }
        if (e.target.dataset.share) {
          if (navigator.canShare && navigator.canShare({ files: [file] })) navigator.share({ files: [file], title: fname }).catch(() => { });
          else window.open(url, '_blank');
        }
      });
      document.body.appendChild(m);
    } catch (e) { root.remove(); toast('Could not make the PDF. Check your connection and try again.'); }
  }
  window.addEventListener('afterprint', () => { const o = document.getElementById('print-root'); if (o) o.remove(); if (prevTitle != null) { document.title = prevTitle; prevTitle = null; } });

  views.recipe = id => {
    const r = S.recipes.find(x => x.id === id);
    if (!r) return '<p class="empty">Recipe not found.</p><p class="center"><button data-go="recipes">Back</button></p>';
    const multi = (r.sections || []).length > 1;
    const meta = [r.servings && 'Serves ' + r.servings, r.prep_time && 'Prep ' + r.prep_time, r.cook_time && 'Cook ' + r.cook_time].filter(Boolean).map(esc).join(' · ');
    const mine = canEdit(r);
    const swapNote = r.diet && meatSwapUsed(r) ? `<div class="banner">With your meat swap, this recipe is no longer ${r.diet}.</div>` : '';
    return `<p><button class="ghost tiny" data-go="recipes">${ic('back', '←')} All recipes</button></p>
      <h1>${esc(r.name)}</h1><div class="row">${tags(r)}</div>
      ${untestedState(r) === 'untested' ? '<div class="banner"><b>Untested</b> - found elsewhere, no one has tried it yet.</div>' : (untestedState(r) === 'reviewed' ? '<div class="banner"><b>Reviewed</b> - someone has tried it, but not your household yet.</div>' : '')}
      ${meta ? `<p class="muted">${meta}</p>` : ''}${r.created_by_name && r.visibility === 'household' ? `<p class="muted">Added by ${esc(r.created_by_name)}</p>` : ''}
      <div class="row" style="margin:8px 0"><button class="alt tiny" data-act="print" data-id="${esc(r.id)}">${ic('print', '🖨️')} Print</button>${mine ? `<button class="alt tiny" data-go="edit/${esc(r.id)}">Edit</button>
        ${isAdmin() ? `<button class="ghost tiny" data-act="toggle-untested" data-id="${esc(r.id)}">${r.untested ? 'Mark as tested' : 'Mark as untested'}</button>` : ''}
        <button class="danger tiny" data-act="delete-recipe" data-id="${esc(r.id)}">Delete</button>` : ''}</div>
      ${swapNote}
      <div class="row spread" style="margin-top:10px"><h2>Ingredients</h2>
        <button class="alt tiny" data-act="uncheck" data-prefixes="${esc(r.id)}|">Uncheck all</button></div>
      ${(r.sections || []).map(sec => `<div class="card">${multi ? `<h3>${esc(sec.title)}</h3>` : ''}${ingList(r, sec)}
        <h3>Directions</h3>${steps(sec.directions)}</div>`).join('')}
      ${r.notes ? `<div class="card notes"><h3>Notes</h3>${paras(r.notes)}</div>` : ''}
      ${r.nutrition ? `<div class="card notes"><h3>Nutrition</h3>${paras(r.nutrition)}</div>` : ''}
      ${reviewsHtml(r)}
      ${canContribute() ? `<p class="center"><button class="alt" data-act="combo-from" data-id="${esc(r.id)}">Use in a combo</button></p>` : ''}`;
  };

  // ---- What's in the fridge?
  function fridgeItems() {
    const items = TAX.map(t => ({ label: t[0], cat: t[1], group: t[2], flag: t[3] || '' }));
    const seen = new Set(items.map(i => i.label)), covered = new Set(items.map(i => i.group));
    S.recipes.forEach(r => (r.sections || []).forEach(s => (s.ingredients || []).forEach(i => {
      const n = norm(i.name); if (!n || isPantry(n) || seen.has(n)) return;
      if (ENTRY[n] && ENTRY[n].label !== n) return;
      const g = groupOf(n).group; if (g !== n && covered.has(g)) return;
      seen.add(n); items.push({ label: n, cat: guessCat(n), group: g, flag: '' });
    })));
    return items;
  }
  // Non-protein items: keep similar items together (tomato sauce next to tomato paste)
  const CL_SKIP = new Set(['red', 'green', 'yellow', 'white', 'black', 'brown', 'orange', 'purple', 'dried', 'dry', 'ground', 'fresh', 'whole', 'sweet', 'hot', 'large', 'small', 'and', 'with', 'baby', 'raw', 'canned', 'frozen', 'plain', 'light', 'dark', 'extra', 'virgin', 'powder']);
  const clWords = l => l.split(/[\s-]+/).filter(w => w.length > 2 && !CL_SKIP.has(w)).map(w => w.replace(/(ies)$/, 'y').replace(/(es|s)$/, ''));
  function clusterSort(list) {
    const freq = {};
    const wordsOf = i => { const e = ENTRY[i.label]; return [...new Set([...(e ? clWords(e.group) : []), ...clWords(i.label)])]; };
    list.forEach(i => wordsOf(i).forEach(w => { freq[w] = (freq[w] || 0) + 1; }));
    const key = i => {
      let best = '', n = 1;
      wordsOf(i).forEach(w => { if (freq[w] > n) { best = w; n = freq[w]; } });
      return best || i.label;
    };
    const k = new Map(list.map(i => [i.label, key(i)]));
    const g = i => (ENTRY[i.label] && ENTRY[i.label].group) || i.label;
    return list.slice().sort((a, b) => k.get(a.label).localeCompare(k.get(b.label)) || g(a).localeCompare(g(b)) || a.label.localeCompare(b.label));
  }
  function fridgeChips() {
    const q = norm(S.fq), items = fridgeItems().filter(i => !q || i.label.includes(q));
    if (!items.length) return '<p class="muted">Nothing matches that search.</p>';
    return FCATS.map(cat => {
      const base = items.filter(i => i.cat === cat);
      const list = /Proteins$/.test(cat) ? base.sort((a, b) => scmp(a.label, b.label)) : clusterSort(base);
      if (!list.length) return '';
      const sel = list.filter(i => S.fridge.has(i.label)).length;
      return `<details class="fcat" data-fcat="${esc(cat)}" ${(q || S.fopen.has(cat)) ? 'open' : ''}>
        <summary>${esc(cat)} <span class="muted small">${sel ? sel + ' selected' : list.length + ' items'}</span></summary>
        <div class="chips">${list.map(i => `<button class="chip ${S.fridge.has(i.label) ? 'on' : ''}" data-act="fridge" data-v="${esc(i.label)}">${esc(disp(i.label))}</button>`).join('')}</div></details>`;
    }).join('');
  }
  const qtyOf = l => Math.max(1, Math.min(99, Number(S.fqty[l]) || 1));
  function selectedChips() {
    if (!S.fridge.size) return '';
    return `<div class="chips">${[...S.fridge].sort().map(l => `<span class="chip on selchip"><span class="qs"><button type="button" class="qb" data-act="fqty" data-d="-1" data-v="${esc(l)}" aria-label="Fewer">&minus;</button><span class="qn">${qtyOf(l)}</span><button type="button" class="qb" data-act="fqty" data-d="1" data-v="${esc(l)}" aria-label="More">+</button></span><button type="button" class="selname" data-act="fridge" data-v="${esc(l)}">${esc(disp(l))} ${ic('close', '✕')}</button></span>`).join('')}</div>`;
  }
  function haveInfo() {
    const items = fridgeItems(), by = {}; items.forEach(i => { by[i.label] = i; });
    const sel = [...S.fridge].map(l => by[l]).filter(Boolean);
    const counts = new Map(), labels = new Map();
    sel.forEach(i => { counts.set(i.group, (counts.get(i.group) || 0) + qtyOf(i.label)); labels.set(i.group, (labels.get(i.group) || []).concat(i.label)); });
    const selQty = new Map(sel.map(i => [canon(i.label), qtyOf(i.label)]));
    return { groups: new Set(sel.map(i => i.group)), sel, counts, labels, selQty };
  }
  function needsMeatSwap(r, sel) {
    if (!r.diet) return false;
    const needsPlant = (r.sections || []).some(s => (s.ingredients || []).some(i =>
      groupOf(i.name).group === 'protein' && groupOf(i.name).entry && groupOf(i.name).entry.flag === 'p'));
    if (!needsPlant) return false;
    const prot = sel.filter(i => i.group === 'protein');
    return prot.length > 0 && prot.every(i => i.flag === 'm');
  }
  // First number in an ingredient's text ("1 1/2 cups ..." -> 1.5). Units are ignored on purpose.
  function qtyNum(text) {
    const t = String(text || '').trim(), U = { '½': .5, '¼': .25, '¾': .75, '⅓': .33, '⅔': .67 };
    let m;
    if ((m = t.match(/^(\d+)\s+(\d+)\/(\d+)/))) return Number(m[1]) + Number(m[2]) / Number(m[3]);
    if ((m = t.match(/^(\d+)\s*([½¼¾⅓⅔])/))) return Number(m[1]) + U[m[2]];
    if ((m = t.match(/^(\d+)\/(\d+)/))) return Number(m[1]) / Number(m[2]);
    if ((m = t.match(/^([½¼¾⅓⅔])/))) return U[m[1]];
    if ((m = t.match(/^(\d+(?:\.\d+)?)/))) return Number(m[1]);
    return null;
  }
  function assumedText(text, name) {
    const t = fmtIng(text), m = t.match(QTY_BOLD);
    const q = m ? m[1].trim().toLowerCase() : '';
    if (!q) return 'some ' + disp(name).toLowerCase();
    return /[a-z]/.test(q) ? q + ' of ' + disp(name).toLowerCase() : q + ' ' + disp(name).toLowerCase();
  }
  // Compare what is in the fridge (counts) with everything a recipe lists. Spices never start a match.
  function scoreRecipe(sections, counts, labels, selQty) {
    const by = new Map();
    (sections || []).forEach(sec => (sec.ingredients || []).forEach(i => {
      const n = norm(i.name) || guessName(i.text || '');
      if (!n || isPantry(n)) return;
      const g = groupOf(n).group, v = qtyNum(i.text);
      // An ingredient with its own "Alt" list only accepts those alternatives; otherwise its whole family counts.
      const allowed = i.alt && (i.alts || []).length ? new Set([canon(n), ...i.alts.map(canon)]) : null;
      const key = allowed ? g + '|' + i.id : g;
      let o = by.get(key);
      if (!o) by.set(key, o = { g, allowed, name: n, names: [], need: 0, spice: catOf(n) === 'Spices & Herbs', qtext: null });
      if (!o.names.includes(canon(n))) o.names.push(canon(n));
      o.need += v === null ? 1 : Math.max(1, Math.ceil(v));
      if (v !== null && !o.qtext) o.qtext = i.text;
    }));
    const r = { missing: [], assumed: [], nsMissing: 0, anyHave: false, total: by.size };
    by.forEach(o => {
      const g = o.g;
      const mineAll = o.allowed ? [...o.allowed].filter(l => selQty && selQty.has(l)) : ((labels && labels.get(g)) || []);
      const have = o.allowed ? mineAll.reduce((s, l) => s + selQty.get(l), 0) : (counts.get(g) || 0);
      if (have > 0 && !o.spice) r.anyHave = true;
      if (have >= o.need) {
        // Something you picked stands in for this ingredient. If it is a different item, say so.
        const mine = mineAll;
        const same = mine.find(l => o.names.includes(canon(l)));
        if (!same && mine.length) r.assumed.push(`you'll use ${disp(mine[0]).toLowerCase()} instead of ${disp(o.name).toLowerCase()}`);
        else if (o.qtext) r.assumed.push('you have at least ' + assumedText(o.qtext, o.name));
        return;
      }
      r.missing.push(have > 0 ? `${disp(o.name)} (need ${o.need}, you have ${have})` : disp(o.name));
      if (!o.spice) r.nsMissing++;
    });
    return r;
  }
  function fridgeResults() {
    if (!S.fridge.size) return '<p class="empty">Pick the ingredients you have, and recipes that use them will show up here.</p>';
    const { counts, sel, labels, selQty } = haveInfo();
    const recs = S.recipes.map(r => ({ r, m: scoreRecipe(r.sections, counts, labels, selQty) })).filter(x => x.m.anyHave)
      .sort((x, y) => x.m.nsMissing - y.m.nsMissing || x.m.missing.length - y.m.missing.length || x.r.name.localeCompare(y.r.name));
    const card = ({ r, m }) => `<div class="card tap" data-go="recipe/${esc(r.id)}">${ribbonHtml(r)}<h3>${esc(r.name)}</h3><div class="row">${tagsLite(r)}</div>
      ${m.total ? `<p class="muted small" style="margin:6px 0 0">You have ${m.total - m.missing.length} of ${m.total} ingredients.</p>` : ''}${needsMeatSwap(r, sel) ? `<p class="muted small" style="margin:6px 0 0">Uses your meat as a swap, so it won't be ${esc(r.diet)}.</p>` : ''}${fridgeIcons(m)}</div>`;
    const can = recs.filter(x => x.m.nsMissing === 0), rest = recs.filter(x => x.m.nsMissing > 0);
    const combos = S.combos.filter(c => !c.promoted_recipe_id && comboQualifies(c) && resolveParts(c))
      .map(c => ({ c, m: scoreRecipe(resolveParts(c).map(p => p.section), counts, labels, selQty) })).filter(x => x.m.anyHave && x.m.nsMissing === 0);
    let html = '';
    if (can.length) html += `<h2>You can make</h2>` + can.map(card).join('');
    if (combos.length) html += `<h2>Community combos</h2>` + combos.map(({ c, m }) => `<div class="card tap" data-go="combos"><h3>${esc(c.title)}</h3>
      <div class="muted">${resolveParts(c).map(p => esc(p.recipe.name + ' - ' + p.section.title)).join(' + ')}</div>
      <span class="badge good">Crowd favorite</span>${fridgeIcons(m)}</div>`).join('');
    if (rest.length) html += `<h2>${can.length ? 'Almost there' : 'Recipes that use what you picked'}</h2>` + rest.map(card).join('');
    if (!html) html = '<p class="empty">No recipes use what you picked yet. Spices and herbs on their own do not bring up recipes.</p>';
    return html;
  }
  views.fridge = () => `${pageH('fridge', "What's in the fridge?")}
    <p class="muted">Salt, pepper, oil and water are assumed to be on hand. Any kind counts: a recipe that needs a tomato is happy with any tomato.</p>
    <input type="search" id="fq" placeholder="Search ingredients" value="${esc(S.fq)}" style="margin-bottom:10px">
    <div class="row spread" style="margin-bottom:6px"><span class="muted" id="fcount">${S.fridge.size} selected</span><button class="ghost tiny" data-act="fridge-clear">Clear</button></div>
    <div id="fsel">${selectedChips()}</div>
    <div id="fchips">${fridgeChips()}</div><div id="fresults">${fridgeResults()}</div>`;
  function refreshFridge(chips) {
    if (chips) document.getElementById('fchips').innerHTML = fridgeChips();
    document.getElementById('fsel').innerHTML = selectedChips();
    document.getElementById('fresults').innerHTML = fridgeResults();
    document.getElementById('fcount').textContent = S.fridge.size + ' selected';
  }

  // ---- combos
  function resolveParts(c) {
    const out = [];
    for (const p of c.parts || []) {
      const r = S.recipes.find(x => x.id === p.recipe_id);
      const s = r && (r.sections || []).find(x => x.id === p.section_id);
      if (!r || !s) return null;
      out.push({ recipe: r, section: s });
    }
    return out;
  }
  const VOTE = { up: ['vote-up.png', '👍', 'Thumbs up'], heart: ['vote-heart.png', '❤️', 'Heart'], neutral: ['vote-neutral.png', '😐', 'Neutral'] };
  const vico = v => `<img class="vico" src="assets/${VOTE[v][0]}" alt="" onerror="this.outerHTML='<span class=emo>${VOTE[v][1]}</span>'">`;
  function voteBtns(c) {
    const b = (v, n) => `<button class="vote ${c.my_vote === v ? 'on' : ''}" data-act="vote" ${canContribute() ? '' : 'disabled'} data-id="${esc(c.id)}" data-v="${v}" aria-label="${VOTE[v][2]}">${vico(v)} ${n}</button>`;
    return `<div class="votes">${b('neutral', c.neutral)}${b('up', c.up)}${b('heart', c.heart)}</div>`;
  }
  views.combos = () => {
    const list = S.combos.map(c => ({ c, parts: resolveParts(c) })).filter(x => x.parts);
    return `<div class="row spread">${pageH('combos', 'Combos')}${canContribute() ? '<button class="alt" data-act="combo-new">+ New combo</button>' : ''}</div>
      ${canContribute() ? '' : '<p class="banner">You can look at combos here. Ask an admin to add you to a household to make combos and vote.</p>'}
      <p class="muted">Mix sections from different recipes, like the sauce from one and the filling from another. 3 thumbs up, 2 hearts, or 1 of each makes a combo show up in "What's in the fridge?".</p>
      ${list.length ? list.map(({ c, parts }) => {
        const q = comboQualifies(c);
        return `<div class="card"><h3>${esc(c.title)}</h3><div class="rec-by">Recommended by <b>${esc(c.created_by || 'someone')}</b></div>
          <div style="margin:6px 0">${parts.map(p => `<span class="tag">${esc(p.recipe.name)} - ${esc(p.section.title)}</span>`).join(' ')}</div>
          ${c.promoted_recipe_id ? '<span class="badge good">Now a full recipe</span>' : (q ? '<span class="badge good">Suggested in the fridge finder</span>' : '')}
          ${voteBtns(c)}
          <details><summary>Show ingredients and directions</summary>
            <div class="row spread" style="margin-top:6px"><span></span><button class="alt tiny" data-act="uncheck" data-prefixes="${esc([...new Set(parts.map(p => p.recipe.id + '|'))].join(','))}">Uncheck all</button></div>
            ${parts.map(p => `<h3>${esc(p.recipe.name)} - ${esc(p.section.title)}</h3>${ingList(p.recipe, p.section)}${steps(p.section.directions)}`).join('')}</details>
          <div class="row" style="margin-top:10px">
            ${isAdmin() && !c.promoted_recipe_id ? `<button class="tiny" data-act="promote" data-id="${esc(c.id)}">Add as full recipe</button>` : ''}
            ${(isAdmin() || c.created_by === S.user.username) ? `<button class="danger tiny" data-act="delete-combo" data-id="${esc(c.id)}">Delete</button>` : ''}</div></div>`;
      }).join('') : '<p class="empty">No combos yet. Be the first to make one!</p>'}`;
  };
  function draftHtml() {
    const d = S.draft;
    const opts = (sel, items, fn, ph) => `<option value="">${ph}</option>` + items.map(x => `<option value="${esc(fn(x)[0])}" ${fn(x)[0] === sel ? 'selected' : ''}>${esc(fn(x)[1])}</option>`).join('');
    return `<p><button class="ghost tiny" data-go="combos">${ic('back', '←')} Back</button></p><h1>New combo</h1>
      <div class="card"><label class="field">Combo name<input type="text" id="ctitle" value="${esc(d.title)}" placeholder="e.g. Stuffed shells with my sauce" maxlength="80"></label>
      ${d.parts.map((p, i) => {
        const r = S.recipes.find(x => x.id === p.recipe_id);
        return `<div class="sec"><b class="small">Part ${i + 1}</b>
          <label class="field">Recipe<select data-part="${i}" data-k="recipe">${opts(p.recipe_id, S.recipes, x => [x.id, x.name], 'Choose a recipe')}</select></label>
          <label class="field">Section<select data-part="${i}" data-k="section" ${r ? '' : 'disabled'}>${opts(p.section_id, r ? r.sections : [], x => [x.id, x.title], 'Choose a section')}</select></label>
          ${d.parts.length > 2 ? `<button class="ghost tiny" data-act="part-rm" data-i="${i}">Remove part</button>` : ''}</div>`;
      }).join('')}
      <div class="row"><button class="ghost" data-act="part-add">+ Add another part</button></div>
      <p><button data-act="combo-save" style="width:100%">Share combo</button></p></div>`;
  }
  views['combo-new'] = () => { if (!S.draft) S.draft = { title: '', parts: [{ recipe_id: '', section_id: '' }, { recipe_id: '', section_id: '' }] }; return draftHtml(); };

  // ---- notifications
  views.notifications = () => {
    const when = t => { try { return new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { return ''; } };
    return `<h1>Notifications</h1>${S.notifs.length ? S.notifs.map(n => `<div class="card ${n.link ? 'tap' : ''} ${n.read ? '' : 'unread'}" ${n.link ? `data-go="${esc(n.link)}"` : ''}>
      ${n.read ? '' : '<span class="newtag">New</span>'}<div>${esc(n.message)}</div><div class="muted small">${esc(when(n.created_at))}</div></div>`).join('')
      : '<p class="empty">Nothing yet.</p>'}`;
  };

  // ---- admin
  async function loadAdmin() {
    S.adminLoading = true;
    try {
      const [users, hh] = await Promise.all([rpc('rb_admin_overview', T()), rpc('rb_get_households', T())]);
      S.admin = users; S.households = hh;
    } catch (e) { toast(e.message); S.admin = []; }
    S.adminLoading = false;
    if (route().name === 'admin') render();
  }
  views.username = () => {
    const u = S.user;
    return `<p><button class="ghost tiny" data-go="recipes">${ic('back', '←')} Back</button></p><h1>Change username</h1>
      <form id="f-username" class="card" autocomplete="off">
        <p>Your username now: <b>${esc(u.username)}</b></p>
        ${u.username_requested ? `<p class="msg ok small">Waiting for an admin to approve: <b>${esc(u.username_requested)}</b>. You can send a new request to replace it.</p>` : ''}
        <label class="field">New username<input type="text" id="un-new" maxlength="20" autocapitalize="none" autocorrect="off" spellcheck="false"></label>
        <label class="field">Your PIN (to confirm it's you)<input type="password" id="un-pin" inputmode="numeric" maxlength="8" autocomplete="off"></label>
        <button type="submit">${u.role === 'admin' ? 'Change username' : 'Send request'}</button>
        <p class="muted small">${u.role === 'admin' ? 'As an admin, this changes right away.' : 'An admin will approve it. Your recipes and votes stay with you.'}</p>
      </form>`;
  };

  views.admin = () => {
    if (!isAdmin()) return '<p class="empty">Admins only.</p>';
    if (S.admin === null) return '<p class="empty">Loading...</p>';
    const reqA = S.admin.filter(u => u.admin_requested), reqR = S.admin.filter(u => u.reset_requested), reqU = S.admin.filter(u => u.username_requested);
    const row = (u, btns) => `<div class="row spread" style="padding:6px 0;border-bottom:1px dotted var(--sky)"><b>${esc(u.username)}</b><span class="row">${btns}</span></div>`;
    const hh = S.households || [], inHH = {};
    hh.forEach(h => h.members.forEach(m => { (inHH[m.id] = inHH[m.id] || []).push(h.name); }));
    return `${pageH('admin', 'Admin')}
      <div class="card"><h2>Households</h2>
        <div class="row" style="flex-wrap:nowrap"><input type="text" id="hhname" placeholder="New household name" maxlength="40"><button data-act="hh-create">Create</button></div>
        ${hh.length ? hh.map(h => {
          const free = S.admin.filter(u => !h.members.some(m => m.id === u.id));
          return `<div class="sec" style="margin-top:12px"><div class="row spread"><b>${esc(h.name)}</b><button class="danger tiny" data-act="hh-del" data-id="${esc(h.id)}">Delete</button></div>
            <div class="chips" style="margin-top:8px">${h.members.length ? h.members.map(m => `<span class="chip">${esc(m.username)}</span>`).join('') : '<span class="muted small">Nobody yet</span>'}</div>
            <div class="row" style="margin-top:8px"><button class="tiny" data-act="hh-add" data-id="${esc(h.id)}">Add</button><button class="ghost tiny" data-act="hh-rm" data-id="${esc(h.id)}">Remove</button></div></div>`;
        }).join('') : '<p class="muted">No households yet. Create one above, then add people to it.</p>'}</div>
      <div class="card"><h2>Export recipes</h2><p class="muted small">Downloads every recipe as one file. Attach it in the chat when you want me to see your latest recipes.</p><button class="alt" data-act="export-recipes">Export recipes</button></div>
      <div class="card"><h2>Admin requests</h2>${reqA.length ? reqA.map(u => row(u, `<button class="tiny" data-act="adm-yes" data-id="${esc(u.id)}">Approve</button><button class="ghost tiny" data-act="adm-no" data-id="${esc(u.id)}">Decline</button>`)).join('') : '<p class="muted">None waiting.</p>'}</div>
      <div class="card"><h2>Username change requests</h2>${reqU.length ? reqU.map(u => `<div class="row spread" style="padding:6px 0;border-bottom:1px dotted var(--sky)"><span><b>${esc(u.username)}</b> → <b>${esc(u.username_requested)}</b></span><span class="row"><button class="tiny" data-act="un-yes" data-id="${esc(u.id)}">Approve</button><button class="ghost tiny" data-act="un-no" data-id="${esc(u.id)}">Decline</button></span></div>`).join('') : '<p class="muted">None waiting.</p>'}</div>
      <div class="card"><h2>PIN reset requests</h2>${reqR.length ? reqR.map(u => row(u, `<button class="tiny" data-act="reset-yes" data-id="${esc(u.id)}">Approve</button><button class="ghost tiny" data-act="reset-no" data-id="${esc(u.id)}">Decline</button>`)).join('') : '<p class="muted">None waiting.</p>'}
        <p class="muted small">After approval, that person is asked for a new PIN (twice) at their next log in.</p></div>
      <div class="card"><h2>Everyone</h2>${S.admin.map(u => row(u, `<span class="muted small">${u.role}${inHH[u.id] ? ' · ' + esc(inHH[u.id].join(', ')) : ' · no household'}${u.must_reset ? ' · reset pending' : ''}</span>
        <button class="ghost tiny" data-act="rename" data-id="${esc(u.id)}" data-name="${esc(u.username)}">Rename</button>
        <button class="ghost tiny" data-act="role" data-id="${esc(u.id)}" data-role="${u.role === 'admin' ? 'viewer' : 'admin'}">Make ${u.role === 'admin' ? 'viewer' : 'admin'}</button>`)).join('')}</div>`;
  };

  // ---- recipe editor
  // ---- import a recipe from a text file
  const TPL_TEXT = `Title: Lasagna Soup
Categories: Dinner
Subcategories: Soup
Servings: 6
Prep: 15 mins
Cook: 30 mins
Diet: vegetarian
Notes: Add cheese after plating.

[Soup]
Ingredients:
- 2 cloves garlic
- 1 bag of beef alt
- 3 Tbsp olive oil
Directions:
1. Heat the oil and saute the garlic.
2. Add the beef alt and cook through.

[Topping]
Ingredients:
- 1 cup shredded mozzarella
Directions:
1. Sprinkle over each bowl.`;
  function parseRecipeText(text, opt) {
    opt = opt || {};
    const out = { name: '', categories: [], subcategories: [], servings: '', prep_time: '', cook_time: '', diet: '', notes: '', sections: [] };
    const warn = [];
    let sec = null, mode = '', lastNum = false;
    const newSec = title => { sec = { id: 's' + uid(), title: title || 'Main', ingredients: [], directions: [] }; out.sections.push(sec); mode = ''; };
    const ensure = () => { if (!sec) newSec('Main'); };
    for (let raw of String(text).replace(/\r/g, '').split('\n')) {
      const line = raw.trim();
      if (!line) { if (mode === 'notes') out.notes += '\n'; continue; }
      let m;
      if ((m = line.match(/^\[(.+)\]$/)) || (m = line.match(/^#{1,3}\s*(.+)$/)) || (m = line.match(/^section\s*:\s*(.+)$/i))) {
        if (sec && !sec.ingredients.length && !sec.directions.length) sec.title = m[1].trim(); else newSec(m[1].trim());
        continue;
      }
      if (mode === 'ing' && (m = line.match(/^for the (.{2,40}?):?$/i))) { newSec(cap(m[1].trim())); mode = 'ing'; continue; }
      if (/^ingredients\s*:?$/i.test(line)) { ensure(); mode = 'ing'; continue; }
      if (/^(directions|instructions|steps|method)\s*:?$/i.test(line)) { ensure(); mode = 'dir'; continue; }
      if ((m = line.match(/^notes?\s*:\s*(.*)$/i))) { mode = 'notes'; out.notes += (out.notes ? '\n' : '') + m[1]; continue; }
      if (mode !== 'ing' && mode !== 'dir' && (m = line.match(/^(title|name|recipe|categor(?:y|ies)|subcategor(?:y|ies)|servings?|serves|yield|prep(?: time)?|cook(?: time)?|diet)\s*:\s*(.*)$/i))) {
        const k = m[1].toLowerCase(), v = m[2].trim();
        if (/^(title|name|recipe)$/.test(k)) out.name = v;
        else if (/^subcat/.test(k)) out.subcategories = v.split(',').map(s => cap(s.trim())).filter(Boolean);
        else if (/^cat/.test(k)) v.split(',').map(s => s.trim()).filter(Boolean).forEach(c => { const hit = CATS.find(x => x.toLowerCase() === c.toLowerCase()); if (hit) { if (!out.categories.includes(hit)) out.categories.push(hit); } else warn.push(c); });
        else if (/^(serv|yield)/.test(k)) out.servings = v;
        else if (/^prep/.test(k)) out.prep_time = v;
        else if (/^cook/.test(k)) out.cook_time = v;
        else if (k === 'diet') out.diet = /vegan/i.test(v) ? 'vegan' : /vegetarian/i.test(v) ? 'vegetarian' : '';
        continue;
      }
      if (mode === 'notes') { out.notes += '\n' + line; continue; }
      if (mode === 'ing') { sec.ingredients.push(line.replace(/^[-*•·]\s*/, '')); continue; }
      if (mode === 'dir' && opt.pdf && lastNum && sec.directions.length && !/^([-*•·]|(step\s*)?\d+\s*[.):\-])/i.test(line)) { sec.directions[sec.directions.length - 1] += ' ' + line; continue; }
      if (mode === 'dir') { lastNum = /^(step\s*)?\d+\s*[.):\-]/i.test(line); sec.directions.push(line.replace(/^[-*•·]\s*/, '').replace(/^(step\s*)?\d+\s*[.):\-]\s*/i, '')); continue; }
      if (!out.name && !out.sections.length) { out.name = line; continue; }
    }
    out.notes = out.notes.trim();
    if (!out.sections.some(s => s.ingredients.length || s.directions.length)) {
      // No headings found: guess. Lines starting with a quantity are ingredients, numbered lines are steps.
      const lines = String(text).replace(/\r/g, '').split('\n').map(l => l.trim()).filter(Boolean);
      if (!out.name && lines.length) out.name = lines[0].replace(/^(title|name|recipe)\s*:\s*/i, '');
      const sec2 = { id: 's' + uid(), title: 'Main', ingredients: [], directions: [] };
      lines.slice(1).forEach(l => {
        if (/^(step\s*)?\d+\s*[.):]\s+\S/i.test(l)) sec2.directions.push(l.replace(/^(step\s*)?\d+\s*[.):]\s*/i, ''));
        else if (/^[-*•·]?\s*(\d+\s+\d+\/\d+|\d+\/\d+|\d+(\.\d+)?|[½¼¾⅓⅔])\s*[A-Za-z(]/.test(l)) sec2.ingredients.push(l.replace(/^[-*•·]\s*/, ''));
      });
      if (sec2.ingredients.length || sec2.directions.length) { out.sections = [sec2]; out.guessed = true; }
    }
    if (!out.sections.length) newSec('Main');
    out.sections.forEach(s => {
      s.ingredients = s.ingredients.filter(Boolean).map(t => ({ id: 'i' + uid(), text: fmtIng(t), name: guessName(t), required: false }));
      if (!s.ingredients.length) s.ingredients = [{ id: 'i' + uid(), text: '', name: '', required: false }];
    });
    return { rec: out, warn };
  }
  function importText(text, opt) {
    collectEditor();
    const { rec, warn } = parseRecipeText(text, opt), e = S.editor;
    if (!rec.name && !rec.sections.some(s => s.ingredients.some(i => i.text)) && !rec.sections.some(s => s.directions.length)) { toast('Could not find a recipe in that file. Check the format tip.'); return; }
    Object.assign(e, { name: rec.name, categories: rec.categories, subcategories: rec.subcategories, servings: rec.servings, prep_time: rec.prep_time, cook_time: rec.cook_time, diet: rec.diet, notes: rec.notes, sections: rec.sections });
    render();
    toast(rec.guessed ? 'Imported with a best guess, no headings found. Please check everything.' : (warn.length ? 'Imported. Skipped unknown categories: ' + warn.join(', ') : 'Imported. Please review, then save.'));
  }
  function loadPdfJs() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    const base = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
    return new Promise((res, rej) => {
      const s = document.createElement('script'); s.src = base + 'pdf.min.js';
      s.onload = () => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.js'; res(window.pdfjsLib); };
      s.onerror = () => rej(new Error('Could not load the PDF reader. Check your connection.'));
      document.head.appendChild(s);
    });
  }
  async function pdfToText(file) {
    const lib = await loadPdfJs();
    const doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    const lines = [];
    for (let p = 1; p <= Math.min(doc.numPages, 10); p++) {
      const items = (await (await doc.getPage(p)).getTextContent()).items.filter(i => i.str && i.str.trim());
      let y = null, cur = [];
      items.forEach(i => { const yy = Math.round(i.transform[5]); if (y !== null && Math.abs(yy - y) > 3) { lines.push(cur.join(' ')); cur = []; } y = yy; cur.push(i.str.trim()); });
      if (cur.length) lines.push(cur.join(' '));
    }
    return lines.map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
  }
  async function importFile(f) {
    if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') {
      if (f.size > 5000000) { toast('That PDF is too big.'); return; }
      toast('Reading PDF...');
      try {
        const t = await pdfToText(f);
        if (t.replace(/\s/g, '').length < 20) { toast('No text found. This looks like a scan or photo, which is not supported yet.'); return; }
        importText(t, { pdf: true });
      } catch (err) { toast(err.message || 'Could not read that PDF.'); }
      return;
    }
    if (f.size > 500000) { toast('That file is too big for a recipe.'); return; }
    const rd = new FileReader(); rd.onload = () => importText(String(rd.result || '')); rd.onerror = () => toast('Could not read that file.'); rd.readAsText(f);
  }
  function downloadTemplate() {
    const url = URL.createObjectURL(new Blob([TPL_TEXT], { type: 'text/plain' }));
    const el = document.createElement('a'); el.href = url; el.download = 'recipe-template.txt'; document.body.appendChild(el); el.click(); el.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function blankRecipe() {
    const hh = myHouseholds();
    return { name: '', categories: [], subcategories: [], untested: false, diet: '', servings: '', prep_time: '', cook_time: '', source: '', notes: '', nutrition: '',
      visibility: isAdmin() || !hh.length ? 'world' : 'household', household_id: hh.length ? hh[0].id : '',
      sections: [{ id: 's' + uid(), title: 'Main', ingredients: [{ id: 'i' + uid(), text: '', name: '', required: false }], directions: [] }] };
  }
  function editorHtml() {
    const e = S.editor, adm = isAdmin(), hh = myHouseholds();
    const inp = (f, label, val, ph) => `<label class="field">${label}<input type="text" data-f="${f}" value="${esc(val)}" ${ph ? `placeholder="${esc(ph)}"` : ''}></label>`;
    const knownSubs = [...new Set(S.recipes.flatMap(r => r.subcategories || []))].sort();
    const isHH = e.visibility === 'household';
    const pantry = g => isPantry(g.name || guessName(g.text));
    const altChip = (g, l) => { const on = (g.alts || []).map(canon).includes(l); return `<label class="check chip ${on ? 'on' : ''}"><input type="checkbox" data-alt="${esc(l)}" ${MEATS.includes(l) ? 'data-meat="1"' : ''} ${on ? 'checked' : ''}> ${esc(disp(l))}</label>`; };
    const altGroups = (g, list) => {
      const by = {}; list.forEach(l => (by[animalOf(l)] = by[animalOf(l)] || []).push(l));
      return Object.keys(by).sort((x, y) => (x === 'zzz') - (y === 'zzz') || x.localeCompare(y)).map(an =>
        `<div class="alt-group"><div class="small muted">${an === 'zzz' ? 'Other' : esc(cap(an))}</div><div class="chips">${by[an].sort((x, y) => x.localeCompare(y)).map(l => altChip(g, l)).join('')}</div></div>`).join('');
    };
    const master = (g, kind, label, list) => { const on = list.every(l => (g.alts || []).map(canon).includes(l)); return `<label class="check chip ${on ? 'on' : ''}"><input type="checkbox" data-altmaster="${kind}" ${on ? 'checked' : ''}> <b>${label}</b></label>`; };
    const altPanel = g => !g.alt ? '' : `<div class="alt-panel"><p class="muted small" style="margin:0 0 6px">Pick the alternatives people can swap this ingredient for.</p>
      <div class="chips">${master(g, 'all', 'Any protein', [...MEATS, ...PLANTS])}${master(g, 'meat', 'Any meat', MEATS)}</div>
      <div class="small" style="margin:8px 0 2px"><b>Meat</b></div>${altGroups(g, MEATS)}
      <div class="small" style="margin:8px 0 2px"><b>Plant-based</b></div><div class="chips">${master(g, 'plant', 'Any plant-based', PLANTS)}</div>${altGroups(g, PLANTS)}</div>`;
    return `<p><button class="ghost tiny" data-act="edit-cancel">${ic('back', '←')} Cancel</button></p><h1>${e.id ? 'Edit recipe' : 'New recipe'}</h1>
      ${e.id ? '' : `<div class="card import"><div class="row"><label class="btn-file alt">Upload a recipe<input type="file" id="recfile" accept=".txt,.md,.pdf,text/plain,application/pdf" hidden></label><button type="button" class="alt" data-act="paste-open">Paste text <span class="beta">Beta</span></button></div>
        <details class="tipcard"><summary>Recommended text file format</summary>
          <pre class="tip">${esc(TPL_TEXT)}</pre>
          <ul class="small"><li>Categories: Breakfast, Dinner, Snack, Dessert, Drinks, Seasonings/Spices</li><li>Diet: vegan or vegetarian (optional)</li><li>Start each ingredient with a dash, each step with a number</li><li>Any line is optional. If you skip the headers, the first line becomes the title.</li></ul>
          <button type="button" class="ghost tiny" data-act="tpl-dl">Download this example</button></details></div>`}
      <form id="edit" class="card" autocomplete="off">
        ${inp('name', 'Recipe name', e.name)}
        <div class="field">Who can see this recipe?</div>
        <label class="check" style="margin-bottom:6px"><input type="radio" name="vis" value="world" ${isHH ? '' : 'checked'}><span>World view (every household)</span></label>
        <label class="check" style="margin-bottom:8px"><input type="radio" name="vis" value="household" ${isHH ? 'checked' : ''} ${hh.length ? '' : 'disabled'}><span>Keep it in the Household</span></label>
        <label class="field ${isHH ? '' : 'hide'}">Household<select data-f="hh">${hh.map(h => `<option value="${esc(h.id)}" ${e.household_id === h.id ? 'selected' : ''}>${esc(h.name)}</option>`).join('')}</select></label>
        <div class="field">Categories (pick any)</div><div class="chips">${CATS.map(c => `<label class="check chip ${e.categories.includes(c) ? 'on' : ''}"><input type="checkbox" data-cat="${c}" ${e.categories.includes(c) ? 'checked' : ''}> ${c}</label>`).join('')}</div>
        ${inp('subs', 'Subcategories (optional, separate with commas)', (e.subcategories || []).join(', '), knownSubs.length ? 'e.g. ' + knownSubs.slice(0, 4).join(', ') : 'e.g. Soup, Salad')}
        <label class="field">Diet tag<select data-f="diet"><option value="">None</option><option value="vegetarian" ${e.diet === 'vegetarian' ? 'selected' : ''}>Vegetarian</option><option value="vegan" ${e.diet === 'vegan' ? 'selected' : ''}>Vegan</option></select></label>
        <label class="check ${adm ? '' : 'hide'}" style="margin:0 0 12px"><input type="checkbox" data-f="untested" ${e.untested ? 'checked' : ''}><span><b>Untested</b> (found elsewhere, not made yet)</span></label>
        <div class="row"><div style="flex:1">${inp('servings', 'Servings', e.servings)}</div><div style="flex:1">${inp('prep_time', 'Prep time', e.prep_time)}</div><div style="flex:1">${inp('cook_time', 'Cook time', e.cook_time)}</div></div>
        <h2>Sections</h2><p class="muted small">Use sections for parts made separately (filling, sauce, pasta...).${adm ? ' Tick <b>Required</b> on the ingredients that must be on hand for the fridge finder.' : ''}</p>
        ${e.sections.map((s, si) => `<div class="sec" data-id="${esc(s.id)}">
          <label class="field">Section name<input type="text" data-f="stitle" value="${esc(s.title)}"></label>
          ${s.ingredients.map((g, gi) => `<div class="ing-row" data-id="${esc(g.id)}">
            <input type="text" data-f="itext" value="${esc(g.text)}" placeholder="Ingredient, e.g. 2 cups chopped onion">
            <div class="row"><input type="text" data-f="iname" value="${esc(g.name)}" placeholder="Match name, e.g. onion" style="flex:1">
              ${pantry(g) ? '<span class="muted small">Assumed on hand</span>' : ''}
              <label class="check small"><input type="checkbox" data-f="ialt" ${g.alt ? 'checked' : ''}>Alt</label>
              <button type="button" class="ghost tiny" data-act="ing-rm" data-s="${si}" data-i="${gi}">${ic('close', '✕')}</button></div>${altPanel(g)}</div>`).join('')}
          <button type="button" class="ghost tiny" data-act="ing-add" data-s="${si}">+ Ingredient</button>
          <label class="field" style="margin-top:10px">Directions (press Enter for the next numbered step)<textarea data-f="dirs" placeholder="1. Preheat the oven to 425F.&#10;2. Chop the vegetables.&#10;3. Roast for 35 minutes.">${esc(numberedSteps(s.directions))}</textarea></label>
          ${e.sections.length > 1 ? `<button type="button" class="danger tiny" data-act="sec-rm" data-s="${si}">Remove section</button>` : ''}</div>`).join('')}
        <button type="button" class="ghost" data-act="sec-add">+ Add section</button>
        <label class="field" style="margin-top:12px">Notes<textarea data-f="notes">${esc(e.notes)}</textarea></label>
        <label class="field">Nutrition<textarea data-f="nutrition">${esc(e.nutrition)}</textarea></label>
        <button type="submit" style="width:100%">Save recipe</button></form>`;
  }
  views.edit = () => editorHtml();
  function collectEditor() {
    const f = document.getElementById('edit'); if (!f || !S.editor) return;
    const g = k => (f.querySelector(`:scope > [data-f="${k}"], :scope > label > [data-f="${k}"], :scope > .row [data-f="${k}"]`) || {}).value || '';
    const e = S.editor;
    e.name = g('name'); e.servings = g('servings'); e.prep_time = g('prep_time'); e.cook_time = g('cook_time');
    e.notes = g('notes'); e.nutrition = g('nutrition'); e.diet = g('diet');
    e.subcategories = g('subs').split(',').map(s => s.trim()).filter(Boolean);
    e.untested = f.querySelector(':scope > label > [data-f="untested"]').checked;
    e.categories = [...f.querySelectorAll('[data-cat]:checked')].map(x => x.dataset.cat);
    const vis = f.querySelector('input[name="vis"]:checked'); e.visibility = vis ? vis.value : 'world';
    const hh = g('hh'); if (hh) e.household_id = hh;
    e.sections = [...f.querySelectorAll('.sec')].map(sec => ({
      id: sec.dataset.id, title: sec.querySelector('[data-f="stitle"]').value,
      ingredients: [...sec.querySelectorAll('.ing-row')].map(row => ({
        id: row.dataset.id, text: row.querySelector('[data-f="itext"]').value, name: row.querySelector('[data-f="iname"]').value,
        required: false,
        alt: row.querySelector('[data-f="ialt"]').checked,
        alts: [...row.querySelectorAll('[data-alt]:checked')].map(x => x.dataset.alt)
      })),
      directions: cleanSteps(sec.querySelector('[data-f="dirs"]').value)
    }));
  }
  async function saveEditor() {
    collectEditor();
    const e = S.editor;
    if (!e.name.trim()) throw new Error('Give the recipe a name.');
    if (e.visibility === 'household' && !e.household_id) throw new Error('Choose a household.');
    const sections = e.sections.map(s => ({
      id: s.id, title: s.title.trim() || 'Main', directions: (s.directions || []).map(fmtStep),
      ingredients: s.ingredients.filter(i => i.text.trim()).map(i => ({ id: i.id, text: fmtIng(i.text), name: canon(norm(i.name) || guessName(i.text)), required: false, alt: !!i.alt && (i.alts || []).length > 0, alts: i.alt ? (i.alts || []) : [] }))
    }));
    const payload = Object.assign({}, e, { name: e.name.trim(), sections, household_id: e.visibility === 'household' ? e.household_id : null });
    const id = await rpc('rb_save_recipe', { p_token: S.token, p_recipe: payload });
    await reloadRecipes();
    S.editorKey = null; S.editor = null;
    toast('Saved!');
    location.hash = '#/recipe/' + id;
  }

  // ---------------------------------------------------------------- render
  function render() {
    if (!S.user) return renderAuth();
    const r = route();
    if (r.name === 'profile') { location.hash = '#/recipes'; return; }
    if (r.name === 'admin' && S.lastRoute !== 'admin') S.admin = null;
    if (r.name === 'edit' && S.editorKey !== r.arg) {
      if (!canAdd()) { location.hash = '#/recipes'; return; }
      const rec = r.arg === 'new' ? null : S.recipes.find(x => x.id === r.arg);
      S.editor = rec ? clone(rec) : blankRecipe(); S.editorKey = r.arg;
      ['servings', 'prep_time', 'cook_time', 'source', 'notes', 'nutrition', 'diet'].forEach(k => { if (S.editor[k] == null) S.editor[k] = ''; });
      if (!S.editor.visibility) S.editor.visibility = 'world';
    }
    const keepScroll = S.lastRoute === r.name && S.lastArg === r.arg;
    const y = window.scrollY;
    S.lastRoute = r.name; S.lastArg = r.arg;
    const view = views[r.name] || views.recipes;
    $app.innerHTML = header() + '<main>' + view(r.arg) + '</main>' + nav(r.name);
    if (r.name === 'admin' && S.admin === null && !S.adminLoading) loadAdmin();
    if (r.name === 'notifications' && S.unread) {
      rpc('rb_mark_notifications_read', T()).catch(() => {});
      S.notifs = S.notifs.map(n => Object.assign({}, n, { read: true })); setNotifs(S.notifs);
    }
    window.scrollTo(0, keepScroll ? y : 0);
  }

  // --------------------------------------------------------------- events
  async function authGuard(fn) { try { await fn(); } catch (e) { S.auth.msg = { t: 'err', m: e.message }; renderAuth(); } }
  document.addEventListener('submit', e => {
    e.preventDefault();
    const id = e.target.id;
    if (id === 'edit') return guard(saveEditor);
    if (id === 'f-review') return guard(async () => {
      const f = document.getElementById('f-review'), n = Number(f.dataset.rating);
      if (!n) throw new Error('Pick a star rating first.');
      await rpc('rb_review_recipe', { p_token: S.token, p_recipe_id: f.dataset.recipe, p_rating: n, p_comment: document.getElementById('rv-comment').value });
      delete S.reviews[f.dataset.recipe]; S.recipes = await rpc('rb_get_recipes', T());
      toast('Thanks for the review'); render();
    });
    if (id === 'f-username') return guard(async () => {
      const nn = document.getElementById('un-new').value.trim(), pin = document.getElementById('un-pin').value;
      if (!nn) throw new Error('Type the new username.');
      if (!pinOk(pin)) throw new Error('Type your PIN (4 to 8 numbers).');
      S.user = await rpc('rb_request_username', { p_token: S.token, p_new: nn, p_pin: pin });
      lsSet('rb_user', JSON.stringify(S.user));
      toast(S.user.role === 'admin' ? 'Username changed' : 'Request sent');
      location.hash = '#/recipes';
    });
    if (id && id.startsWith('f-')) return authGuard(() => onAuthSubmit(id));
  });

  document.addEventListener('input', e => {
    const t = e.target;
    if (t.id === 'q') { S.q = t.value; document.getElementById('rlist').innerHTML = recipeCards(); }
    else if (t.id === 'fq') { S.fq = t.value; document.getElementById('fchips').innerHTML = fridgeChips(); }
    else if (t.id === 'ctitle' && S.draft) S.draft.title = t.value;
    else if (t.dataset && t.dataset.f === 'dirs' && !e.isComposing) renumber(t);
    else if (t.dataset && t.dataset.f === 'itext') { showSug(t); prefillName(t); }
    else if (t.dataset && t.dataset.f === 'iname') delete t.dataset.auto;
  });

  document.addEventListener('change', e => {
    if (e.target.id === 'pl-freq') { const p = curPlan(); p.frequency = e.target.value; p.base = null; p.blocks.forEach(() => {}); savePlan(); return render(); }
    if (e.target.id === 'pl-hh') { S.planHid = e.target.value; return render(); }
    if (e.target.id === 'recfile') {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      importFile(f); e.target.value = '';
      return;
    }
    const t = e.target, d = t.dataset || {};
    if (d.key) {
      const k = d.key, on = t.checked;
      on ? S.checks.add(k) : S.checks.delete(k);
      guard(() => rpc('rb_set_check', { p_token: S.token, p_key: k, p_checked: on }));
    } else if (d.swap) {
      if (t.value) S.swaps[d.swap] = t.value; else delete S.swaps[d.swap];
      render();
    } else if (d.part !== undefined && S.draft) {
      const p = S.draft.parts[Number(d.part)];
      if (d.k === 'recipe') {
        p.recipe_id = t.value; const r = S.recipes.find(x => x.id === t.value);
        p.section_id = r && r.sections.length === 1 ? r.sections[0].id : '';
      } else p.section_id = t.value;
      render();
    } else if (d.altmaster !== undefined) {
      const row = t.closest('.ing-row'), kind = d.altmaster;
      row.querySelectorAll('[data-alt]').forEach(c => {
        const isMeat = c.dataset.meat === '1';
        if (kind === 'all' || (kind === 'meat' && isMeat) || (kind === 'plant' && !isMeat)) { c.checked = t.checked; c.closest('label').classList.toggle('on', t.checked); }
      });
      syncMasters(row);
    } else if (d.alt !== undefined) {
      t.closest('label').classList.toggle('on', t.checked); syncMasters(t.closest('.ing-row'));
    } else if (d.f === 'ialt') {
      collectEditor(); render();
    } else if (d.cat !== undefined) {
      t.closest('label').classList.toggle('on', t.checked);
    } else if (t.name === 'vis') {
      collectEditor(); render();
    }
  });

  document.addEventListener('beforeinput', e => {
    const ta = e.target; if (!ta.dataset || ta.dataset.f !== 'dirs') return;
    if (e.inputType === 'insertLineBreak' || e.inputType === 'insertParagraph') {
      e.preventDefault(); ta.setRangeText('\n', ta.selectionStart, ta.selectionEnd, 'end'); renumber(ta);
    } else if (e.inputType === 'deleteContentBackward' && ta.selectionStart === ta.selectionEnd) {
      const v = ta.value, pos = ta.selectionStart, ls = v.lastIndexOf('\n', pos - 1) + 1;
      if (/^\d+\. $/.test(v.slice(ls, pos)) && (pos === v.length || v[pos] === '\n')) {   // backspace on an empty step removes it
        e.preventDefault();
        const from = ls > 0 ? ls - 1 : ls, to = (ls === 0 && v[pos] === '\n') ? pos + 1 : pos;
        ta.setRangeText('', from, to, 'end');
        if (ta.value) renumber(ta);
      }
    }
  });
  document.addEventListener('focusin', e => {
    const t = e.target;
    if (t.dataset && t.dataset.f === 'dirs' && !t.value.trim()) { t.value = '1. '; t.setSelectionRange(3, 3); }
  });
  document.addEventListener('focusout', e => {
    const t = e.target;
    if (t.dataset && t.dataset.f === 'dirs' && !cleanSteps(t.value).length) t.value = '';
  });

  function syncMasters(row) {
    row.querySelectorAll('[data-altmaster]').forEach(m => {
      const k = m.dataset.altmaster;
      const boxes = [...row.querySelectorAll('[data-alt]')].filter(c => k === 'all' || (k === 'meat') === (c.dataset.meat === '1'));
      m.checked = boxes.length > 0 && boxes.every(c => c.checked);
      m.closest('label').classList.toggle('on', m.checked);
    });
  }

  // remember which fridge categories are open (the toggle event does not bubble)
  function pickModal(title, items, onPick) {
    const old = document.querySelector('.modal'); if (old) old.remove();
    const m = document.createElement('div'); m.className = 'modal';
    m.innerHTML = `<div class="modal-card"><h3>${esc(title)}</h3><div class="chips modal-list">${items.length ? items.map(i => `<button type="button" class="chip" data-i="${esc(i.id)}">${esc(i.name)}</button>`).join('') : '<p class="muted">Nobody to show.</p>'}</div><p style="margin:12px 0 0"><button type="button" class="ghost tiny" data-close="1">Cancel</button></p></div>`;
    m.addEventListener('click', e => {
      e.stopPropagation();
      if (e.target === m || e.target.dataset.close) return m.remove();
      const b = e.target.closest('[data-i]'); if (b) { m.remove(); onPick(b.dataset.i); }
    });
    document.body.appendChild(m);
  }
  function placeTip(ico) {
    const b = ico.querySelector('.tip-box'); if (!b) return;
    const vw = document.documentElement.clientWidth, vh = window.innerHeight, w = Math.min(240, vw - 24);
    b.style.width = w + 'px';
    const r = ico.getBoundingClientRect();
    b.style.left = Math.min(Math.max(12, r.right - w), vw - w - 12) + 'px'; b.style.right = 'auto';
    b.style.top = (r.bottom + 6) + 'px';
    const h = b.offsetHeight;
    if (r.bottom + 6 + h > vh - 12) b.style.top = Math.max(12, r.top - 6 - h) + 'px';
  }
  document.addEventListener('mouseover', e => { const t = e.target.closest && e.target.closest('.ico-tip'); if (t) placeTip(t); });
  window.addEventListener('scroll', () => document.querySelectorAll('.ico-tip.show').forEach(placeTip), { passive: true });
  window.addEventListener('resize', () => document.querySelectorAll('.ico-tip.show').forEach(placeTip));
  document.addEventListener('toggle', e => {
    const el = e.target;
    if (el.classList && el.classList.contains('fcat')) { el.open ? S.fopen.add(el.dataset.fcat) : S.fopen.delete(el.dataset.fcat); }
  }, true);

  document.addEventListener('mousedown', e => { if (e.target.closest('.sug')) e.preventDefault(); });
  document.addEventListener('toggle', e => { if (e.target.matches && e.target.matches('details.subs')) S.subOpen = e.target.open; }, true);
  document.addEventListener('click', e => {
    if (e.target.closest('.tip-box')) { e.preventDefault(); e.stopPropagation(); return; }
    const nq = e.target.closest('.ico-tip'), open = document.querySelector('.ico-tip.show');
    if (open && !nq) { open.classList.remove('show'); e.preventDefault(); e.stopPropagation(); return; }
    document.querySelectorAll('.ico-tip.show').forEach(x => { if (x !== nq) x.classList.remove('show'); });
    if (nq) { e.preventDefault(); e.stopPropagation(); nq.classList.toggle('show'); placeTip(nq); return; }
    if (!e.target.closest('.usermenu')) { const m = document.getElementById('umenu'); if (m) m.classList.add('hide'); }
    const goEl = e.target.closest('[data-go]');
    const actEl = e.target.closest('[data-act]');
    if (actEl) { e.preventDefault(); return handleAct(actEl); }
    if (goEl) { const to = goEl.dataset.go; if (location.hash === '#/' + to) render(); else location.hash = '#/' + to; }
  });

  // no pinch-zoom
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(ev => document.addEventListener(ev, e => e.preventDefault()));

  // ---- ingredient suggestions while typing in the recipe editor
  const QTY_RE = /^[\d\s\/.\-½¼¾⅓⅔]*(?:(?:cups?|tbsp|tsp|tablespoons?|teaspoons?|oz|ounces?|lbs?|pounds?|g|kg|ml|l|cans?|bags?|cloves?|pinch(?:es)?|large|medium|small|bunch(?:es)?|of)\b\s*)*/i;
  function ingSuggestions(q) {
    const set = new Set(Object.keys(ENTRY).filter(k => ENTRY[k].label === k));
    const add = i => { const n = norm(i.name || guessName(i.text || '')); if (n && n.length > 1) set.add(n); };
    (S.recipes || []).forEach(r => (r.sections || []).forEach(s => (s.ingredients || []).forEach(add)));
    if (S.editor) (S.editor.sections || []).forEach(s => (s.ingredients || []).forEach(add));
    return [...set].filter(l => l.includes(q) && l !== q).sort((x, y) => (y.startsWith(q) - x.startsWith(q)) || x.localeCompare(y)).slice(0, 8);
  }
  function showSug(input) {
    const row = input.closest('.ing-row'); if (!row) return;
    const old = row.querySelector('.sugs'); if (old) old.remove();
    const q = norm(input.value.replace(QTY_RE, '').trim());
    if (!q) return;
    const list = ingSuggestions(q);
    if (!list.length) return;
    const box = document.createElement('div'); box.className = 'sugs';
    box.innerHTML = list.map(l => `<button type="button" class="chip sug" data-act="sug" data-v="${esc(l)}">${esc(disp(l))}</button>`).join('');
    input.after(box);
  }
  function cupboardMatch(text) {
    const t = ' ' + norm(String(text).replace(QTY_RE, '')).replace(/[^a-zà-ÿ' ]/g, ' ').replace(/\s+/g, ' ') + ' ';
    let best = '';
    const seen = new Set();
    const cands = fridgeItems().map(i => [i.label, i.label]).concat(Object.keys(ENTRY).map(k => [k, ENTRY[k].label]));
    for (const [k, lab] of cands) {
      if (!k || seen.has(k) || isPantry(k) || k.length <= best.length) continue;
      seen.add(k);
      const forms = [k, k + 's', k + 'es', k.replace(/ies$/, 'y'), k.replace(/es$/, ''), k.replace(/s$/, '')];
      if (forms.some(f => f && t.includes(' ' + f + ' '))) best = lab;
    }
    return best;
  }
  function prefillName(inp) {
    const row = inp.closest('.ing-row'); if (!row) return;
    const nm = row.querySelector('[data-f="iname"]'); if (!nm) return;
    if (nm.value.trim() && !nm.dataset.auto) return;
    const m = cupboardMatch(inp.value);
    if (m) { nm.value = m; nm.dataset.auto = '1'; } else if (nm.dataset.auto) { nm.value = ''; delete nm.dataset.auto; }
  }
  function pickSug(el) {
    const row = el.closest('.ing-row'); if (!row) return;
    const inp = row.querySelector('[data-f="itext"]'), nm = row.querySelector('[data-f="iname"]');
    const prefix = (inp.value.match(QTY_RE) || [''])[0];
    inp.value = prefix + el.dataset.v;
    if (nm && (!nm.value.trim() || nm.dataset.auto)) { nm.value = el.dataset.v; nm.dataset.auto = '1'; }
    const b = row.querySelector('.sugs'); if (b) b.remove();
    inp.focus();
  }

  function handleAct(el) {
    const d = el.dataset, act = d.act;
    switch (act) {
      case 'sug': return pickSug(el);
      case 'pl-day': return dayModal(d.d);
      case 'pl-month': { const mm = S.planMonth.m + Number(d.d); S.planMonth = { y: S.planMonth.y + Math.floor(mm / 12), m: ((mm % 12) + 12) % 12 }; return render(); }
      case 'pl-people': { const p = curPlan(); p.people = Math.max(1, Math.min(20, p.people + Number(d.d))); savePlan(); return render(); }
      case 'pl-auto': { const n = autoPlan(curPlan()); savePlan(); render(); toast(n ? 'Planned ' + n + ' day' + (n === 1 ? '' : 's') : 'Nothing to fill in, or no tested dinner recipes yet.'); return; }
      case 'pl-clear': { const p = curPlan(); const ym = S.planMonth.y + '-' + pad2(S.planMonth.m + 1); p.blocks = p.blocks.filter(b => b.manual || b.date.slice(0, 7) !== ym); savePlan(); return render(); }
      case 'pl-list': { const p = curPlan(); if (!(p.basics || {})[d.t]) return askBasics(d.t); return showList(d.t); }
      case 'paste-open': {
        const old = document.querySelector('.modal'); if (old) old.remove();
        const m = document.createElement('div'); m.className = 'modal';
        m.innerHTML = `<div class="modal-card"><h3>Paste a recipe <span class="beta">Beta</span></h3><p class="muted small">Paste the recipe text, ideally in the format shown in the tip card. If there are no headings, I'll guess.</p><textarea id="pastebox" rows="10" placeholder="Title&#10;Ingredients:&#10;- 2 cups flour&#10;Directions:&#10;1. Mix it" style="width:100%"></textarea><div class="row" style="margin-top:10px"><button type="button" data-paste-go="1">Import</button><button type="button" class="ghost" data-close="1">Cancel</button></div></div>`;
        m.addEventListener('click', e => {
          e.stopPropagation();
          if (e.target === m || e.target.dataset.close) return m.remove();
          if (e.target.dataset.pasteGo) { const t = document.getElementById('pastebox').value; if (t.trim().length < 5) { toast('Paste the recipe text first.'); return; } m.remove(); importText(t); }
        });
        document.body.appendChild(m); document.getElementById('pastebox').focus(); return;
      }
      case 'export-recipes': {
        const data = S.recipes.map(r => ({ name: r.name, categories: r.categories, subcategories: r.subcategories, diet: r.diet, untested: r.untested, visibility: r.visibility, household: r.household_name || null, servings: r.servings, prep_time: r.prep_time, cook_time: r.cook_time, source: r.source, notes: r.notes, nutrition: r.nutrition, sections: r.sections }));
        const url = URL.createObjectURL(new Blob([JSON.stringify({ exported: new Date().toISOString(), recipes: data }, null, 1)], { type: 'application/json' }));
        const el2 = document.createElement('a'); el2.href = url; el2.download = 'cremcipe-recipes.json'; document.body.appendChild(el2); el2.click(); el2.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
        toast('Exported ' + data.length + ' recipes'); return;
      }
      case 'rv-star': { const f = document.getElementById('f-review'); if (!f) return; f.dataset.rating = d.n; document.getElementById('rv-stars').innerHTML = starRow(Number(d.n), true); return; }
      case 'rv-del': return guard(async () => { await rpc('rb_delete_review', { p_token: S.token, p_review_id: d.id }); delete S.reviews[d.r]; S.recipes = await rpc('rb_get_recipes', T()); render(); });
      case 'tpl-dl': return downloadTemplate();
      case 'menu': { const m = document.getElementById('umenu'); if (m) m.classList.toggle('hide'); return; }
      case 'auth': S.auth = { mode: d.mode, username: S.auth.username, msg: null }; return renderAuth();
      case 'cat': S.cat = d.v; S.sub = ''; document.getElementById('subimg').innerHTML = ''; document.getElementById('catchips').innerHTML = catChips(); document.getElementById('rlist').innerHTML = recipeCards(); return;
      case 'diet': S.diet = d.v; document.getElementById('dietchips').innerHTML = dietChips(); document.getElementById('catchips').innerHTML = catChips(); document.getElementById('rlist').innerHTML = recipeCards(); return;
      case 'sub': S.sub = S.sub === d.v ? '' : d.v; document.getElementById('subimg').innerHTML = subImg(); document.getElementById('catchips').innerHTML = catChips(); document.getElementById('rlist').innerHTML = recipeCards(); return;
      case 'fridge': if (S.fridge.has(d.v)) { S.fridge.delete(d.v); delete S.fqty[d.v]; } else S.fridge.add(d.v); return refreshFridge(true);
      case 'fqty': S.fqty[d.v] = Math.max(1, Math.min(99, qtyOf(d.v) + Number(d.d))); return refreshFridge(false);
      case 'fridge-clear': S.fridge = new Set(); S.fqty = {}; S.fq = ''; return render();
      case 'print': { const r = S.recipes.find(x => x.id === d.id); if (r) printRecipe(r); return; }
      case 'uncheck': return guard(async () => {
        const prefixes = d.prefixes.split(',').filter(Boolean);
        await Promise.all(prefixes.map(p => rpc('rb_clear_checks', { p_token: S.token, p_prefix: p })));
        [...S.checks].forEach(k => { if (prefixes.some(p => k.startsWith(p))) S.checks.delete(k); });
        render();
      });
      case 'vote': return guard(async () => {
        const c = S.combos.find(x => x.id === d.id);
        await rpc('rb_vote', { p_token: S.token, p_combo_id: d.id, p_vote: c.my_vote === d.v ? null : d.v });
        await reloadCombos(); render();
      });
      case 'combo-new': S.draft = null; location.hash = '#/combo-new'; return;
      case 'combo-from': S.draft = { title: '', parts: [{ recipe_id: d.id, section_id: (S.recipes.find(x => x.id === d.id).sections[0] || {}).id || '' }, { recipe_id: '', section_id: '' }] }; location.hash = '#/combo-new'; return;
      case 'part-add': S.draft.parts.push({ recipe_id: '', section_id: '' }); return render();
      case 'part-rm': S.draft.parts.splice(Number(d.i), 1); return render();
      case 'combo-save': return guard(async () => {
        const dr = S.draft;
        if (dr.title.trim().length < 2) throw new Error('Give your combo a name.');
        if (dr.parts.some(p => !p.recipe_id || !p.section_id)) throw new Error('Choose a recipe and section for every part.');
        await rpc('rb_create_combo', { p_token: S.token, p_title: dr.title.trim(), p_parts: dr.parts });
        S.draft = null; await reloadCombos(); toast('Combo shared!'); location.hash = '#/combos';
      });
      case 'promote': return guard(async () => {
        if (!confirm('Add this combo to the recipe list as a full recipe?')) return;
        const id = await rpc('rb_promote_combo', { p_token: S.token, p_id: d.id });
        await Promise.all([reloadRecipes(), reloadCombos()]); toast('Added as a recipe'); location.hash = '#/recipe/' + id;
      });
      case 'delete-combo': return guard(async () => {
        if (!confirm('Delete this combo?')) return;
        await rpc('rb_delete_combo', { p_token: S.token, p_id: d.id }); await reloadCombos(); render();
      });
      case 'req-admin': return guard(async () => { S.user = await rpc('rb_request_admin', T()); toast('Request sent'); render(); });
      case 'logout': return signOut(false);
      case 'toggle-untested': return guard(async () => {
        const r = clone(S.recipes.find(x => x.id === d.id)); r.untested = !r.untested;
        await rpc('rb_save_recipe', { p_token: S.token, p_recipe: r }); await reloadRecipes(); render();
      });
      case 'delete-recipe': return guard(async () => {
        if (!confirm('Delete this recipe for everyone? This cannot be undone.')) return;
        await rpc('rb_delete_recipe', { p_token: S.token, p_id: d.id }); await reloadRecipes(); toast('Deleted'); location.hash = '#/recipes';
      });
      case 'adm-yes': case 'adm-no': return guard(async () => { await rpc('rb_admin_resolve_admin', { p_token: S.token, p_user_id: d.id, p_approve: act === 'adm-yes' }); await loadAdmin(); });
      case 'reset-yes': case 'reset-no': return guard(async () => { await rpc('rb_admin_resolve_reset', { p_token: S.token, p_user_id: d.id, p_approve: act === 'reset-yes' }); await loadAdmin(); });
      case 'un-yes': case 'un-no': return guard(async () => { await rpc('rb_admin_resolve_username', { p_token: S.token, p_user_id: d.id, p_approve: act === 'un-yes' }); await loadAdmin(); });
      case 'rename': return guard(async () => {
        const nn = (window.prompt('New username for ' + d.name + ':', d.name) || '').trim();
        if (!nn || nn === d.name) return;
        await rpc('rb_admin_rename', { p_token: S.token, p_user_id: d.id, p_new: nn });
        if (d.id === S.user.id) S.user = await rpc('rb_me', T());
        toast('Username changed'); await loadAdmin();
      });
      case 'role': return guard(async () => { await rpc('rb_admin_set_role', { p_token: S.token, p_user_id: d.id, p_role: d.role }); await loadAdmin(); });
      case 'hh-create': return guard(async () => {
        const name = (document.getElementById('hhname') || {}).value || '';
        await rpc('rb_create_household', { p_token: S.token, p_name: name }); toast('Household created'); await loadAdmin();
      });
      case 'hh-del': return guard(async () => {
        if (!confirm('Delete this household? Its private recipes will then only be visible to admins and whoever added them.')) return;
        await rpc('rb_delete_household', { p_token: S.token, p_id: d.id }); await loadAdmin();
      });
      case 'hh-add': case 'hh-rm': {
        const adding = act === 'hh-add', h = (S.households || []).find(x => x.id === d.id); if (!h) return;
        const list = adding ? S.admin.filter(u => !h.members.some(m => m.id === u.id)).map(u => ({ id: u.id, name: u.username })) : h.members.map(m => ({ id: m.id, name: m.username }));
        return pickModal((adding ? 'Add to ' : 'Remove from ') + h.name, list, u => guard(async () => {
          await rpc(adding ? 'rb_add_to_household' : 'rb_remove_from_household', { p_token: S.token, p_household_id: h.id, p_user_id: u });
          toast(adding ? 'Added' : 'Removed'); await loadAdmin();
        }));
      }
      // editor structure changes: save what was typed first, then change, then redraw
      case 'ing-add': collectEditor(); S.editor.sections[Number(d.s)].ingredients.push({ id: 'i' + uid(), text: '', name: '', required: false }); return render();
      case 'ing-rm': collectEditor(); S.editor.sections[Number(d.s)].ingredients.splice(Number(d.i), 1); return render();
      case 'sec-add': collectEditor(); S.editor.sections.push({ id: 's' + uid(), title: '', ingredients: [{ id: 'i' + uid(), text: '', name: '', required: false }], directions: [] }); return render();
      case 'sec-rm': collectEditor(); if (confirm('Remove this section?')) { S.editor.sections.splice(Number(d.s), 1); render(); } return;
      case 'edit-cancel': S.editorKey = null; S.editor = null; location.hash = '#/recipes'; return;
    }
  }

  window.addEventListener('hashchange', render);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
  setInterval(() => { if (!document.hidden) sync(); }, 60000);

  // ------------------------------------------------------------------ start
  async function init() {
    if ('serviceWorker' in navigator) {
      // Check for a new version every time the app opens or comes back to the front, then reload once it is ready.
      const hadController = !!navigator.serviceWorker.controller;
      let pending = false;
      const reloadNow = () => { if (/^#\/(edit|combo-new)/.test(location.hash)) { pending = true; return; } location.reload(); };
      navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
        const check = () => reg.update().catch(() => {});
        check();
        document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
        setInterval(check, 30 * 60 * 1000);
      }).catch(() => {});
      navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) reloadNow(); });
      window.addEventListener('hashchange', () => { if (pending && !/^#\/(edit|combo-new)/.test(location.hash)) location.reload(); });
    }
    if (!S.token) return render();
    try {
      S.user = await rpc('rb_me', T());
      lsSet('rb_user', JSON.stringify(S.user));
      await loadAll();
    } catch (e) {
      if (e.network && lsGet('rb_user') && lsGet('rb_recipes')) {
        S.user = JSON.parse(lsGet('rb_user')); S.recipes = JSON.parse(lsGet('rb_recipes')); S.offline = true;
      } else { S.token = null; S.user = null; lsSet('rb_token', null); }
    }
    render();
  }
  init();
})();
