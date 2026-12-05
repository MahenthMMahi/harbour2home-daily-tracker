import { LocalStore } from "../../shared/local-store.js";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
const file = path.join(process.cwd(), ".data", "mock-store.json");
export class MockStore extends LocalStore {
  constructor() {
    super(() => readFile(file, "utf8"), async value => {
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, value, "utf8");
    });
  }
}
