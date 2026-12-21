#!/usr/bin/env node
// Validate every <skills>/<name>/SKILL.md against the Agent Skills spec
// (https://agentskills.io/specification), and every relative link in it.
//
// Ported from elayadesign/ai-design-skills scripts/validate_skills.py (MIT).
// This repo has no Python dependencies, so the frontmatter reader below handles
// the YAML subset SKILL.md files use: plain, quoted, and block (> or |)
// scalars at the top level, plus indented maps such as `metadata:`.
//
// Usage: node scripts/validate-skills.mjs [skills_dir]   (default plugin/skills)
// Exits 1 if any skill has a problem.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const NAME_MAX = 64;
export const DESCRIPTION_MAX = 1024;
export const COMPATIBILITY_MAX = 500;
const NAME_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const KEY_LINE = /^([A-Za-z_][\w-]*):(?:\s+(.*))?$/;

function unquote(raw, line) {
  if (raw.startsWith('"')) {
    if (!/^"(?:[^"\\]|\\.)*"$/.test(raw)) throw new Error(`line ${line}: unclosed double quote`);
    return JSON.parse(raw);
  }
  if (raw.startsWith("'")) {
    if (!/^'(?:[^']|'')*'$/.test(raw)) throw new Error(`line ${line}: unclosed single quote`);
    return raw.slice(1, -1).replaceAll("''", "'");
  }
  // A plain scalar may not contain ": " or " #"; real YAML parsers reject or
  // truncate it, so a description that reads fine here would break elsewhere.
  if (/:\s/.test(raw)) throw new Error(`line ${line}: plain value contains ": ", quote it or use >`);
  if (/\s#/.test(raw)) throw new Error(`line ${line}: plain value contains " #", quote it or use >`);
  return raw;
}

/** Return { data, error }. Exactly one of them is null. */
export function readFrontmatter(text) {
  const lines = text.split(/\r?\n/);
  if (lines[0]?.trim() !== "---") {
    return { data: null, error: "file must start with a '---' frontmatter line" };
  }
  const end = lines.findIndex((line, i) => i > 0 && line.trim() === "---");
  if (end === -1) return { data: null, error: "frontmatter is missing its closing '---' line" };

  const data = {};
  try {
    for (let i = 1; i < end; i++) {
      const line = lines[i];
      if (!line.trim() || line.trimStart().startsWith("#")) continue;
      if (/^\s/.test(line)) throw new Error(`line ${i + 1}: unexpected indentation`);
      const match = line.match(KEY_LINE);
      if (!match) throw new Error(`line ${i + 1}: expected 'key: value'`);
      const [, key, rest = ""] = match;
      if (key in data) throw new Error(`line ${i + 1}: '${key}' appears twice`);

      // Collect the indented lines that belong to this key.
      const body = [];
      while (i + 1 < end && (/^\s/.test(lines[i + 1]) || !lines[i + 1].trim())) body.push(lines[++i]);
      while (body.length && !body.at(-1).trim()) body.pop();

      const value = rest.trim();
      if (/^[>|][+-]?$/.test(value)) {
        const indent = Math.min(...body.filter((l) => l.trim()).map((l) => l.match(/^\s*/)[0].length));
        const kept = body.map((l) => l.slice(indent));
        // Folding joins lines with a space; a blank line becomes one newline.
        data[key] = value.startsWith(">")
          ? kept.join("\n").trim().split(/\n\s*\n/).map((p) => p.split("\n").join(" ")).join("\n")
          : kept.join("\n").trim();
      } else if (value === "") {
        data[key] = body.length ? Object.fromEntries(body.filter((l) => l.trim()).map((l) => {
          const [, k, v = ""] = l.trim().match(KEY_LINE) ?? [];
          if (!k) throw new Error(`'${key}' has a line that is not 'key: value'`);
          return [k, v];
        })) : null;
      } else {
        if (body.some((l) => l.trim())) throw new Error(`line ${i + 1}: '${key}' continues onto an indented line, use >`);
        data[key] = unquote(value, i + 1);
      }
    }
  } catch (err) {
    return { data: null, error: `frontmatter is not valid YAML: ${err.message}` };
  }
  return { data, error: null };
}

function checkText(data, field, max, required) {
  if (!(field in data)) return required ? [`'${field}' is required`] : [];
  const value = data[field];
  if (typeof value !== "string") return [`'${field}' must be text`];
  if (!value.trim()) return [`'${field}' must not be empty`];
  if (value.length > max) return [`'${field}' is ${value.length} characters, the limit is ${max}`];
  return [];
}

/** Relative links in a markdown file that do not resolve to a file. */
export function brokenLinks(file, text) {
  const broken = [];
  // Strip fenced code so example links inside ``` blocks are not checked.
  const prose = text.replace(/^```[\s\S]*?^```/gm, "");
  for (const [, target] of prose.matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^[a-z]+:|^#|^\//i.test(target)) continue;
    const path = decodeURIComponent(target.split("#")[0]);
    if (!existsSync(resolve(dirname(file), path))) broken.push(target);
  }
  return broken;
}

/** Return a list of problems for one skill folder. */
export function validateSkill(skillDir) {
  const file = join(skillDir, "SKILL.md");
  if (!existsSync(file)) return ["SKILL.md is missing"];
  const text = readFileSync(file, "utf8");
  const { data, error } = readFrontmatter(text);
  if (error) return [error];

  const folder = skillDir.split(/[\\/]/).filter(Boolean).at(-1);
  const problems = checkText(data, "name", NAME_MAX, true);
  if (!problems.length) {
    if (!NAME_PATTERN.test(data.name)) {
      problems.push(`'name' is '${data.name}', use only lowercase letters, digits and single hyphens, not at the start or end`);
    }
    if (data.name !== folder) {
      problems.push(`'name' is '${data.name}' but the folder is '${folder}', they must match`);
    }
  }
  problems.push(...checkText(data, "description", DESCRIPTION_MAX, true));
  problems.push(...checkText(data, "compatibility", COMPATIBILITY_MAX, false));
  for (const link of brokenLinks(file, text)) problems.push(`link '${link}' does not resolve to a file`);
  return problems;
}

export function skillDirs(root) {
  return readdirSync(root)
    .map((name) => join(root, name))
    .filter((path) => statSync(path).isDirectory())
    .sort();
}

function main(argv) {
  const root = argv[2] ?? "plugin/skills";
  if (!existsSync(root) || !statSync(root).isDirectory()) {
    console.log(`${root}: folder not found`);
    return 1;
  }
  const dirs = skillDirs(root);
  if (!dirs.length) {
    console.log(`${root}: no skills found`);
    return 1;
  }
  let failed = 0;
  for (const dir of dirs) {
    const problems = validateSkill(dir);
    for (const problem of problems) console.log(`${join(dir, "SKILL.md")}: ${problem}`);
    if (problems.length) failed++;
  }
  console.log(`Checked ${dirs.length} skill(s), ${failed} with problems.`);
  return failed ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main(process.argv);
}
