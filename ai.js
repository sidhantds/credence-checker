import { measuredBullets, readmeFacts } from "./evidence.js";
import { ruleBullets, testPaths } from "./rules.js";

export function regenerate(repo, files, index) {
  const drafts = ruleBullets(repo).bullets;
  const next = drafts.find(b => b.files.some(f => files.includes(f))) || drafts[index];
  if (!next) return null;
  return { ...next, text: next.text.replace(/^Built /, "Developed ").replace(/^Wrote /, "Created ").replace(/^Set up /, "Configured ") };
}

const IGNORE = new Set("the a an and for of to from by at in with is was up over more than on per across".split(" "));

// Match a complete number and its adjacent metric. Keep percentages distinct from counts.
// A README match is documentary evidence only. A package version is never a performance metric.
function metrics(text) {
  const clean = text.toLowerCase().replace(/(\d),(?=\d{3}\b)/g, "$1").replace(/[*`_]/g, " ");
  return Array.from(clean.matchAll(/(?<![\w.])\d+(?:\.\d+)?(?:\s*%)?(?!\d|\.\d)/g), m => {
    const n = m[0].replace(/\s/g, "");
    const before = clean.slice(0, m.index).match(/([a-z]+)[\s:=()-]*$/)?.[1];
    const after = clean.slice(m.index + m[0].length).match(/^[\s-]*([a-z]+(?:[ -]+tests?\b)?)/)?.[1];
    const label = after && !IGNORE.has(after) ? after : before && !IGNORE.has(before) ? before : "";
    return { n, label: label.replace(/ +/g, " ") };
  });
}

export function check(bullet, repo) {
  const files = [...new Set((Array.isArray(bullet?.files) ? bullet.files : []).filter(f => typeof f === "string" && f.length > 0 && f.length <= 1024))];
  const text = typeof bullet?.text === "string" ? bullet.text.trim() : "";
  const missing = files.find(f => !repo.files.includes(f));
  const claims = metrics(text);
  // Reject goals, projections, and qualified measurements without their full context.
  const documented = readmeFacts(repo.readme).flatMap(line => line.split(/(?<=[.!?])\s+/))
    .filter(line => !/\b(targets?|goals?|planned?|plans?|aims?|expected|hypothetical|example|todo|not|never|baseline|estimated|desired)\b/i.test(line))
    .filter(line => !/\b(only|subset|accepted|filtered|threshold|confidence|when|for|on|under|at|with respect to)\b/i.test(line)
      || text.toLowerCase().includes(line.trim().replace(/\.$/, "").toLowerCase()))
    .flatMap(metrics);
  const paths = testPaths(repo);
  const sourceCount = measuredBullets(repo).find(b => b.text === text && b.files.every(f => files.includes(f)));
  const counted = sourceCount || !repo.partial && paths.length > 0 && paths.every(f => files.includes(f))
    && claims.length === 1 && text.includes(`across ${paths.length} test file${paths.length === 1 ? "" : "s"}`)
    && /^(Wrote|Created) automated tests(?: with [A-Za-z ,]+)? across \d+ test files?\.$/.test(text);
  const unmatched = !counted && claims.find(c => !c.label || !documented.some(d => d.n === c.n && d.label === c.label));
  let reason;
  if (Array.isArray(bullet?.files) && bullet.files.some(f => !files.includes(f))) reason = "A citation was invalid.";
  else if (!text) reason = "The bullet is empty.";
  else if (!files.length) reason = "No source file was cited.";
  else if (missing) reason = `No file named ${missing} in the repository.`;
  else if (unmatched) reason = `The README does not show “${[unmatched.n, unmatched.label].filter(Boolean).join(" ")}” with that metric. Check the number and its unit.`;
  return {
    text, files, verified: !reason,
    ...(repo.sha ? { commit: repo.sha, citations: citations(repo, files, text, sourceCount, counted ? [] : claims, documented) } : {}),
    evidence: reason ? "unsupported" : counted ? "counted" : claims.length ? "documented" : "paths",
    reason: reason || (sourceCount ? "Counted literal declarations in the cited files. This is a limited sample, not a runtime check." : counted ? "Counted distinct test files by name. This does not measure test cases or passing tests." : claims.length
      ? "The cited paths exist and the numbers match nearby metric labels in the README."
      : "The cited paths exist. Review the files to confirm the implementation."),
  };
}

// A file-presence match has no implied line-level implementation evidence.
function citations(repo, files, text, sourceCount, claims, documented) {
  const refs = [];
  function add(path, numbers, basis) {
    const lines = [...new Set(numbers)].sort((a, b) => a - b);
    if (!lines.length) return refs.push({ path, basis: "path" });
    for (const n of lines) {
      const prev = refs.at(-1);
      if (prev?.path === path && prev.end + 1 === n) prev.end = n;
      else refs.push({ path, start: n, end: n, basis });
    }
  }
  for (const path of files) {
    const lines = repo.counts?.[sourceCount?.type]?.lines?.filter(l => l.path === path).map(l => l.number) || [];
    if (lines.length) { add(path, lines, "declaration"); continue; }
    const manifest = repo.manifests?.[path];
    const hits = [];
    if (manifest) manifest.split(/\r?\n/).forEach((line, i) => {
      const dependency = line.trim().match(/^["']?([\w@./-]{2,})["']?\s*(?::|[<>=~!]|$)/)?.[1];
      const words = text.toLowerCase().split(/[^\w@/-]+/);
      if ((dependency && !["name","version","dependencies","scripts"].includes(dependency) && words.includes(dependency.toLowerCase()))
        || (path.endsWith("toml") && words.some(w => w.length >= 3 && line.toLowerCase().includes('"' + w + '"')))) hits.push(i + 1);
    });
    add(path, hits, "dependency");
  }
  const readme = repo.files.find(f => /^readme(?:\.\w+)?$/i.test(f));
  if (claims.length && readme) {
    const hits = [];
    repo.readme.split(/\r?\n/).forEach((line, i) => {
      if (metrics(line).some(m => claims.some(c => c.n === m.n && c.label === m.label)
        && documented.some(d => d.n === m.n && d.label === m.label))) hits.push(i + 1);
    });
    if (hits.length) add(readme, hits, "README");
  }
  return refs;
}
