import { ruleBullets } from "./rules.js";
import { check } from "./ai.js";
import { declarations, samplePaths } from "./evidence.js";

export function runExample({ name, sha, files }) {
  const paths = Object.keys(files).sort();
  const sourcePaths = samplePaths(paths.map(path => ({ path, type: "blob", size: files[path].length })));
  const repo = {
    sha, files: paths, name: name.split("/")[1],
    readme: files[paths.find(p => /(^|\/)readme\./i.test(p))]?.slice(0,24000) || "",
    counts: declarations(Object.fromEntries(sourcePaths.map(p => [p, files[p]]))),
    manifests: Object.fromEntries(paths.filter(p => /(^|\/)(package.json|pyproject.toml|requirements.txt)$/.test(p)).map(p => [p, files[p].slice(0,3000)]))
  };
  const draft = ruleBullets(repo);
  return { repo: name, branch: sha, paths, technologies: draft.technologies,
    bullets: draft.bullets.map(b => check(b, repo)) };
}

export async function refreshExample(snapshot) {
  if (!["pallets/flask", "expressjs/express"].includes(snapshot.repo)) return snapshot;
  try {
    const entries = await Promise.all(snapshot.paths.map(async path => {
      const r = await fetch(`https://raw.githubusercontent.com/${snapshot.repo}/${snapshot.branch}/${path}`,
        { next: { revalidate: 3600 }, signal: AbortSignal.timeout(4000) });
      if (!r.ok) throw new Error("Example unavailable");
      return [path, await r.text()];
    }));
    return { ...runExample({ name: snapshot.repo, sha: snapshot.branch, files: Object.fromEntries(entries) }), live: true };
  } catch { return snapshot; }
}
