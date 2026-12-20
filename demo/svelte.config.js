import adapter from "@sveltejs/adapter-auto";

/** @type {import("@sveltejs/kit").Config} */
const config = {
  kit: {
    adapter: adapter(),
    alias: {
      "@mateothegreat/svelte5-modal-manager": "../src/lib/index.ts"
    }
  }
};

export default config;
