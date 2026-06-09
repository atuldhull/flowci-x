import type { RepoFile, StackProfile } from "../types";

// ─────────────────────────────────────────────────────────────
// Hybrid stack detection.
//
// Step 1 (this module): deterministic file-signal analysis. Fast,
//   free, explainable. Returns a confidence score.
// Step 2 (caller's job): if `needsLlm` is true (low confidence or
//   ambiguous monorepo), the caller asks the LLM to verify via
//   src/lib/ai/llm.ts. The deterministic result is always returned
//   so the system degrades gracefully with no AI available.
// ─────────────────────────────────────────────────────────────

interface DetectMatch {
  profile: Partial<StackProfile>;
  confidence: number;
  signals: string[];
}

function has(files: RepoFile[], name: string): RepoFile | undefined {
  return files.find((f) => f.path === name || f.path.endsWith("/" + name));
}

function readJson(file?: RepoFile): Record<string, any> | null {
  if (!file?.content) return null;
  try {
    return JSON.parse(file.content);
  } catch {
    return null;
  }
}

function detectPackageManager(files: RepoFile[]): string {
  if (has(files, "pnpm-lock.yaml")) return "pnpm";
  if (has(files, "yarn.lock")) return "yarn";
  if (has(files, "bun.lockb")) return "bun";
  if (has(files, "package-lock.json")) return "npm";
  if (has(files, "poetry.lock")) return "poetry";
  if (has(files, "Pipfile.lock")) return "pipenv";
  if (has(files, "requirements.txt") || has(files, "pyproject.toml")) return "pip";
  if (has(files, "go.sum") || has(files, "go.mod")) return "go";
  if (has(files, "Cargo.toml")) return "cargo";
  if (has(files, "pom.xml")) return "maven";
  if (has(files, "build.gradle") || has(files, "build.gradle.kts")) return "gradle";
  if (has(files, "Gemfile")) return "bundler";
  if (has(files, "composer.json")) return "composer";
  if (hasDotnet(files)) return "nuget";
  return "npm";
}

/** True if the repo contains a .NET project/solution file (arbitrary names). */
function hasDotnet(files: RepoFile[]): boolean {
  return files.some((f) => /\.(csproj|fsproj|sln)$/.test(f.path));
}

function detectNodeFramework(pkg: Record<string, any> | null): {
  framework: string;
  deployTarget: string;
  buildCommand: string;
  testCommand: string;
} {
  const deps = {
    ...(pkg?.dependencies ?? {}),
    ...(pkg?.devDependencies ?? {}),
  } as Record<string, string>;
  const scripts = (pkg?.scripts ?? {}) as Record<string, string>;
  const build = scripts.build ? "npm run build" : "";
  const test = scripts.test ? "npm test" : "";

  if (deps.next) return { framework: "Next.js", deployTarget: "vercel", buildCommand: build || "next build", testCommand: test };
  if (deps.nuxt) return { framework: "Nuxt", deployTarget: "vercel", buildCommand: build || "nuxt build", testCommand: test };
  if (deps["@nestjs/core"]) return { framework: "NestJS", deployTarget: "railway", buildCommand: build || "nest build", testCommand: test };
  if (deps.express || deps.fastify || deps.koa) return { framework: "Node API", deployTarget: "railway", buildCommand: build, testCommand: test };
  if (deps.vite && deps.react) return { framework: "React (Vite)", deployTarget: "vercel", buildCommand: build || "vite build", testCommand: test };
  if (deps.react) return { framework: "React", deployTarget: "vercel", buildCommand: build || "react-scripts build", testCommand: test };
  if (deps.vue) return { framework: "Vue", deployTarget: "vercel", buildCommand: build, testCommand: test };
  if (deps.svelte || deps["@sveltejs/kit"]) return { framework: "SvelteKit", deployTarget: "vercel", buildCommand: build, testCommand: test };
  return { framework: "Node.js", deployTarget: "railway", buildCommand: build, testCommand: test };
}

function detectPythonFramework(files: RepoFile[]): { framework: string; deployTarget: string } {
  const req = has(files, "requirements.txt")?.content ?? "";
  const pyproject = has(files, "pyproject.toml")?.content ?? "";
  const blob = (req + "\n" + pyproject).toLowerCase();
  if (blob.includes("fastapi")) return { framework: "FastAPI", deployTarget: "render" };
  if (blob.includes("flask")) return { framework: "Flask", deployTarget: "render" };
  if (blob.includes("django")) return { framework: "Django", deployTarget: "render" };
  if (blob.includes("streamlit")) return { framework: "Streamlit", deployTarget: "render" };
  return { framework: "Python", deployTarget: "render" };
}

