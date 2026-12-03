# Nguyen Van Duy Anh — Portfolio

This static GitHub Pages site includes a live project roadmap, an interactive project map, and a printable public profile.

## Timeline updates

- The site queries GitHub's public API to confirm which repositories can appear by name. An unsuccessful visibility check leaves project details hidden until the next successful check.
- Selecting a public project loads its milestones, releases, and default-branch commit history from GitHub. Open details refresh with the timeline.
- The anonymous snapshot contains only total repository counts by UTC creation month and a capture timestamp. Public repositories are subtracted from those totals to derive private markers. The site never receives private names, identifiers, or links.
- A scheduled Codex task refreshes only the anonymous counts file through the owner's GitHub connection. The **Publish portfolio and refresh timeline** workflow deploys updates from `main`.
- The workflow also supports an optional `PORTFOLIO_METADATA_TOKEN` Actions secret for refreshing counts directly in a GitHub Actions run. This requires a fine-grained token for all of the portfolio owner's repositories with the read-only Metadata permission.
