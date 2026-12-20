// Only count literal declarations in a bounded sample. Never execute project code.
const ignore = /(^|\/)(node_modules|vendor|dist|build|fixtures?|examples?|\.venv|coverage|generated)\//i;
const test = /(?:^|\/)test_[^/]+\.py$|_test\.py$|\.(?:spec|test)\.[jt]sx?$/;
const sql = /\.sql$/i;
const api = /(?:^|\/)(?:api|routes?|routers?|controllers?|server|main|app|index)(?:\/.*|[^/]*)\.(?:py|js|ts)$/i;

export function samplePaths(tree) {
  const paths = tree.filter(t => t.type === "blob" && t.size > 0 && t.size <= 80000 &&
    !ignore.test(t.path)).map(t => t.path);
  return [...new Set([api, sql, test].flatMap(re => paths.filter(p => re.test(p)).slice(0, 2)))];
}

export function declarations(sources) {
  const counts = new Map();
  let number;
  function add(type, key, path) {
    if (!counts.has(type)) counts.set(type, new Map());
    counts.get(type).set(key, {path, number});
  }
  for (const [path, source] of Object.entries(sources)) {
    if (!source || ignore.test(path)) continue;
    const python = path.endsWith(".py");
    const text = source.replace(/'''[\s\S]*?'''|"""[\s\S]*?"""|\/\*[\s\S]*?\*\/|`[^`]*`/g, block => block.replace(/[^\n]/g, " "));
    number = 0;
    for (const line of text.split(/\r?\n/)) {
      number++;
      if (line.length > 1000) continue;
      if (test.test(path)) {
        const m = python ? line.match(/^\s*(?:async\s+)?def\s+(test_\w+)\s*\(/)
          : line.match(/^\s*(?:it|test)\(\s*['"]([^'"]+)['"]\s*,/);
        if (m) add("tests", path + ":" + m[1], path);
      } else if (sql.test(path)) {
        const m = line.match(/^\s*create\s+table\s+(?:if\s+not\s+exists\s+)?["[]?([\w.]+)["\]]?\s*\(/i);
        if (m) add("tables", m[1].toLowerCase(), path);
      } else if (api.test(path)) {
        const m = line.match(/^\s*(@?)(?:app|api|router|server)\.(get|put|patch|post|delete|options|head)\(\s*['"](\/[^'"]*)['"]\s*[,)]/i);
        if (m && !!m[1] === python) add("routes", m[2].toLowerCase() + ":" + m[3], path);
      }
    }
  }
  return Object.fromEntries([...counts].map(([type, keys]) =>
    [type, { n: keys.size, files: [...new Set([...keys.values()].map(v => v.path))], lines: [...keys.values()] }]));
}

export function measuredBullets(repo) {
  const drafts = [];
  const code = repo.counts || {};
  for (const type of ["routes", "tables", "tests"]) {
    if (!code[type]) continue;
    const { n, files } = code[type];
    const plural = n === 1 ? "" : "s";
    const text = {
      routes: `Implemented ${n} HTTP route${plural} by defining handlers for distinct method and path combinations.`,
      tables: `Defined ${n} database table${plural} using SQL CREATE TABLE statements.`,
      tests: `Added ${n} automated test${plural} by writing named test cases.`,
    }[type];
    drafts.push({ text, files, type });
  }
  return drafts;
}

export function readmeFacts(readme = "") {
  let skip = false, fenced = false;
  const facts = [];
  for (const raw of readme.split(/\r?\n/)) {
    if (/^\s*(?:```|~~~)/.test(raw)) { fenced = !fenced; continue; }
    if (fenced) continue;
    const line = raw.trim().replace(/[*]/g, "").replace(/^[-+]\s+/, "");
    const risky = /\b(targets?|goals?|plans?|planned|aims?|expected|examples?|todo|hypothetical|not|never|baseline|estimated|desired|roadmap|future|proposed)\b/i.test(line);
    if (/^#/.test(line) || /:$/.test(line)) skip = risky;
    if (!skip && !risky && line.length <= 500) facts.push(line);
  }
  return facts;
}
