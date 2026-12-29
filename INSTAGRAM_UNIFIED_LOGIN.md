# Instagram Unified Login

For newer Meta apps, create an Instagram API Unified Login configuration in **Use cases → Manage messaging & content on Instagram → Customize → API setup with Unified login**.

Set these server settings in the backend environment and the Cloudflare API Worker:

```dotenv
SOCIAL_INSTAGRAM_CLIENT_ID=<Meta app ID>
SOCIAL_INSTAGRAM_CLIENT_SECRET=<Meta app secret>
SOCIAL_INSTAGRAM_CONFIG_ID=<selected Instagram Login Compatible configuration ID>
SOCIAL_INSTAGRAM_ACCOUNT_ID=<Instagram professional account ID>
SOCIAL_TOKEN_ENCRYPTION_KEY=<existing 32-byte base64 key>
```

Register `https://api.jobverify.in/api/admin/social-accounts/instagram/callback` as the configuration's redirect URL. This is the OAuth redirect, and does not implement webhook verification. Do not enter an access token as a webhook verify token.

The configuration must grant `instagram_basic` and `instagram_content_publish` and share the configured Instagram account. In JobVerify, select **Connect Instagram**, complete Meta's business login, and select the business portfolio and Instagram account. The server verifies the token's app, permissions, business identity, assigned destination and expiry before storing it encrypted.

`SOCIAL_INSTAGRAM_CONFIG_ID` enables Unified Login. Leave it unset only for an existing app that supports the older Instagram Login flow, which uses the Instagram-specific app credentials. Existing connected accounts keep using the API host belonging to their saved token until reconnected.

For a non-expiring system-user configuration, the server stores an explicit non-expiring lifetime. It still requires reconnection after Meta revokes access. Expiring system-user configurations retain the earlier of token and data-access deadlines and require reconnection when that deadline is reached; automatic Business Integration System User token management is not implemented. The legacy Instagram refresh endpoint is never used for Unified Login tokens.

An account connection authorizes publishing. Posts still require review and approval in JobVerify. Do not test a connection by automatically publishing live content.

The Cloudflare API Worker needs the `fetch_redirect_error` compatibility flag with its current compatibility date. OAuth and authenticated provider requests use `redirect: 'error'`; without the flag, Workers rejects the request before contacting Meta. Keep the flag in `workers/api/wrangler.jsonc` and production settings. See [Cloudflare redirect support](https://developers.cloudflare.com/workers/configuration/compatibility-flags/#reject-redirects-in-fetch).

References: [Meta setup guide](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/get-started), [authentication and token lifecycle](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/authentication).