/**
 * Run deterministic detection. Always returns a StackProfile; sets
 * `needsLlm` when the result is ambiguous/low-confidence.
 */
export function detectStack(files: RepoFile[]): StackProfile {
  const signals: string[] = [];
  const packageManager = detectPackageManager(files);
  let match: DetectMatch | null = null;

  const pkgFile = has(files, "package.json");
  const hasDocker = !!has(files, "Dockerfile");

  // A backend manifest alongside package.json usually means the package.json is
  // just frontend tooling (e.g. Laravel + Vite). If the JS side has no real
  // framework, prefer the backend stack instead of mislabelling it "Node.js".
  const backendManifest = !!(
    has(files, "requirements.txt") || has(files, "pyproject.toml") ||
    has(files, "go.mod") || has(files, "Cargo.toml") ||
    has(files, "pom.xml") || has(files, "build.gradle") || has(files, "build.gradle.kts") ||
    has(files, "Gemfile") || has(files, "composer.json") || hasDotnet(files)
  );
  const nodeGeneric = pkgFile ? detectNodeFramework(readJson(pkgFile)).framework === "Node.js" : false;
  const preferBackend = nodeGeneric && backendManifest;

  if (pkgFile && !preferBackend) {
    signals.push("package.json");
    const pkg = readJson(pkgFile);
    const node = detectNodeFramework(pkg);
    const isTs = !!has(files, "tsconfig.json");
    if (isTs) signals.push("tsconfig.json");
    match = {
      profile: {
        language: isTs ? "TypeScript" : "JavaScript",
        framework: node.framework,
        runtime: "node-20",
        buildCommand: node.buildCommand || "npm run build",
        installCommand: packageManager === "npm" ? "npm ci" : `${packageManager} install`,
        testCommand: node.testCommand || "npm test",
        deployTarget: hasDocker ? "docker" : node.deployTarget,
      },
      confidence: pkg ? 0.9 : 0.6,
      signals: [`framework:${node.framework}`, `pm:${packageManager}`],
    };
  } else if (has(files, "requirements.txt") || has(files, "pyproject.toml")) {
    signals.push(has(files, "requirements.txt") ? "requirements.txt" : "pyproject.toml");
    const py = detectPythonFramework(files);
    match = {
      profile: {
        language: "Python",
        framework: py.framework,
        runtime: "python-3.11",
        buildCommand: "pip install -r requirements.txt",
        installCommand: packageManager === "poetry" ? "poetry install" : "pip install -r requirements.txt",
        testCommand: "pytest",
        deployTarget: hasDocker ? "docker" : py.deployTarget,
      },
      confidence: 0.85,
      signals: [`framework:${py.framework}`, `pm:${packageManager}`],
    };
  } else if (has(files, "go.mod")) {
    signals.push("go.mod");
    match = {
      profile: {
        language: "Go",
        framework: "Go",
        runtime: "go-1.22",
        buildCommand: "go build ./...",
        installCommand: "go mod download",
        testCommand: "go test ./...",
        deployTarget: hasDocker ? "docker" : "railway",
      },
      confidence: 0.85,
      signals: ["framework:Go"],
    };
  } else if (has(files, "Cargo.toml")) {
    signals.push("Cargo.toml");
    match = {
      profile: {
        language: "Rust",
        framework: "Rust",
        runtime: "rust-stable",
        buildCommand: "cargo build --release",
        installCommand: "cargo fetch",
        testCommand: "cargo test",
        deployTarget: hasDocker ? "docker" : "railway",
      },
      confidence: 0.85,
      signals: ["framework:Rust"],
    };
  } else if (has(files, "pom.xml") || has(files, "build.gradle") || has(files, "build.gradle.kts")) {
    const gradle = !!(has(files, "build.gradle") || has(files, "build.gradle.kts"));
    signals.push(gradle ? "build.gradle" : "pom.xml");
    const blob = (
      (has(files, "pom.xml")?.content ?? "") +
      (has(files, "build.gradle")?.content ?? "") +
      (has(files, "build.gradle.kts")?.content ?? "")
    ).toLowerCase();
    const spring = blob.includes("spring-boot") || blob.includes("springframework");
    const kotlin = blob.includes("kotlin") || !!has(files, "build.gradle.kts");
    match = {
      profile: {
        language: kotlin ? "Kotlin" : "Java",
        framework: spring ? "Spring Boot" : gradle ? "Gradle" : "Maven",
        runtime: "java-21",
        buildCommand: gradle ? "./gradlew build" : "mvn -B package",
        installCommand: gradle ? "./gradlew dependencies" : "mvn -B dependency:go-offline",
        testCommand: gradle ? "./gradlew test" : "mvn test",
        deployTarget: hasDocker ? "docker" : "railway",
      },
      confidence: 0.82,
      signals: [`framework:${spring ? "Spring Boot" : gradle ? "Gradle" : "Maven"}`],
    };
  } else if (has(files, "Gemfile")) {
    signals.push("Gemfile");
    const gem = (has(files, "Gemfile")?.content ?? "").toLowerCase();
    const rails = gem.includes("rails");
    match = {
      profile: {
        language: "Ruby",
        framework: rails ? "Rails" : "Ruby",
        runtime: "ruby-3.3",
        buildCommand: "bundle install",
        installCommand: "bundle install",
        testCommand: gem.includes("rspec") ? "bundle exec rspec" : "bundle exec rake test",
        deployTarget: hasDocker ? "docker" : "render",
      },
      confidence: 0.8,
      signals: [`framework:${rails ? "Rails" : "Ruby"}`],
    };
  } else if (has(files, "composer.json")) {
    signals.push("composer.json");
    const comp = (has(files, "composer.json")?.content ?? "").toLowerCase();
    const laravel = comp.includes("laravel");
    const symfony = comp.includes("symfony");
    match = {
      profile: {
        language: "PHP",
        framework: laravel ? "Laravel" : symfony ? "Symfony" : "PHP",
        runtime: "php-8.3",
        buildCommand: "composer install --no-dev --optimize-autoloader",
        installCommand: "composer install",
        testCommand: "vendor/bin/phpunit",
        deployTarget: hasDocker ? "docker" : "railway",
      },
      confidence: 0.8,
      signals: [`framework:${laravel ? "Laravel" : symfony ? "Symfony" : "PHP"}`],
    };
  } else if (hasDotnet(files)) {
    signals.push(".csproj");
    match = {
      profile: {
        language: "C#",
        framework: ".NET",
        runtime: "dotnet-8",
        buildCommand: "dotnet build -c Release",
        installCommand: "dotnet restore",
        testCommand: "dotnet test",
        deployTarget: hasDocker ? "docker" : "railway",
      },
      confidence: 0.8,
      signals: ["framework:.NET"],
    };
  } else if (hasDocker) {
    // No language manifest, but a Dockerfile means we can still build/ship it.
    match = {
      profile: {
        language: "Docker",
        framework: "Container",
        runtime: "docker",
        buildCommand: "docker build -t app .",
        installCommand: "",
        testCommand: "",
        deployTarget: "docker",
      },
      confidence: 0.6,
      signals: ["framework:Container"],
    };
  }

  if (hasDocker) signals.push("Dockerfile");

  if (!match) {
    // No recognised manifest — return a low-confidence shell and flag for LLM.
    return {
      language: "Unknown",
      framework: "Unknown",
      packageManager,
      runtime: "node-20",
      buildCommand: "",
      installCommand: "",
      testCommand: "",
      deployTarget: hasDocker ? "docker" : "railway",
      confidence: 0.2,
      summary: "Could not deterministically detect the stack. Recommend AI verification.",
      signals,
      needsLlm: true,
    };
  }

  const p = match.profile;
  const profile: StackProfile = {
    language: p.language ?? "Unknown",
    framework: p.framework ?? "Unknown",
    packageManager,
    runtime: p.runtime ?? "node-20",
    buildCommand: p.buildCommand ?? "",
    installCommand: p.installCommand ?? "",
    testCommand: p.testCommand ?? "",
    deployTarget: p.deployTarget ?? "railway",
    confidence: match.confidence,
    summary: `${p.framework} project (${p.language}, ${packageManager}). Deploy target: ${p.deployTarget}. Detected from ${signals.join(", ")}.`,
    signals: [...signals, ...match.signals],
    needsLlm: match.confidence < 0.75,
  };
  return profile;
}
