import { describe, expect, it } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { filesUnder } from "../../helpers/files.ts";

const gitignorePath = fileURLToPath(new URL("../../../.gitignore", import.meta.url));
const srcDir = fileURLToPath(new URL("../../../src", import.meta.url));

function listFilesRecursive(dir: string): string[] {
  return existsSync(dir) ? filesUnder(dir) : [];
}

describe(".gitignore and src/ have no .reference leakage", () => {
  it(".gitignore contains .reference/", () => {
    const gitignore = readFileSync(gitignorePath, "utf-8");
    expect(gitignore).toContain(".reference/");
  });

  it("no file under src/ contains the string .reference", () => {
    const files = listFilesRecursive(srcDir);
    const offenders: string[] = [];
    for (const file of files) {
      const contents = readFileSync(file, "utf-8");
      if (contents.includes(".reference")) {
        offenders.push(file);
      }
    }
    expect(offenders).toEqual([]);
  });
});
