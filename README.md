# Clockbrief

**Who can cover the next release?** One Blockchain IQ x402 briefing feeds a Vercel AI SDK tool shared by multiple desks. See collisions, gaps and date changes before handing over a shift.

For example, two releases at 08:30 Eastern in December land at 22:30 in Tokyo. With 09:00-18:00 desks in Tokyo, London and New York, London can cover both at 13:30. Clockbrief marks the collision so a human can split the work.

## Run locally

Node 24 with npm. No LLM, exchange account or model API key required.

    npm ci --ignore-scripts --no-audit --no-fund
    npm test
    npm run demo

This runs offline after installation. The synthetic demo writes sample.ics and puts the untimed event in the review table. Override TZ_TARGET with comma-separated IANA zones. The first zone sets display time. Windows are start-inclusive, end-exclusive and do not account for holidays or staff capacity. UNSTAFFED means no configured desk is open.

## Make one live call

Use a fresh disposable Base wallet funded only with 0.01 native USDC. Inject its 0x-prefixed 32-byte private key as CLOCKBRIEF_KEY through a secret manager into this process only. Never paste it into a prompt, source file or command history.

    npm run demo -- --pay-0.01

Each invocation authorizes up to **0.01 USDC on Base**. The CLI prints the settlement hash and schedule, replacing brief.ics if timed events exist. Check the printed hash on BaseScan. A successful response can contain zero events. Discard old exports before a new run.

The client requests [the brief](https://www.blockchainiq.co/api/x402/v1/brief), validates the v2 challenge against the pinned endpoint, network, USDC contract, recipient, amount, domain and timeout in pay.js, then sends one signed request without redirects. It checks the settlement header, not chain finality. On any error after signing, check the wallet before another run. A timeout or invalid response can follow a successful payment. No automatic retries.

## Use in a Vercel AI SDK host

    import { shiftTool } from './shift.js';
    import { purchase } from './pay.js';

    export function toolsForSession(signer) {
      return { clockbrief: shiftTool(() => purchase(signer)) };
    }

Pass the resulting tools to generateText. Keep the signer server-side. Handle tool approval in the host before executing. Direct execute calls bypass SDK approval, so the CLI requires the explicit paid flag for live mode. Example input:

    {"zone":"Europe/London","startHour":9,"endHour":18}

Reuse one tool instance per authorized snapshot. Concurrent requests share the same promise, including failures. A new instance can incur a new charge. Always check asOf for freshness. Treat external titles as untrusted data. Keep calendar output local and respect the provider's redistribution terms.

coverage.js groups simultaneous events by instant. shift.js assumes Eastern wall times, excludes DST gaps and ambiguous times from export, and deduplicates identical title/instant pairs. Calendar entries are transparent 15-minute reminders in UTC, not forecasts of event duration. Check the review table separately. Tests use ephemeral keys with simulated HTTP and the real x402 client.
