Today/this morning I setup Postgres and S3.
I Setup Postgres on EC2, setup S3 account to access in the code, created S3 secret key.

03/05/2026
Security fundamentals and forensic examination.

03/19/2026
Completing the scraping

03/20/2026 and 03/21/2026 I completed the S3 scraping.

## Deployment prerequisites

Set the GitHub Actions secrets `SSH_PRIVATE_KEY`, `SERVER_HOST`, `SERVER_USER`, and `SSH_KNOWN_HOSTS`. The last value is an OpenSSH known_hosts entry for the exact server name in `SERVER_HOST`. Verify its public host key through the EC2 console or another trusted channel before saving it. With no pin configured, the workflow runs the build and skips deployment with a warning. A mismatched pin stops the release.

Before the first deployment with this workflow, rotate the deployment key, revoke the previous public key on the server, and check the deployment directory and backups for an earlier `deploy_key` file. Coordinate removal on the server with the administrator. The workflow stops if that path still exists.

Conversation imports accept multipart requests up to 10 MiB, including the form envelope. Configure the reverse proxy's request size, duration, and rate limits for this endpoint to match your deployment budget.

For local verification, run `npm ci`, `npm run build`, and `node --experimental-strip-types --test tests/archive-form.test.mjs` with Node.js 24.
