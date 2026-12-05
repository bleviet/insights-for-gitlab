// Starlight site for the Insights for GitLab documentation, served by GitHub
// Pages at https://bleviet.github.io/insights-for-gitlab/docs/. Content comes
// from ../docs/variants (copied by scripts/prepare-content.mjs). Same look as
// the homelab docs: bahonavi colours and fonts, light by default.
import { defineConfig } from "astro/config";
import starlight from "@astrojs/starlight";
import { BASE, SITE } from "./site.config.mjs";

const pages = (dir, slugs) => slugs.map((slug) => ({ slug: `${dir}/${slug}` }));

export default defineConfig({
  site: SITE,
  base: BASE,
  trailingSlash: "always",
  // No telemetry, no outside requests at run time: fonts and search are local.
  telemetry: false,
  integrations: [
    starlight({
      title: "Insights for GitLab",
      description: "See where every GitLab issue stands: charts that filter, a board by stage, fast search, in the browser, VS Code or a desktop app.",
      logo: { src: "./src/logo.svg", alt: "" },
      favicon: "/favicon.svg",
      customCss: ["./src/styles/bahonavi.css"],
      components: {
        // Light by default; the theme picker still offers Dark and Auto.
        ThemeProvider: "./src/components/ThemeProvider.astro",
      },
      social: [{ icon: "github", label: "GitHub", href: "https://github.com/bleviet/insights-for-gitlab" }],
      tableOfContents: { minHeadingLevel: 2, maxHeadingLevel: 3 },
      pagination: true,
      sidebar: [
        {
          label: "Start",
          items: [
            { label: "Overview", link: "/" },
            { label: "Try the demo", link: "https://bleviet.github.io/insights-for-gitlab/demo/", attrs: { target: "_blank" } },
            { label: "Releases", link: "https://github.com/bleviet/insights-for-gitlab/releases", attrs: { target: "_blank" } },
          ],
        },
        { label: "Tutorials", items: [{ autogenerate: { directory: "tutorials" } }] },
        {
          label: "How-to: use the dashboard",
          items: pages("how-to", [
            "find-issues",
            "work-from-the-keyboard",
            "edit-an-issue-from-insights",
            "create-branch-from-issue",
            "set-a-reminder",
            "run-a-standup",
            "ask-an-ai-assistant",
          ]),
        },
        {
          label: "How-to: fit your workflow",
          items: pages("how-to", [
            "map-labels-to-types-priorities-impact",
            "define-workflow-stages",
            "set-quality-checks",
            "group-work-into-contexts",
            "set-up-rules-per-team",
            "match-titles-and-regex",
            "change-colours",
            "edit-the-yaml-directly",
            "share-rules",
          ]),
        },
        {
          label: "How-to: connect and run",
          items: pages("how-to", [
            "connect-server-to-gitlab",
            "deploy-update-rollback",
            "connect-to-remote-server",
            "manage-profiles",
            "sync-and-full-check",
            "build-from-source",
            "troubleshooting",
          ]),
        },
        { label: "Reference", collapsed: true, items: [{ autogenerate: { directory: "reference" } }] },
        { label: "Explanation", collapsed: true, items: [{ autogenerate: { directory: "explanation" } }] },
      ],
    }),
  ],
});
