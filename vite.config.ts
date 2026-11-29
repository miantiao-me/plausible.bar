import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite-plus";

const manifestPath = fileURLToPath(new URL("./build/plausible.bar.xml", import.meta.url));

const EXTERNALS: Record<string, string> = {
  preact: "https://esm.sh/preact@11.0.1",
  "@preact/signals":
    "https://esm.sh/@preact/signals@2.11.3?deps=preact@11.0.1,@preact/signals-core@1.14.4",
  undom: "https://esm.sh/undom@0.4.0",
};

function barArtifact(): Plugin {
  return {
    name: "bar-artifact",
    buildStart() {
      this.addWatchFile(manifestPath);
    },
    generateBundle(_options, bundle) {
      const chunks = Object.values(bundle).filter((item) => item.type === "chunk");
      const entry = chunks[0];
      if (
        chunks.length !== 1 ||
        !entry?.isEntry ||
        entry.imports.some((specifier) => !specifier.startsWith("https://esm.sh/"))
      ) {
        this.error("Build the dashboard as one Worker chunk with pinned esm.sh externals only.");
      }
      const worker = entry.code.replaceAll("]]>", "]]]]><![CDATA[>");
      const source = readFileSync(manifestPath, "utf8").replace("__WORKER__", () => worker);
      delete bundle[entry.fileName];
      this.emitFile({ type: "asset", fileName: "plausible.bar", source });
    },
  };
}

export default defineConfig({
  plugins: [barArtifact()],
  build: {
    target: "es2022",
    minify: false,
    rolldownOptions: {
      external: Object.keys(EXTERNALS),
      output: { paths: EXTERNALS },
    },
    lib: { entry: "src/index.ts", formats: ["es"], fileName: "worker" },
  },
  fmt: { ignorePatterns: ["dist/**", "AGENTS.md", "LICENSE", "THIRD_PARTY_NOTICES.txt"] },
  lint: { options: { typeAware: true, typeCheck: true }, ignorePatterns: ["dist/**"] },
  test: { include: ["tests/**/*.test.ts"], restoreMocks: true },
});
