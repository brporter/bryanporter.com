# Homepage releases

CI publishes image candidates to GHCR. Copy the digest from the successful
workflow summary into `bryanporter.bryanporter` in [shared/images.json](https://github.com/brporter/shared/blob/main/images.json).
Merge a separate PR there to deploy. Publishing a tag leaves production unchanged.
[Shared](https://github.com/brporter/shared) owns production Compose files, routes and rollback.

Verify the homepage, static assets and missing-page response.

## DNS

Point `bryanporter.com` apex **A** record → `52.159.112.202` (`shell.betaporter.dev`)
and `www` → `shell.betaporter.dev`, replacing the GitHub Pages A records
(185.199.108–111.153). Caddy auto-issues TLS. Then disable GitHub Pages on this repo.
Full cutover checklist is in `photo-story/deploy/README.md`.
