#!/usr/bin/env node
// Installer for the golden-set-eval Claude skill.
// Zero dependencies — runs straight from `npx`. Copies the skill into a folder
// Claude Code reads, so it shows up as an available skill on next launch.
//
//   npx github:G59-Toneli/dataset-eval-skill            → user-level (~/.claude/skills)
//   npx github:G59-Toneli/dataset-eval-skill --project  → project-level (./.claude/skills)
//   ... --dir <path>                                     → a custom skills folder

import { cpSync, mkdirSync, existsSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SKILL_NAME = "golden-set-eval";
const here = dirname(fileURLToPath(import.meta.url));
const source = join(here, "..", SKILL_NAME);

if (!existsSync(source)) {
  console.error(`✗ Could not find the skill source at ${source}. The package may be incomplete.`);
  process.exit(1);
}

// Resolve the destination skills folder.
const args = process.argv.slice(2);
const dirFlag = args.indexOf("--dir");
let skillsRoot;
if (dirFlag !== -1 && args[dirFlag + 1]) {
  skillsRoot = resolve(args[dirFlag + 1]);
} else if (args.includes("--project")) {
  skillsRoot = join(process.cwd(), ".claude", "skills");
} else {
  skillsRoot = join(homedir(), ".claude", "skills");
}

const dest = join(skillsRoot, SKILL_NAME);

try {
  if (existsSync(dest)) rmSync(dest, { recursive: true, force: true });
  mkdirSync(skillsRoot, { recursive: true });
  cpSync(source, dest, { recursive: true });
} catch (err) {
  console.error(`✗ Install failed: ${err.message}`);
  process.exit(1);
}

console.log(`✓ Installed '${SKILL_NAME}' → ${dest}`);
console.log(`  Restart Claude Code (or run /reload-plugins) and ask it to "build a golden set".`);
