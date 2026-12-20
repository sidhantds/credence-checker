import { measuredBullets, readmeFacts } from "./evidence.js";

// [dependency name, display name, what kind of project it points to]
const STACK = [
  ["fastapi", "FastAPI", "a REST API"], ["django", "Django", "a web application"], ["flask", "Flask", "a web application"],
  ["express", "Express", "a Node.js API"], ["@nestjs/core", "NestJS", "a Node.js API"], ["next", "Next.js", "a web application"],
  ["react", "React", "a web interface"], ["vue", "Vue", "a web interface"], ["svelte", "Svelte", "a web interface"],
  ["@angular/core", "Angular", "a web interface"], ["react-native", "React Native", "a mobile app"], ["expo", "Expo", "a mobile app"],
  ["torch", "PyTorch", "a machine learning project"], ["tensorflow", "TensorFlow", "a machine learning project"],
  ["scikit-learn", "scikit-learn", "a machine learning project"], ["transformers", "Hugging Face Transformers", "an NLP project"],
  ["langchain", "LangChain", "an LLM application"], ["pandas", "pandas", "a data analysis project"],
  ["streamlit", "Streamlit", "a data app"], ["gin-gonic/gin", "Gin", "a Go API"], ["spring-boot", "Spring Boot", "a Java service"],
];
const DATA = [
  ["sqlalchemy", "SQLAlchemy"], ["prisma", "Prisma"], ["mongoose", "MongoDB (Mongoose)"], ["psycopg", "PostgreSQL"],
  ["pg", "PostgreSQL"], ["sqlite3", "SQLite"], ["redis", "Redis"], ["supabase", "Supabase"], ["firebase", "Firebase"],
];
const TEST_TOOLS = [["pytest", "pytest"], ["jest", "Jest"], ["vitest", "Vitest"], ["playwright", "Playwright"], ["mocha", "Mocha"]];

const has = (text, dep) => new RegExp(`(^|[\\s"'/:=<>~,\\[])${dep.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([\\s"'=<>~,\\]\\[@:]|$)`, "im").test(text);
const listJoin = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

export function testPaths(repo) {
  return [...new Set(repo.files.filter(f => !/(^|\/)(vendor|node_modules|dist|build)\//i.test(f)
    && /(^|\/)(test_[^/]+|[^/]+_test)\.py$|\.(test|spec)\.[jt]sx?$|_test\.go$|Test\.java$/.test(f)))];
}

// Use a narrow set of standalone README measurements. Never infer an improvement.
function result(repo) {
  for (const line of readmeFacts(repo.readme)) {
    const accuracy = line.match(/^(?:achieved |reached )?((?:100|\d{1,2})(?:\.\d+)?% accuracy(?: on [\w ,-]{2,90})?)\.?$/i);
    if (accuracy && Number.parseFloat(accuracy[1]) <= 100) return accuracy[1];
    const m = line.trim().match(/^(?:[-*] )?(\d[\d,]* (?:endpoints|routes|records|datasets|unit tests|users|downloads))\.?$/i);
    if (m) return m[1];
  }
}

export function ruleBullets(repo) {
  const deps = Object.values(repo.manifests).join("\n");
  const sourcesFor = matches => Object.entries(repo.manifests)
    .filter(([, value]) => matches.some(([dep]) => has(value, dep))).map(([path]) => path);
  const files = repo.files;
  const lower = files.map((f) => f.toLowerCase());
  const find = (re) => files[lower.findIndex((f) => re.test(f))];

  const stack = STACK.filter(([dep]) => has(deps, dep));
  const data = DATA.filter(([dep]) => has(deps, dep));
  const tools = TEST_TOOLS.filter(([dep]) => has(deps, dep)).map(([, n]) => n);
  const entry = find(/(^|\/)(main|app|server|index|manage)\.(py|js|ts|go|java)$/);
  const tests = testPaths(repo);
  const testFile = tests[0] || find(/(^|\/)(tests?|__tests__|spec)\/|(^|\/)test_[^/]+\.py$|\.(test|spec)\.[jt]sx?$/);
  const ci = find(/^\.github\/workflows\/.+\.ya?ml$/);
  const docker = find(/(^|\/)dockerfile$|^docker-compose\.ya?ml$/);
  const model = find(/(^|\/)(models?|schema)(\.(py|ts|js|prisma|sql)|\/)/) || find(/\.sql$|\.prisma$/);
  const notebook = find(/\.ipynb$/);

  const bullets = [];
  const measure = result(repo);
  if (stack.length) {
    const names = [...new Set(stack.map(([, n]) => n))].slice(0, 3);
    bullets.push({ text: `Built ${stack[0][2]}${measure ? ` (README reports ${measure})` : ""} using ${listJoin(names)}.`, files: [...sourcesFor(stack.slice(0, 3)), entry].filter(Boolean) });
  } else if (notebook) {
    bullets.push({ text: "Explored and analysed data in Jupyter notebooks.", files: [notebook] });
  } else if (entry && repo.language) {
    const about = repo.description && !/\d/.test(repo.description) ? repo.description.replace(/\.$/, "").toLowerCase() : `the ${repo.name} project`;
    bullets.push({ text: `Wrote ${repo.language} code for ${about}.`, files: [entry] });
  }
  if (data.length) {
    bullets.push({ text: `Stored and queried data with ${listJoin([...new Set(data.map(([, n]) => n))].slice(0, 2))}.`, files: [...sourcesFor(data.slice(0, 2)), model].filter(Boolean) });
  }
  if (tests.length && tests.length <= 40 && !repo.partial) {
    const tool = tools.length ? ` with ${listJoin(tools.slice(0, 2))}` : "";
    bullets.push({ text: `Wrote automated tests${tool} across ${tests.length} test file${tests.length === 1 ? "" : "s"}.`,
      files: [...tests, ...sourcesFor(TEST_TOOLS)] });
  } else if (testFile) {
    bullets.push({ text: `Wrote automated tests${tools.length ? ` with ${listJoin(tools.slice(0, 2))}` : ""}.`, files: [testFile, ...sourcesFor(TEST_TOOLS)] });
  }
  if (ci) bullets.push({ text: "Set up continuous integration with GitHub Actions.", files: [ci] });
  if (docker) bullets.push({ text: "Packaged the application with Docker.", files: [docker] });

  const technologies = [...new Set([...(repo.language ? [repo.language] : []), ...stack.map(([, n]) => n), ...data.map(([, n]) => n), ...tools])];
  return {
    summary: repo.description || `A ${repo.language || "software"} project.`,
    technologies,
    bullets: [...measuredBullets(repo), ...bullets.filter(b => !repo.counts?.tests || !b.text.startsWith("Wrote automated tests"))].slice(0, 3),
  };
}
