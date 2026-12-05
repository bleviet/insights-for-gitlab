# Insights for GitLab

> **See where every GitLab issue stands, and act on it, without leaving VS Code.**

One live dashboard for the issues of all your GitLab projects: what is open, where work waits, and what needs a decision.

![The Insights for GitLab dashboard: charts for releases, priorities, workflow stages and quality next to the issue list](https://raw.githubusercontent.com/bleviet/insights-for-gitlab/main/docs/images/screenshots/hp_analytics.png)

## Highlights

- **Charts that filter.** Click a priority, a stage or a day, and the list shows exactly those issues.
- **Find any issue in seconds.** Search forgives typos and understands `~label`, `@person` and `%milestone`.
- **Work without switching to the browser.** Comment, relabel, reassign or close an issue, and create its branch in one click.
- **Review progress at a glance.** Each issue shows its merge requests as open, draft, merged or closed.
- **A board by workflow stage**, an Issues view in the Activity Bar, reminders and full keyboard control (press `?`).
- **Fits your team.** Map your own labels to priorities, types and workflow stages.

![The issue drawer: description, labels and a pencil to edit each field](https://raw.githubusercontent.com/bleviet/insights-for-gitlab/main/docs/images/screenshots/hp_drawer.png)

## Get started

1. Run **Insights for GitLab: Open Dashboard** from the Command Palette.
2. Enter your GitLab URL, for example `https://gitlab.com`.
3. Paste a [personal access token](https://docs.gitlab.com/user/profile/personal_access_tokens/) with `read_api`. Add one with `api` to comment and edit.
4. Pick your projects. The dashboard fills in after the first sync.

Your team runs an Insights for GitLab server? Choose **Connect to an Insights server** and enter its address instead.

## Good to know

- Connected directly to GitLab, issues are stored on your machine; tokens are in VS Code's secret storage. No telemetry.
- Needs VS Code 1.101 or later, and GitLab.com or a self-managed GitLab.

## Learn more

Guides, reference and troubleshooting: **[Insights for GitLab documentation](https://bleviet.github.io/insights-for-gitlab/docs/)**. Questions or bugs: [GitHub issues](https://github.com/bleviet/insights-for-gitlab/issues).
