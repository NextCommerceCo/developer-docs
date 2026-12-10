<!-- next-commerce-agent-setup version=4 date=2026-12-10 -->

# Start or continue a NEXT campaign with an AI agent

Keep the project's build tools and host. For a new static campaign, start with Page Kit. A custom frontend can use the [Campaign Cart SDK](https://cart-sdk.nextcommerce.com/latest/) directly.

For SDK attributes and events, use the [SDK text index](https://cart-sdk.nextcommerce.com/latest/llms.txt). For a pinned release, open its versioned documentation if its text index is unavailable. For other platform work, start with the [developer index](https://developers.nextcommerce.com/llms.txt?ref=agent-setup) and [capability map](https://developers.nextcommerce.com/capabilities.json?ref=agent-setup).

## Before writing

Inspect the supplied files and current directory: the intended change, source design or URL, approved offer sheet, existing repo, campaign identity if known, build command, output directory, hosting method, and any saved brief, spec, Map or evidence. Preserve existing work; do not scaffold over an existing project.

Ask for missing business decisions together, such as target products, offer prices, shipping rules, or which source design to follow, and keep inspecting and planning while answers or credentials are missing. Record installed versions and the source commit of any reused template or repo.

Store access, repository publishing, deployment, test orders and analytics sends are separate effects; a source URL or API key authorizes none of them. Never print credentials or put them in the brief, handoff, committed files or command output.

## Choose the entry point

| Supplied input | First action | Continue with |
| --- | --- | --- |
| Supplied design + approved offer sheet | Read the live campaign via public key and compare packages, offers, and shipping with the offer sheet | The worked route below: wire SDK `0.5` attributes (or adapt a Page Kit starter), preview, and verify test orders by read-back |
| Funnel/store URL with no approved offer yet | Read the source and distinguish observed facts from proposed behavior | A build brief, commerce dependency plan and local preview |
| Existing or cloned campaign repo | Read its instructions, build/configuration and retained evidence | Inspect current behavior, replace only the required bindings, and verify new orders by read-back |
| Existing external build | Inspect its own source, build and deployment conventions | Wire or update Campaign Cart SDK markup in place; retain its framework and host |
| Local CampaignSpec, saved Map or Build Packet (optional Campaigns OS branch) | Identify the selected campaign and read existing intent/status | Follow the [Campaigns OS agent entry](https://github.com/NextCommerceCo/campaigns-os/blob/main/AGENTS.md). Use `start` for intake and `next` to continue. In CampaignSpec v5, `select` chooses before payment, `checkout_step` collects a form step, and `checkout` takes payment. |

These entries can join the same work at different points. Do not replay provisioning or scaffolding because a new session starts.

## Worked route: from design and offer sheet to a verified test order

### 1. Match the campaign to the offer sheet

With store access authorized, call `GET /api/v1/campaigns/` using `Authorization: <campaign_api_key>`. Copy the unprefixed, browser-visible key from **Developer → Campaigns API**. An OAuth Admin API token carries its app’s granted permissions and belongs on the server.

Match `packages[]`, `offers[]`, `shipping_methods[]`, currency and payment methods to the approved offer. Compare bundle prices with `price_total`. The `price` field is per unit. Resolve mismatches before binding the affected offer. In the app, check **Products**, **Offers** and **Shipping**. See the [response schema](https://developers.nextcommerce.com/api/campaigns/v1.yaml) and [Campaigns Admin API](https://developers.nextcommerce.com/docs/campaigns/admin-api).

### 2. Connect the pages

Load the SDK with the campaign key. In 0.5 markup, a selector option specifies package and quantity with `data-next-items` (for example, `1x2` for two of package 1). A standalone add-item action uses `data-next-package-id`. Follow the [loader](https://cart-sdk.nextcommerce.com/latest/attribute-reference/setup/loader-script/), [landing](https://cart-sdk.nextcommerce.com/latest/building-pages/landing-and-presell/), [checkout](https://cart-sdk.nextcommerce.com/latest/building-pages/checkout-page/) and [receipt](https://cart-sdk.nextcommerce.com/latest/building-pages/receipt-page/) guides. For existing legacy markup, use the [migration guide](https://cart-sdk.nextcommerce.com/latest/migrating-from-0-4/).

Add `data-next-defer` to each [post-purchase selector](https://cart-sdk.nextcommerce.com/latest/building-pages/upsell-page/). Otherwise, opening the upsell page before checkout can add its default option to the cart.

### 3. Preview on the intended host

Run the project’s dev server or serve its static build. Localhost and `127.0.0.1` work on any port and NEXT excludes those visits from campaign analytics. For a hosted preview, add its hostname under **Settings → Allowed Domains** as **Development**. Vendor pixels can still fire. For a tracking test after using `?ignore=true`, set `ignore=false` on SDK 0.5.2 or start a fresh private session. See [campaign hosting](https://developers.nextcommerce.com/docs/campaigns#hosting) and [tracking QA](https://developers.nextcommerce.com/docs/campaigns/tracking/testing-and-troubleshooting).

### 4. Exercise checkout and upsells

With test orders authorized, type a [test card](https://developers.nextcommerce.com/docs/testing#test-cards) into checkout. Use a distinct test email for each order. Buy once declining all upsells, then buy again accepting an upsell. In a fresh browser session, open the upsell URL before checkout, buy the base offer and decline the upsell. Check that the default upsell item never entered that cart. Exercise any relevant non-default tier, bump or coupon. Follow [Testing and verifying orders](https://cart-sdk.nextcommerce.com/latest/building-pages/testing-and-verifying-orders/).

### 5. Reconcile the order

Use the receipt’s `ref_id` and the same Campaign API key to call [`GET /api/v1/orders/<ref_id>/`](https://developers.nextcommerce.com/docs/campaigns/api/orders/orderRetrieve). Confirm `is_test` and compare quantities, discounts, shipping and totals with the approved offer and the amounts the shopper saw. Compare checkout with the base purchase and the final receipt with the persisted order including accepted upsells. Check `is_upsell` on the added lines. In **Orders → Test Orders**, verify the same order and follow the store’s [cleanup procedure](https://developers.nextcommerce.com/docs/testing#cleaning-up).

## From a source URL to a proposal

When the user supplies only a public funnel or store URL without an approved offer sheet or campaign key, read public HTML or user-provided source without submitting forms or using cart or checkout endpoints. Record source URLs and capture dates. Describe the observed products, variants, prices and currency, offer wording, page structure and navigation; mark checkout rules, shipping, subscriptions and post-purchase behavior unknown when the source does not establish them. A displayed price is not proof of a NEXT package or offer.

Save presentation intent in the [Campaign Build Brief](https://github.com/NextCommerceCo/campaigns-os/blob/main/docs/campaign-build-brief.md) format (`schema_version: campaigns-os-build-brief/v1`, `brief_mode: guided`, `status: needs_answers`). In the project's README or handoff note, record the proposed page journey and the commerce dependencies: catalogue products and prices, packages, offers and shipping, page behavior, and the domains, payment linking and analytics still needed. Do not invent package IDs, campaign keys or a saved Map to make validation pass.

## Inspect an existing or cloned build

Read the repository's brief, spec and generated records before deriving intent from code; code shows what was implemented, not what the merchant wanted. If Campaign Cart is present and you want an optional non-mutating static inventory, run the project's pinned Campaigns OS (or install it as the [quick start](https://github.com/NextCommerceCo/campaigns-os#quick-start) describes) and produce the [standardization report](https://github.com/NextCommerceCo/campaigns-os/blob/main/docs/campaign-standardization-report.md):

```bash
npx campaigns-os standardize --target /path/to/existing-campaign --no-doctor --json
```

The report inspects source without modifying the target and does not migrate the project, prove checkout or certify a launch. If the application is not recognized, record that and inspect its own integration rather than changing frameworks to satisfy the detector.

For a clone, record the source commit and list the bindings to replace: campaign and store identity, packages, offers, domains, analytics IDs, URLs and custom business logic. Prior QA applies to the source campaign; new bindings need their own order read-back proof via Steps 4–5 above. For a maintenance task on a Build Packet repo, compare the requested change with the existing brief, spec and commerce configuration, following the [reconciliation and handoff procedure](https://github.com/NextCommerceCo/campaigns-os/blob/main/docs/build-packet.md) where it applies.

## Build a local preview before connecting commerce (optional Page Kit branch)

Use Campaign Page Kit when starting a new static starter-template project; skip this section when wiring an existing repo or custom frontend. Read the [Page Kit guide](https://developers.nextcommerce.com/docs/campaigns/page-kit?ref=agent-setup). In an empty task directory:

```bash
npm init -y
npm install next-campaign-page-kit
npx campaign-init --help
```

Choose a family from the [template catalog](https://github.com/NextCommerceCo/campaign-cart-starter-templates/blob/main/templates.json) and [commerce surface catalog](https://github.com/NextCommerceCo/campaign-cart-starter-templates/blob/main/docs/commerce-surface-catalog.json): preserve a template the user already chose, otherwise recommend one for the product, variant and page requirements and record why. For a non-interactive run, replace the placeholders with the selected values:

```bash
npx campaign-init --non-interactive --json \
  --template <selected-template> \
  --slug <selected-route-slug> \
  --name "<selected-campaign-name>" \
  --ai-context <claude|codex|cursor|copilot|none>
npm run build
```

| Tool | `--ai-context` value |
| --- | --- |
| Claude Code | `claude` |
| OpenAI Codex | `codex` |
| Cursor | `cursor` |
| GitHub Copilot | `copilot` |
| Other agents | `none` |

The CLI owns scaffolding and conflict handling; preserve its failure output instead of recreating the scaffold by hand. A successful build writes `_site/`. When customizing starter pages, replace starter demo values across checkout, upsell, and receipt surfaces — including package/shipping/voucher refs, `upsell_offer.rating_text` (or set `show_rating: false`), and the default `images/next-dark.svg` brand logo (`_includes/checkout-header.html`, `receipt.html`, and `logo=` on every upsell page's `upsell/header-bar.html` include). Use [next-campaigns-setup](https://github.com/NextCommerceCo/skills/tree/main/next-campaigns-setup) for Page Kit configuration; existing projects keep their own build procedure.

A scaffold made without a campaign key runs against the starter templates' demo campaign: the prices, cart and checkout it shows are the demo store's. Use it to review layout and flow, place no orders against it, and record in the handoff that the preview is demo-bound; it is not evidence about the merchant's campaign. Bind the real campaign with `npm run config` before any check that is meant to count, which needs the authorization steps above. The preview shows the stock template, not a rebuild of the source funnel.

## Leave work another session can continue

Use the repository's README or existing handoff note and link the artifacts that exist rather than creating a second record. Include:

1. The requested outcome, chosen implementation and host, source URLs or clone commit, and unresolved business questions.
2. Approved offer sheet, brief, spec, Map or Build Packet paths that exist; list absent artifacts as absent. Keep credentials out.
3. Installed tool, SDK, and skill versions, working directory, build command and output directory.
4. Which commerce bindings are verified against `GET /api/v1/campaigns/`, missing or inherited, and which actions remain unauthorized.
5. The checks and test-order journeys run (with each test order `number`, displayed total, and `GET /api/v1/orders/<ref_id>/` read-back total where authorized), what they prove, outstanding defects, and the next local action or the specific missing input.

A returning session reads that note, checks the current revision and installed versions, and resumes without resetting the project or replaying completed writes. Let Campaigns OS commands create their own stage records when that optional branch is in use; never hand-write a passing Assembly Report or reuse a source campaign's QA for a clone.

Report in plain language: what can be reviewed now, what is still unconfigured or unproved, and what is needed to continue. Stop at the user's requested boundary.
