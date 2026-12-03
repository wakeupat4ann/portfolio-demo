# Nguyen Van Duy Anh — Portfolio

This static GitHub Pages site includes a live project roadmap, an interactive project map, and a printable public profile.

## Timeline updates

- The site queries GitHub's public API to confirm which repositories can appear by name. An unsuccessful visibility check leaves project details hidden until the next successful check.
- The anonymous snapshot contains only total repository counts by UTC creation month and a capture timestamp. Public repositories are subtracted from those totals to derive private markers. The site never receives private names, identifiers, or links.
- To refresh totals in the cloud, add an Actions repository secret named `PORTFOLIO_METADATA_TOKEN`. Use a fine-grained token for the portfolio owner's repositories with the read-only Metadata permission. Select all owned repositories to include newly created ones. Add the secret under **Settings → Secrets and variables → Actions**.
- The **Publish portfolio and refresh timeline** workflow can be run manually from the Actions tab. Its scheduled runs check the totals every fifteen minutes, subject to GitHub's scheduling and Actions availability. The bootstrap snapshot supports visibility changes for repositories that existed at its capture time.
