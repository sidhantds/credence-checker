/** Ranking a GitHub account's projects for a role. Every point comes with a plain reason. */

export const ROLES = {
  software: ["Software engineer", []],
  backend: ["Backend engineer", ["python", "go", "java", "rust", "c#", "kotlin", "php", "ruby", "fastapi", "django", "flask",
    "express", "spring", "nestjs", "api", "rest", "graphql", "postgres", "sql", "mysql", "redis", "mongodb", "server",
    "backend", "microservice", "celery", "sqlalchemy"]],
  frontend: ["Frontend engineer", ["javascript", "typescript", "react", "next", "vue", "svelte", "angular", "tailwind", "css",
    "html", "vite", "frontend", "ui", "website", "web app", "redux"]],
  fullstack: ["Full-stack engineer", ["javascript", "typescript", "python", "react", "next", "vue", "express", "fastapi",
    "django", "flask", "node", "api", "postgres", "sql", "mongodb", "prisma", "full-stack", "fullstack"]],
  ml: ["Machine learning / data", ["python", "jupyter notebook", "pytorch", "torch", "tensorflow", "keras", "scikit-learn",
    "sklearn", "pandas", "numpy", "transformers", "huggingface", "model", "dataset", "machine learning", "ml",
    "deep learning", "nlp", "classification", "regression", "langchain", "llm", "rag", "opencv", "xgboost"]],
  data: ["Data analyst", ["python", "sql", "pandas", "numpy", "jupyter notebook", "excel", "tableau", "power bi", "powerbi",
    "dashboard", "visualization", "matplotlib", "seaborn", "plotly", "streamlit", "analysis", "analytics", "postgres", "duckdb"]],
  ai: ["AI engineer", ["python", "llm", "rag", "langchain", "llamaindex", "openai", "gemini", "anthropic", "transformers",
    "huggingface", "embeddings", "vector", "faiss", "chroma", "pinecone", "agent", "prompt", "fine-tuning", "pytorch"]],
  devops: ["DevOps / cloud", ["docker", "dockerfile", "kubernetes", "k8s", "terraform", "hcl", "ansible", "helm", "aws", "gcp",
    "azure", "ci", "github actions", "shell", "bash", "nginx", "monitoring", "prometheus", "infrastructure"]],
  mobile: ["Mobile developer", ["kotlin", "swift", "dart", "flutter", "react-native", "react native", "android", "ios", "expo",
    "jetpack", "swiftui", "mobile", "app"]],
};

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function keywordHits(text, words) {
  const t = String(text).toLowerCase();
  return words.filter((w) => new RegExp(`(?<![\\w-])${escape(w)}(?![\\w-])`).test(t));
}

const daysSince = (iso) => (Date.now() - new Date(iso).getTime()) / 86_400_000;

/** Rank from the repository list alone, to choose which few to read in full. */
export function quickScore(r, role) {
  const words = ROLES[role][1];
  const text = [r.name, r.description, r.language, ...(r.topics || [])].filter(Boolean).join(" ");
  const days = daysSince(r.pushed_at);
  return keywordHits(text, words).length * 3 + (r.description ? 2 : 0) + Math.min(r.stargazers_count || 0, 20) / 4
    + (days < 180 ? 3 : days < 365 ? 1 : 0) + Math.min(r.size || 0, 5000) / 2500;
}

/** Score with the files read, and say why. */
export function deepScore(repo, meta, role) {
  const words = ROLES[role][1];
  const lower = repo.files.map((f) => f.toLowerCase());
  const reasons = [];
  let score = 0;
  const hits = keywordHits(
    [meta.language, meta.description, ...(meta.topics || []), repo.readme.slice(0, 3000), JSON.stringify(repo.manifests)].filter(Boolean).join(" "),
    words,
  );
  if (words.length && hits.length) {
    score += Math.min(hits.length, 8) * 2;
    reasons.push(`Role keywords: ${hits.slice(0, 4).join(", ")}`);
  }
  if (lower.some((f) => /(^|\/)(tests?|__tests__|spec)(\/|$)|(^|\/)test_[^/]+\.py$|\.(test|spec)\.[jt]sx?$/.test(f))) {
    score += 4;
    reasons.push("Has tests");
  }
  if (lower.some((f) => f.startsWith(".github/workflows/"))) {
    score += 3;
    reasons.push("GitHub workflow files");
  }
  if (lower.some((f) => f.endsWith("dockerfile") || f.startsWith("docker-compose"))) {
    score += 2;
    reasons.push("Docker configuration");
  }
  if (repo.readme.length > 800) {
    score += 3;
    reasons.push("Documented README");
  }
  if (Object.values(repo.manifests).some(Boolean)) { score += 1; reasons.push("Dependency files"); }
  if (repo.files.length >= 15) { score += 2; reasons.push("At least 15 files"); }
  if ((meta.stargazers_count || 0) >= 5) {
    score += 2;
    reasons.push(`${meta.stargazers_count} stars`);
  }
  if (daysSince(meta.pushed_at) < 180) {
    score += 2;
    reasons.push("Updated in the last 6 months");
  }
  return { score, reasons };
}
