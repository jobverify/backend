# Pair WhatsApp in the browser

This one-time development setup runs GOWA inside a private GitHub Codespace.
Your computer needs only a browser. No backend dependencies, publishing job,
message, scheduler or logout operation are started.

## Configure

Use a dedicated PostgreSQL database. Under repository Settings > Secrets and
variables > Codespaces, configure these encrypted secrets:

- `GOWA_DB_URI`: direct/unpooled PostgreSQL URL with `sslmode=verify-full`.
- `GOWA_BASIC_AUTH`: `username:password`; password must have at least 16
  characters, with no spaces, colon or comma.

Codespaces secrets and Actions secrets are separate. Do not put a GitHub PAT
in the GOWA container. Only one GOWA instance may use this database at a time.

Neon offers a Free plan without a credit card. A claimable Neon test database
expires 72 hours after creation unless claimed. A claim link lasts 15 minutes
and can be refreshed. Claiming revokes the old database password: obtain the
new direct URL from Neon, set `sslmode=verify-full`, update `GOWA_DB_URI` in
Codespaces (and Actions if configured), and stop/start the Codespace to load
the new secret. Claim the database before pairing for continued use.

## Pair

1. Open a Codespace on the online-pairing branch. Choose the **WhatsApp Channel
   pairing** dev container, smallest machine and a short idle timeout.
2. Its startup command validates the secrets, waits for Docker, starts GOWA
   and waits for the authenticated API to become ready. To retry manually:

   ```bash
   node scripts/whatsapp-channel-online.js start
   ```

3. In **Ports**, confirm **3000** has **Private** visibility and open it in a
   browser. Keep this port private. To obtain the GOWA username/password, use
   only the private Codespace terminal:

   ```bash
   printenv GOWA_BASIC_AUTH
   ```

   Split at the colon. Do not paste it into commits, issues, workflow logs or
   chat. GitHub login protects the private forwarded port as well.
4. In GOWA create the `jobverify-channel` device slot and select QR login. On
   your phone use **WhatsApp > Linked devices > Link a device**. Scan with the
   account that owns/administers the destination Channel.
5. Record the exact device ID and Channel numeric JID (`digits@newsletter`).
   These are needed by the separate publishing integration. No post is sent
   by this pairing setup.
6. Disconnect without logging out:

   ```bash
   node scripts/whatsapp-channel-online.js stop
   ```

7. Stop the Codespace using its menu or <https://github.com/codespaces>.
   PostgreSQL retains the WhatsApp session. Codespaces compute/storage
   allowances and billing apply; stored disk can count until deleted.

After a failed startup the helper attempts to stop this dedicated Compose
project without deleting its volumes or logging out. If cleanup fails, stop
the Codespace before retrying. Do not run it alongside a publishing instance.

Daily publishing remains disabled. Codespaces is for development; GitHub also
restricts Actions as production/serverless application hosting. Use a suitable
cloud host for ongoing publishing.

References: [private ports](https://docs.github.com/en/codespaces/developing-in-a-codespace/forwarding-ports-in-your-codespace),
[GitHub terms](https://docs.github.com/en/site-policy/github-terms/github-terms-for-additional-products-and-features),
[Neon Free plan](https://neon.com/pricing),
[claimable database lifecycle](https://neon.com/docs/reference/claimable-neon).
