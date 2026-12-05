# GitHub App registration for the single-host release

> Public-copy note: `203.0.113.10` is a documentation placeholder, not the operator host. Replace it with your own address when following this plan.

Status: registration instructions only. Authentication endpoints, TLS edge, production
authorization, and release evidence are not complete; the application is not public.
The product owner requested deployment-first preparation on 2026-10-11.

## Register without sharing secrets

Open <https://github.com/settings/apps/new> under the account that will own the App.
GitHub App names must be globally unique. Use an available name such as
`ReviewStack-<your-account>`; the exact name is the owner's choice.

| Field | Initial value |
| --- | --- |
| Homepage URL | The GitHub profile URL of the App owner; replace with the website URL once released |
| Callback URL | `https://203.0.113.10/api/auth/github/callback` (reserved route; not implemented/live yet) |
| Expire user authorization tokens | Selected |
| Request user authorization (OAuth) during installation | Selected |
| Enable Device Flow | Not selected |
| Setup URL | Blank |
| Webhook Active | Not selected until the production webhook boundary is verified |
| Repository permissions: Contents | Read-only |
| Repository permissions: Pull requests | Read-only |
| Repository permissions: Metadata | Read-only (automatic) |
| Other repository, organization, and account permissions | No access |
| Installation scope | Only on this account initially, for controlled release testing |

Click **Create GitHub App**. Initially register only the production callback; staging
requires a separate App and separate credentials, not a second callback sharing the
same App. GitHub accepts registration before an endpoint is live, but do not attempt
user authorization/install-flow testing until TLS and the endpoint are ready.

Share only the **App ID**, **Client ID**, and **App slug** to configure the application.
Do not send a Client Secret, PEM key, access token, refresh token, or webhook secret
in chat or in screenshots. Do not put them inside this repository or build context.
Generate/download secrets only when an encrypted, access-controlled secret handoff
and the production adapter are ready. Do not enable webhook delivery early.

After production-equivalent staging approval, allow installation on other accounts
if required for the public release. Install only selected repositories for the first
controlled test, not all repositories. The App must never receive contents-write,
pull-request-write, or administration permissions for this read-only release.

## No-domain HTTPS

The provisional production origin is `https://203.0.113.10`; this is not a claim that
the website is reachable. A public IP certificate can avoid purchasing a domain.
Let's Encrypt IP certificates are short-lived (160 hours), so automated renewal,
renewal-failure alerts, correct SAN validation, and an edge reload test are required.
Never replace TLS with plain HTTP or ask users to ignore certificate warnings.
No certificate request, ACME account, public listener, or acceptance of CA terms
has been performed by these instructions.

When a domain is added, update the exact origin/callback allowlist and GitHub App
registration together; do not accept arbitrary forwarded hosts or open redirects.

## References

- [GitHub App registration](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/registering-a-github-app)
- [Let's Encrypt IP certificate availability](https://letsencrypt.org/2026/01/15/6day-and-ip-general-availability/)
