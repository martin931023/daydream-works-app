import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const compat = new FlatCompat({
  baseDirectory: dirname(fileURLToPath(import.meta.url)),
});

const eslintConfig = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    rules: {
      // Authenticated file previews are served from an API route, not the image optimizer.
      "@next/next/no-img-element": "off",
      // Full page links keep filters, forms, and sign-in straightforward.
      "@next/next/no-html-link-for-pages": "off",
    },
  },
];

export default eslintConfig;
