<!-- next-commerce-agent-setup version=4 date=2026-12-09 -->

# Start or continue a NEXT campaign with an AI agent

Use this procedure when the user supplies a design and offer sheet, funnel URL, existing campaign repository, clone ticket, or saved Map and wants to build, change, preview, verify, or resume a campaign. Keep their build and hosting choices. Campaign Page Kit is the reference path for a new static campaign; an existing or custom application can wire the [Campaign Cart SDK](https://cart-sdk.nextcommerce.com/latest/) directly and does not need to become a Page Kit project or adopt Campaigns OS.

For storefront themes, apps, or other platform work, use the [developer index](https://developers.nextcommerce.com/llms.txt?ref=agent-setup) and [capability map](https://developers.nextcommerce.com/capabilities.json?ref=agent-setup) instead. For SDK attributes, actions, and events, fetch the plain-text SDK docs index at [cart-sdk.nextcommerce.com/latest/llms.txt](https://cart-sdk.nextcommerce.com/latest/llms.txt) (or [llms-full.txt](https://cart-sdk.nextcommerce.com/latest/llms-full.txt), or `/v<version>/llms.txt` to match a pinned release).

## Before writing

Inspect the supplied files and current directory: the intended change, source design or URL, approved offer sheet, existing repo, campaign identity if known, build command, output directory, hosting method, and any saved brief, spec, Map or evidence. Preserve existing work; do not scaffold over an existing project.

Ask for missing business decisions together, such as target products, offer prices, shipping rules, or which source design to follow, and keep inspecting and planning while answers or credentials are missing. Record installed versions and the source commit of any reused template or repo. Campaigns OS is optional and applies only when a project works from a saved Map, local `CampaignSpec`, or Build Packet; when a task does use Campaigns OS, follow its [runtime guidance](https://github.com/NextCommerceCo/campaigns-os/blob/main/docs/runtime-readiness.md).

Store access, repository publishing, deployment, test orders and analytics sends are separate effects; a source URL or API key authorizes none of them. Never print credentials or put them in the brief, handoff, committed files or command output.

## Choose the entry point

| Supplied input | First action | Continue with |
| --- | --- | --- |
| Supplied design + approved offer sheet | Read the live campaign via public key and compare packages, offers, and shipping with the offer sheet | The worked route below: wire SDK `0.5` attributes (or adapt a Page Kit starter), preview, and verify test orders by read-back |
| Funnel/store URL with no approved offer yet | Read the source and distinguish observed facts from proposed behavior | A build brief, commerce dependency plan and local preview |
| Existing or cloned campaign repo | Read its instructions, build/configuration and retained evidence | Inspect current behavior, replace only the required bindings, and verify new orders by read-back |
| Existing external build | Inspect its own source, build and deployment conventions | Wire or update Campaign Cart SDK markup in place; retain its framework and host |
| Local CampaignSpec, saved Map or Build Packet (optional Campaigns OS branch) | Identify the selected campaign and read existing intent/status | The Campaigns OS continuation command for that artifact |

These entries can join the same work at different points. Do not replay provisioning or scaffolding because a new session starts.

## Worked route: from design and offer sheet to a verified test order

Follow these five steps for custom designs, clones, migrations, and Page Kit funnels alike. Each step pairs the agent/SDK path with the exact Campaigns app screen or API operation for a human doing that step by hand.

### 1. Read the live campaign against the approved offer sheet

The browser-visible **Campaign API key** is a plain, unprefixed string (never `pk_...`). Keep it separate from an OAuth [Admin API](https://developers.nextcommerce.com/docs/admin-api) token, which has full store access and never belongs in browser code.

When the Campaign API key is supplied, read the live campaign configuration over the CORS-enabled [Campaign Cart API](https://developers.nextcommerce.com/docs/campaigns/api) ([OpenAPI spec](https://developers.nextcommerce.com/api/campaigns/v1.yaml)) using [`campaignRetrieve`](https://developers.nextcommerce.com/docs/campaigns/api/campaigns/campaignRetrieve):

- **Request:** `GET /api/v1/campaigns/` with header `Authorization: <campaign_api_key>`.
- **Check against the offer sheet:** confirm `currency`, `packages[]` (`ref_id` — the integer passed to `data-next-package-id` — plus `name`, `price`, `qty`, and recurring fields), `shipping_options[]` (`ref_id` and `price`), `available_payment_methods`, and `offers[]` (automatic tier conditions/benefits and post-purchase coupon codes). See [Quickstart: Campaign key and package IDs](https://cart-sdk.nextcommerce.com/latest/quickstart/#campaign-key-and-package-ids). Do not invent `ref_id`s or offer codes; stop and report any mismatch between the live campaign and the approved offer sheet.
- **By hand or over the Admin API:** In the Campaigns app, open the campaign, click **Developer** in the campaign header to copy the Campaign API key under **Campaigns API**, and verify **Products** (package `ref_id`s), **Offers** (automatic quantity offers and post-purchase **Code** offers), and **Shipping**. To create, update, or clone campaigns programmatically, use the [Campaigns Admin API](https://developers.nextcommerce.com/docs/campaigns/admin-api) (`campaignsCreate`, `campaignsPackagesCreate`, `campaignsOffersCreate`, `campaignsCloneCreate`) or the plan-approval workflow in the [next-campaigns-create skill](https://github.com/NextCommerceCo/skills/tree/main/next-campaigns-create). Missing catalogue products or variant prices are managed in the store's **Products** dashboard or over the [Admin API](https://developers.nextcommerce.com/docs/admin-api).

### 2. Wire canonical Campaign Cart SDK 0.5 attributes

For custom HTML or a new direct-wired build, author against Campaign Cart SDK `0.5` using the exact guides below:

1. **Loader script:** Load `loader.js` in `<head>` with `data-campaign="{YOUR_CAMPAIGN_API_KEY}"` (unprefixed key) per [Loader script attributes](https://cart-sdk.nextcommerce.com/latest/attribute-reference/setup/loader-script/#attributes) and [Quickstart](https://cart-sdk.nextcommerce.com/latest/quickstart/#campaign-key-and-package-ids).
2. **Landing, presell, and package selectors:** Wire `data-next-selector`, `data-next-option`, `data-next-package-id`, and `data-next-action` controls per [Landing and presell: Picking an option](https://cart-sdk.nextcommerce.com/latest/building-pages/landing-and-presell/#picking-an-option).
3. **Checkout form and cart totals:** Bind customer, shipping, payment, and summary fields per [Checkout page: The cart on the page](https://cart-sdk.nextcommerce.com/latest/building-pages/checkout-page/#the-cart-on-the-page). Note that `cart.tax` does not exist before order creation; tax is calculated on the order and exposed as `order.tax` once the order is created.
4. **Safe post-purchase upsells (`data-next-defer`):** On every post-purchase upsell selector, add `data-next-defer` to `data-next-selector` (or use standalone `acceptUpsell` / `skipUpsell` buttons for a single package without a selector) as shown in [Upsell page: One package](https://cart-sdk.nextcommerce.com/latest/building-pages/upsell-page/#one-package), [Upsell page: A choice of options](https://cart-sdk.nextcommerce.com/latest/building-pages/upsell-page/#a-choice-of-options), and [Selector attributes](https://cart-sdk.nextcommerce.com/latest/attribute-reference/objects/selector/#attributes). Without `data-next-defer`, opening an upsell URL before checkout (when no `ref_id` exists yet) writes the upsell selector's default option straight into the shopper's cart.
5. **Receipt page:** Render order lines and totals per [Receipt page: Totals and details](https://cart-sdk.nextcommerce.com/latest/building-pages/receipt-page/#totals-and-details). In SDK `0.5` expressions, display the pre-shipping subtotal with `data-next-query="order.total - order.shipping_method.price"` (`order.subtotal` exists only on legacy `data-next-display="order.subtotal"`, documented in [Legacy attributes](https://cart-sdk.nextcommerce.com/latest/attribute-reference/legacy/legacy-attributes/#paths)).

Existing `0.4.x` funnels and current Page Kit starter templates run in `0.4.x` compatibility markup on SDK `0.5.x` — keep a `0.4.x` page consistent in its own attribute generation rather than mixing `0.4` and `0.5` selectors on the same page, and consult the [0.4.43 docs](https://cart-sdk.nextcommerce.com/v0.4.43/) and [Migrating from 0.4.x](https://cart-sdk.nextcommerce.com/latest/migrating-from-0-4/) when upgrading.

- **By hand:** If you are building without Page Kit, serve static HTML directly; if you want a starter scaffold with Liquid includes and hot reload, use the optional Page Kit branch in **Build a local preview before connecting commerce** below.

### 3. Serve locally or deploy a preview and configure allowed domains

Run the project's dev server (`npm run dev` in Page Kit, or your app's own local server) or build static output (`npm run build` → `_site/`) and deploy a preview URL ([Hosting](https://developers.nextcommerce.com/docs/campaigns#hosting)).

- **By hand in the Campaigns app:** Open **Settings → Allowed Domains** ([Domains](https://developers.nextcommerce.com/docs/campaigns#domains)). Add preview and staging hosts as **Development** domains (SDK requests are authorized while NEXT campaign analytics ignores test sessions) and production domains as **Production** domains. On any domain where analytics is active, append `?ignore=true` to suppress analytics in that browser tab while testing layout, and omit `?ignore=true` only when verifying purchase tracking ([Test and troubleshoot tracking](https://developers.nextcommerce.com/docs/campaigns/tracking/testing-and-troubleshooting)).

### 4. Place typed-card test orders across key journeys

When test orders are authorized (and cleared in advance with the merchant on a live store), walk the served funnel in a real browser using the platform test card from [Testing: Test Cards](https://developers.nextcommerce.com/docs/testing#test-cards) and [Testing and verifying orders: Test cards](https://cart-sdk.nextcommerce.com/latest/building-pages/testing-and-verifying-orders/#test-cards):

- **Success test card:** `6011 1111 1111 1117` (any future expiry date, any CVV, `.test` customer email). Creates a tagged **Test Order** with no payment gateway charge (`6011 0009 9013 9424` exercises 3DS).
- **Journeys to walk** ([Journeys to verify](https://cart-sdk.nextcommerce.com/latest/building-pages/testing-and-verifying-orders/#journeys-to-verify)):
  1. **Default checkout, decline all upsells:** verify base package quantity, tier discount, shipping, and total.
  2. **Checkout, accept post-purchase upsells:** verify single-click upsells append lines (`is_upsell: true`) to the same order without re-entering card details.
  3. **Open an upsell page before checkout, then buy and decline upsells:** verify no unselected upsell items were pre-written into the cart before purchase.
- **By hand:** Type the test card directly into the checkout iframe in your browser, complete the accept/decline clicks through to the receipt URL (`?ref_id=<ref_id>`), and copy `ref_id` from the receipt query string.

### 5. Verify each order via public-key read-back against the approved offer

Do not rely on rendered page text alone. After each test journey reaches the receipt, read the persisted order back from the Campaign Cart API using [`orderRetrieve`](https://developers.nextcommerce.com/docs/campaigns/api/orders/orderRetrieve) ([Reading an order back](https://cart-sdk.nextcommerce.com/latest/building-pages/testing-and-verifying-orders/#reading-an-order-back) and [Campaign Cart API: Order Confirmation](https://developers.nextcommerce.com/docs/campaigns/api#order-confirmation)):

- **Request:** `GET /api/v1/orders/<ref_id>/` with header `Authorization: <campaign_api_key>`.
- **Compare three ways** ([Comparing API and page fields](https://cart-sdk.nextcommerce.com/latest/building-pages/testing-and-verifying-orders/#comparing-api-and-page-fields)): check `number`, `currency`, `lines[]` (`product_title` / `product_sku`, `quantity`, `is_upsell`, `price_incl_tax`), `shipping_incl_tax`, `total_discounts`, and `total_incl_tax` against **(a)** the totals shown on checkout, upsell, and receipt pages and **(b)** the merchant's approved offer sheet. Record each test order `number` and both totals in the handoff note.
- **By hand in the dashboard:** Open the store dashboard's **Orders** list, filter for **Test Orders**, inspect each test order's lines, applied offers/coupons, shipping, and total against the offer sheet, and delete or cancel test orders when verification finishes ([Cleaning Up](https://developers.nextcommerce.com/docs/testing#cleaning-up)).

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

## Optional branch: Campaigns OS for saved-Map and Build Packet funnels

Campaigns OS lifecycle orchestration is optional and scoped to funnels driven by a saved Map, local `CampaignSpec`, or Build Packet — do not force it onto custom designs, clones, or migrations that already follow the worked route above.

When a project does use a saved Map or Build Packet and real references are known, use the installed Campaigns OS [agent entry](https://github.com/NextCommerceCo/campaigns-os/blob/main/AGENTS.md) to choose local-spec or saved-Map intake; its `--help` lists `start` for intake and `next` for continuation. Current authoring is CampaignSpec v5: `select` chooses before payment, `checkout_step` collects a form step, and `checkout` takes payment, as the [public multi-step examples](https://github.com/NextCommerceCo/campaign-cart-starter-templates/tree/main/docs/fixtures/campaign-specs) show.

Do not save a Map, publish a repo, deploy, submit an order or send analytics as a side effect of this procedure. Record what is authorized, then invoke the matching capability, and say which evidence was obtained: a static doctor pass, a public-key order read-back, an intercepted analytics request and a vendor receipt are different things.

## Leave work another session can continue

Use the repository's README or existing handoff note and link the artifacts that exist rather than creating a second record. Include:

1. The requested outcome, chosen implementation and host, source URLs or clone commit, and unresolved business questions.
2. Approved offer sheet, brief, spec, Map or Build Packet paths that exist; list absent artifacts as absent. Keep credentials out.
3. Installed tool, SDK, and skill versions, working directory, build command and output directory.
4. Which commerce bindings are verified against `GET /api/v1/campaigns/`, missing or inherited, and which actions remain unauthorized.
5. The checks and test-order journeys run (with each test order `number`, displayed total, and `GET /api/v1/orders/<ref_id>/` read-back total where authorized), what they prove, outstanding defects, and the next local action or the specific missing input.

A returning session reads that note, checks the current revision and installed versions, and resumes without resetting the project or replaying completed writes. Let Campaigns OS commands create their own stage records when that optional branch is in use; never hand-write a passing Assembly Report or reuse a source campaign's QA for a clone.

Report in plain language: what can be reviewed now, what is still unconfigured or unproved, and what is needed to continue. Stop at the user's requested boundary.
