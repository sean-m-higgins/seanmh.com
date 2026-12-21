import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { readFrontmatter, skillDirs, validateSkill } from "../scripts/validate-skills.mjs";

const repo = fileURLToPath(new URL("..", import.meta.url));
const read = (path) => readFileSync(join(repo, path), "utf8");

describe("validateSkill", () => {
  const root = mkdtempSync(join(tmpdir(), "skills-"));
  after(() => rmSync(root, { recursive: true, force: true }));
  let n = 0;
  const skill = (content, folder = "my-skill") => {
    const dir = join(root, String(n++), folder);
    mkdirSync(dir, { recursive: true });
    if (content !== null) writeFileSync(join(dir, "SKILL.md"), content);
    return dir;
  };
  const fm = (fields) => `---\n${fields}\n---\n\n# Body\n`;
  const ok = "name: my-skill\ndescription: Builds things. Use when building.";

  test("accepts a valid skill", () => assert.deepEqual(validateSkill(skill(fm(ok))), []));

  test("accepts folded, literal and quoted descriptions and nested metadata", () => {
    for (const d of ["description: >\n  First line\n  second line.", "description: |\n  Kept\n  as is.", 'description: "Quoted: fine"']) {
      assert.deepEqual(validateSkill(skill(fm(`name: my-skill\n${d}\nmetadata:\n  author: x\n  version: "1.0"`))), []);
    }
    const { data } = readFrontmatter(fm("name: a\ndescription: >\n  one\n  two\n\n  three"));
    assert.equal(data.description, "one two\nthree");
  });

  test("reports a missing file and missing delimiters", () => {
    assert.deepEqual(validateSkill(skill(null)), ["SKILL.md is missing"]);
    assert.match(validateSkill(skill("# No frontmatter\n"))[0], /must start with/);
    assert.match(validateSkill(skill("---\nname: my-skill\n"))[0], /closing/);
  });

  test("rejects YAML that real parsers would reject", () => {
    for (const bad of ["name: my-skill\ndescription: Use it: always", "name: my-skill\ndescription: a #b", 'name: "unclosed', "name: a\nname: a"]) {
      assert.match(validateSkill(skill(fm(bad)))[0], /not valid YAML/, bad);
    }
  });

  test("checks name format, folder match and length", () => {
    assert.match(validateSkill(skill(fm(ok), "other"))[0], /folder is 'other'/);
    assert.match(validateSkill(skill(fm("name: My_Skill\ndescription: x"), "My_Skill"))[0], /lowercase/);
    assert.match(validateSkill(skill(fm("name: -a\ndescription: x"), "-a"))[0], /lowercase/);
    const long = "a".repeat(65);
    assert.match(validateSkill(skill(fm(`name: ${long}\ndescription: x`), long))[0], /65 characters/);
  });

  test("checks description and compatibility", () => {
    assert.deepEqual(validateSkill(skill(fm("name: my-skill"))), ["'description' is required"]);
    assert.deepEqual(validateSkill(skill(fm('name: my-skill\ndescription: ""'))), ["'description' must not be empty"]);
    assert.match(validateSkill(skill(fm(`name: my-skill\ndescription: ${"x".repeat(1025)}`)))[0], /1025 characters/);
    assert.match(validateSkill(skill(fm(`${ok}\ncompatibility: ${"x".repeat(501)}`)))[0], /501 characters/);
  });

  test("reports relative links that do not resolve, outside code fences", () => {
    const body = "---\nname: my-skill\ndescription: x\n---\n[a](missing.md) [b](https://x.y) [c](#top)\n```\n[d](also-missing.md)\n```\n";
    assert.deepEqual(validateSkill(skill(body)), ["link 'missing.md' does not resolve to a file"]);
  });
});

describe("the seanmh plugin", () => {
  const skills = skillDirs(join(repo, "plugin/skills"));
  const agents = readdirSync(join(repo, "plugin/agents")).filter((f) => f.endsWith(".md"));

  test("every skill passes the validator", () => {
    for (const dir of skills) assert.deepEqual(validateSkill(dir), [], dir);
  });

  test("every agent has a name matching its file and a description", () => {
    for (const file of agents) {
      const { data, error } = readFrontmatter(read(`plugin/agents/${file}`));
      assert.equal(error, null, file);
      assert.equal(data.name, file.replace(/\.md$/, ""));
      assert.ok(data.description?.trim(), `${file} needs a description`);
    }
  });

  test("CLAUDE.md lists every skill and agent", () => {
    const listed = read("CLAUDE.md");
    const names = [...skills.map((d) => d.split("/").at(-1)), ...agents.map((f) => f.replace(/\.md$/, ""))];
    for (const name of names) assert.match(listed, new RegExp(`\`${name}\``), `${name} is missing from CLAUDE.md`);
  });
});

describe("ports agree everywhere they are written down", () => {
  // AGENTS.md's map is the source: | `version/x` | `wt/..` | what | path | port | wiki |
  const map = new Map(
    [...read("AGENTS.md").matchAll(/^\| `version\/([\w-]+)` \|[^|]*\|[^|]*\|[^|]*\| (\d+) \|/gm)]
      .map(([, name, port]) => [name, Number(port)]),
  );

  test("AGENTS.md has a port for every version", () => assert.ok(map.size >= 10, `found ${map.size}`));

  test("the verify-version table matches AGENTS.md", () => {
    const table = new Map(
      [...read("plugin/skills/verify-version/SKILL.md").matchAll(/^\| ([a-z][\w-]+) \| (\d+) \|/gm)]
        .map(([, name, port]) => [name, Number(port)]),
    );
    assert.deepEqual(Object.fromEntries([...table].sort()), Object.fromEntries([...map].sort()));
  });

  test("scripts/dev-proxy.mjs routes to the ports in AGENTS.md", () => {
    const proxy = read("scripts/dev-proxy.mjs");
    const routed = [...proxy.matchAll(/name: "([\w-]+)", origin: "http:\/\/localhost:(\d+)"/g)];
    assert.ok(routed.length >= 10, `found ${routed.length}`);
    for (const [, name, port] of routed) assert.equal(Number(port), map.get(name), name);
    for (const [, name, port] of proxy.matchAll(/^\/\/\s+([\w-]+):\s+npm run preview -- --port (\d+)$/gm)) {
      assert.equal(Number(port), map.get(name), `usage comment for ${name}`);
    }
  });
});
