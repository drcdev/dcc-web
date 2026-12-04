// Imports a source file by its path from the repository root, for a test written before the file exists
// (Principle I: the test is seen to fail first). A literal specifier to a missing file is a type error and
// would break the typecheck; this one is resolved at run time, so the test fails with "file not found"
// until the file is added, and then runs unchanged. Once the file exists a test may import it directly.
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));

// The module's shape is not known until it exists, so the default is loose on purpose.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function importSource<T = Record<string, any>>(relativePath: string): Promise<T> {
  return (await import(/* @vite-ignore */ `${root}${relativePath}`)) as T;
}
