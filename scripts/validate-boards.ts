import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { lintBoard } from "../src/shared/boardLint.js";
import { FRAMEBOARD_EXT } from "../src/shared/fileFormat.js";
import { validateBoardDocument } from "../src/shared/schema.js";

const SKIP_DIRS = new Set([
  "node_modules",
  ".git",
  "dist",
  "dist-server",
  "data",
  "test-results",
  "playwright-report",
]);

function walkBoards(rootDir: string, found: string[] = []): string[] {
  for (const entry of readdirSync(rootDir)) {
    if (SKIP_DIRS.has(entry)) continue;
    const full = path.join(rootDir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      walkBoards(full, found);
    } else if (entry.toLowerCase().endsWith(FRAMEBOARD_EXT)) {
      found.push(full);
    }
  }
  return found.sort();
}

function main() {
  const args = process.argv.slice(2);
  const strict = args.includes("--strict");
  const targetArg = args.find((a) => !a.startsWith("-"));
  const targetDir = path.resolve(targetArg || process.cwd());
  const files = walkBoards(targetDir);
  if (files.length === 0) {
    console.log(`No *${FRAMEBOARD_EXT} files found under ${targetDir}.`);
    return;
  }

  let errors = 0;
  const byDir = new Map<string, string[]>();

  for (const file of files) {
    const rel = path.relative(targetDir, file);
    const dir = path.dirname(file);
    if (!byDir.has(dir)) byDir.set(dir, []);
    byDir.get(dir)!.push(path.basename(file));

    let raw: unknown;
    try {
      raw = JSON.parse(readFileSync(file, "utf8"));
    } catch (err) {
      console.error(`FAIL ${rel}: invalid JSON (${err instanceof Error ? err.message : String(err)})`);
      errors += 1;
      continue;
    }

    const res = validateBoardDocument(raw);
    if (!res.ok) {
      console.error(`FAIL ${rel}: ${res.error} — ${res.details}`);
      errors += 1;
      continue;
    }

    const frames = res.value.nodes.filter((n) => n.kind === "frame").length;
    const lint = lintBoard(res.value);
    console.log(
      `OK   ${rel} (v${res.value.schemaVersion}, ${frames} frame(s), ${res.value.nodes.length} nodes, ${res.value.edges.length} edges, depth ${lint.summary.depthScore}%, ${lint.summary.warnings} warn(s))`,
    );
    if (strict && lint.summary.warnings > 0) {
      for (const iss of lint.issues.filter((i) => i.severity === "warning")) {
        console.error(`WARN ${rel}: [${iss.code}] ${iss.message}`);
      }
      errors += lint.summary.warnings;
    }
  }

  // Astrolab-style layout check: if a folder with .frameboard.json boards has README.md,
  // verify every board filename is linked in that README.md.
  for (const [dir, names] of byDir) {
    const readmePath = path.join(dir, "README.md");
    let readme: string;
    try {
      readme = readFileSync(readmePath, "utf8");
    } catch {
      continue;
    }
    const relDir = path.relative(targetDir, dir) || ".";
    for (const name of names) {
      if (!readme.includes(name)) {
        console.error(`FAIL ${path.join(relDir, "README.md")}: missing link to "${name}"`);
        errors += 1;
      }
    }
  }

  if (errors > 0) {
    console.error(`\nValidation failed with ${errors} error(s).`);
    process.exit(1);
  }
  console.log(`\nValidated ${files.length} board file(s) successfully.`);
}

main();
