// @ts-check
import { defineConfig } from "astro/config";
import starlight from "@astrojs/starlight";

import cloudflare from "@astrojs/cloudflare";

// https://astro.build/config
export default defineConfig({
  site: "https://medusa-plugins-docs.crza.dev",
  integrations: [
    starlight({
      title: "CRZA Medusa Plugins",
      social: [
        {
          icon: "github",
          label: "GitHub",
          href: "https://github.com/crza5/medusa-plugins",
        },
      ],
      sidebar: [
        {
          label: "Guides",
          items: [
            { label: "Installation", slug: "guides/installation" },
            { label: "PipraPay", slug: "guides/piprapay" },
            { label: "Steadfast", slug: "guides/steadfast" },
          ],
        },
      ],
    }),
  ],

  adapter: cloudflare({
    platformProxy: {
      enabled: true,
    },

    imageService: "cloudflare",
  }),
});
