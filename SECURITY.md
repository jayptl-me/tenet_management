# Security Policy

## Supported Versions

Security fixes are applied to the `main` branch. Please ensure you are testing against the latest commit on `main` before reporting an issue.

| Version | Supported |
| ------- | --------- |
| `main`  | Yes       |
| Older   | No        |

## Reporting a Vulnerability

Do **not** open a public GitHub issue or pull request for security vulnerabilities.

Instead, report vulnerabilities privately using one of the following channels:

1. **GitHub Security Advisories (preferred):** Open a private security advisory in this repository under the **Security -> Advisories -> Report a vulnerability** tab on GitHub.
2. **Direct maintainer contact:** If private advisories are unavailable, contact the repository maintainer via their GitHub profile (`@jayptl-me`).

Please include as much of the following as possible:

- A clear description of the vulnerability and its potential impact.
- Affected surface (`apps/api`, `apps/web`, `mobile/`, or deployment configuration).
- Step-by-step reproduction instructions or a minimal proof of concept.
- Any suggested remediation or mitigation.

## Response Expectations

- **Acknowledgement:** We aim to acknowledge receipt of your report within 72 hours.
- **Triage and updates:** We will investigate, confirm severity, and provide status updates as a fix is prepared.
- **Coordinated disclosure:** Please allow reasonable time to develop and release a fix before publishing details publicly.

## Security-Sensitive Areas

Reports are especially appreciated for issues affecting:

- Authentication, JWT issuance/refresh, and role enforcement (`admin` vs `tenant` vs `guardian`).
- Tenant KYC document storage and signed private URL access (`apps/api/src/services/storage.service.ts`).
- CORS origin validation (`apps/api/src/lib/cors-origins.ts`) and security headers middleware.
- Secret handling and environment configuration (`apps/api/.env.example`, `apps/web/.env.example`, `render.yaml`).
