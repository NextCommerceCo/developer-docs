<!-- next-commerce-agent-setup version=10 date=2026-12-26 -->

# Start or continue a NEXT campaign with an AI agent

Keep the project's build tools and host. For a new static campaign, start with Page Kit. A custom frontend can use the [Campaign Cart SDK](https://cart-sdk.nextcommerce.com/latest/) directly.

Match the SDK docs to the project's version. For 0.5, see [data attributes](https://cart-sdk.nextcommerce.com/latest/attributes/) and [events](https://cart-sdk.nextcommerce.com/latest/events/).

Use the linked guide for the task at hand. For broader context, the [Campaigns bundle](https://developers.nextcommerce.com/llms/campaigns.txt) includes the guides and this prompt. For other platform work, see the [developer index](https://developers.nextcommerce.com/llms.txt?ref=agent-setup) and [capability map](https://developers.nextcommerce.com/capabilities.json?ref=agent-setup).

## Before writing

Inspect the supplied files, current directory and last handoff. Identify the requested change, design or URL, approved offer, target campaign, build command, output directory, host and existing evidence. Preserve existing work. Never scaffold over an existing project.

Ask for missing business decisions together, such as target products, offer prices, shipping rules, or which source design to follow, and keep inspecting and planning while answers or credentials are missing. Record installed versions and the source commit of any reused template or repo.

Get separate approval for store access, store changes, publishing, deployment, test orders and analytics sends. A source URL or API key grants none of these permissions. Keep credentials out of code, logs and handoffs.

## Choose the entry point

A Campaign Map is a saved plan of the pages and how shoppers move between them. [Campaigns OS](https://github.com/NextCommerceCo/campaigns-os) is an optional build toolkit. Its CampaignSpec defines the campaign. Its Build Packet connects that definition to the project and files to build. Use these only when supplied or already part of the project.

| Supplied input | First action | Continue with |
| --- | --- | --- |
| New project, empty folder | Ask what to build and whether a design, offer or template is already chosen | Follow “Start a new Page Kit project” below, then connect and test the pages |
| Design and approved offer | Identify the target campaign, or start a local preview if it is missing | Follow the worked example below to connect and test the pages |
| Funnel/store URL with no approved offer yet | Read the source and distinguish observed facts from proposed behavior | A build brief, commerce dependency plan and local preview |
| Existing or cloned campaign repo | Read its instructions, configuration and retained evidence | Replace only the requested bindings and check the affected journeys |
| Existing external build | Inspect its source, build and deployment conventions | Add or update the SDK in place |
| Saved Campaign Map | Confirm the saved revision, page flow, intended campaign and public route | Use the plan with the current project. A Map alone does not require installing Campaigns OS. |
| Existing Campaigns OS project or Build Packet | Check the toolkit version, CampaignSpec and last handoff | Use the pinned workflow under “Inspect an existing or cloned build” below. Resume only with a packet for this campaign and revision. |

These entries can join the same work at different points. Do not replay provisioning or scaffolding because a new session starts.

## Start a new Page Kit project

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
  --ai-context <claude|codex|cursor|copilot|none> --keep-ai-context
npm run build
```

| Tool | `--ai-context` value |
| --- | --- |
| Claude Code | `claude` |
| OpenAI Codex | `codex` |
| Cursor | `cursor` |
| GitHub Copilot | `copilot` |
| Other agents | `none` |

Choose the agent you are using, or `none` to skip writing an agent file. `--keep-ai-context` preserves an existing file. Let the CLI handle conflicts. If it fails, keep the error for the next session. A successful build writes `_site/`. Check both the source and the rendered pages, including loading states. Replace demo logos, ratings, review totals, customer counts, package references, shipping options and vouchers. Set `show_rating: false` if no approved rating exists.

Without a key, the starter template displays the demo store's prices, cart and checkout. Use it only to review layout and navigation. Label the stock preview in the handoff and place no orders on it. From Campaigns OS 1.72.3, `doctor` and `qa run` refuse built campaign pages that still use the demo key, because those checks would describe the demo store.

With approval, set `window.nextConfig.apiKey` in `src/<selected-route-slug>/assets/config.js` to the public Campaign API key. Use `npm run config` only in an interactive terminal. Otherwise it can exit successfully and leave the demo key in place. Run `npm run build` again and verify the preview loads the updated configuration. Use that key in Step 1.

## From a design and offer sheet to a verified test order

### 1. Match the campaign to the offer sheet

**No campaign or key yet?** Continue with a labeled demo preview. Wait to test checkout until the intended campaign is connected.

- If the operator manages setup, ask them to select or create the campaign, confirm its offers and provide the public key from **Developer → Campaigns API**.
- If asked to configure NEXT, use an authorized Admin API token with the [required permissions](https://developers.nextcommerce.com/docs/campaigns/admin-api#permissions) or leave setup to the operator. Follow the [provisioning flow](https://developers.nextcommerce.com/docs/campaigns/admin-api#campaign-provisioning-flow) to reuse, clone or create a campaign. Compare products, packages, offers and shipping methods with the brief. Get approval before writing changes and verify the result.

The [campaign skills](https://developers.nextcommerce.com/docs/skills#available-skills) are optional. Use `next-campaigns-create` for store configuration. Reserve the Page Kit setup skill for new projects.

With store access authorized, call `GET https://campaigns.apps.29next.com/api/v1/campaigns/` with `Authorization: <campaign_api_key>`. Use the browser-visible key exactly as supplied, without a prefix. Keep Admin API tokens on the server.

Verify `name` and `currency` and compare `id` with the approved campaign ID when available. If the details conflict or the target is ambiguous, stop and confirm the campaign with the operator before testing checkout.

Compare packages, shipping and payment methods with the approved offer. Verify offer eligibility and renewal terms in the dashboard or the authorized [Admin API](https://developers.nextcommerce.com/docs/campaigns/admin-api). Record missing details as unverified. Never infer eligibility from an empty package list.

Check the default currency and `available_currencies`. For campaigns with `additional_currencies` in the Admin API, verify [prices in each currency](https://developers.nextcommerce.com/docs/campaigns/admin-api#repricing-across-currencies) against the approved amounts. Get approval before repricing.

Check payment restrictions before designing the flow. [Afterpay](https://developers.nextcommerce.com/docs/admin-api/guides/payment-methods/afterpay#upsells) and [Affirm](https://developers.nextcommerce.com/docs/admin-api/guides/payment-methods/affirm#upsells) exclude one-click upsells. Check [PayPal](https://developers.nextcommerce.com/docs/admin-api/guides/payment-methods/paypal#upsells) eligibility per order and [Apple Pay](https://docs.nextcommerce.com/docs/features/payments/apple-pay) recurring billing support per gateway.

For example, if the offer promises two units at a discount, set the quantity of a one-unit package to two and compare the SDK cart or [calculated cart](https://developers.nextcommerce.com/docs/campaigns/api#calculate-cart) with the approved price, voucher and shipping. The package’s `price_total` alone cannot establish the discounted total. Resolve discrepancies before continuing with that offer. See the [response schema](https://developers.nextcommerce.com/api/campaigns/v1.yaml).

### 2. Connect the pages

Load the SDK with the campaign key. Check the project's pinned SDK version. Current Page Kit templates use SDK 0.5 with older attribute names, such as `data-next-bundle-selector` and `data-next-bundle-items`. Keep all of the template's existing attribute names unless the task is a migration.

In new 0.5 markup, a selector option specifies package and quantity with `data-next-items` (for example, `1x2` for two of package 1). A standalone add-item action uses `data-next-package-id`. Follow the [loader](https://cart-sdk.nextcommerce.com/latest/attribute-reference/setup/loader-script/), [landing](https://cart-sdk.nextcommerce.com/latest/building-pages/landing-and-presell/), [checkout](https://cart-sdk.nextcommerce.com/latest/building-pages/checkout-page/) and [receipt](https://cart-sdk.nextcommerce.com/latest/building-pages/receipt-page/) guides. To migrate older markup, use the [migration guide](https://cart-sdk.nextcommerce.com/latest/migrating-from-0-4/).

For [upsells](https://cart-sdk.nextcommerce.com/latest/building-pages/upsell-page/), use `data-next-defer` on every 0.5 `data-next-selector`, even for one choice. For example, place the options inside `<div data-next-selector="offer" data-next-defer>` and put the accept and skip buttons outside with `data-next-selector-id="offer"`. Without an order reference, an unguarded selector can add its default option to the cart. On legacy `data-next-bundle-selector` markup, keep `data-next-upsell-context` on every upsell selector, including hidden ones.

### 3. Preview on the intended host

Run the project’s dev server or serve its static build. NEXT allows `localhost` and `127.0.0.1` on any port and excludes these visits from campaign analytics. For a hosted preview, have the store operator register the exact hostname as **Development** under **Domains**. Vendor pixels can still fire. Keep them isolated unless authorized. After `?ignore=true`, use `?ignore=false` on SDK 0.5.2 or later, or start a fresh private session. See [campaign hosting](https://developers.nextcommerce.com/docs/campaigns/hosting) and [tracking QA](https://developers.nextcommerce.com/docs/campaigns/tracking/testing-and-troubleshooting).

### 4. Exercise checkout and upsells

Confirm the intended campaign, test environment and approved number of orders. Never submit on a demo campaign. Once authorized, use a [NEXT test card](https://developers.nextcommerce.com/docs/testing#test-cards) to exercise checkout on the connected store. Use a fresh session and a distinct test email per order.

NEXT takes no payment and does not automatically send [test orders](https://docs.nextcommerce.com/docs/manage/orders/test-orders) for shipping. It excludes them from store order, customer and transaction reports by default. The store operator can delete them later. Never request fulfillment manually during a test. Integrations and ad pixels can still receive events, so keep them isolated unless authorized.

- If the funnel has upsells, first open an upsell URL without `ref_id` or `order_ref_id`. Check that the cart stays unchanged. Continue in the same tab.
- Buy the base offer and decline any upsells. Reconcile the order as described below before starting another test.
- If testing upsells, use a separate approved order. [Check eligibility](https://developers.nextcommerce.com/docs/campaigns/api#adding-upsells) on that order. Accept only when `is_test` and `supports_post_purchase_upsells` are both true. Verify the added line. A test card only verifies the card flow. Record untested methods separately.

Cover relevant tiers, bumps and coupons within the approved limit. If shoppers can [switch currency](https://cart-sdk.nextcommerce.com/latest/recipes/language-and-currency/), check items, discount thresholds, shipping and totals in each requested currency. Record skipped cases. If a submission’s outcome is unclear, check for an existing order before any retry.

### 5. Reconcile the order

Use the receipt’s `ref_id` and the same Campaign API key to [retrieve the order](https://developers.nextcommerce.com/docs/campaigns/api/orders/orderRetrieve) with `GET https://campaigns.apps.29next.com/api/v1/orders/<ref_id>/`. If `is_test` is missing or false, stop and flag the order for review.

Compare checkout with the approved base purchase. Check both the final receipt and the stored order’s `total_incl_tax` against the approved offer including accepted upsells. Check currency, items, quantities, discounts, shipping, tax and `is_upsell` flags.

For recurring items, confirm the subscription with the operator or use authorized [Admin API access](https://developers.nextcommerce.com/docs/admin-api/reference/subscriptions/subscriptionsList) to filter by `order_number` and `is_test=true`. Verify products, recurring price, interval and next renewal date. Mark anything you cannot confirm as unverified. [Testing a renewal](https://developers.nextcommerce.com/docs/testing#testing-subscriptions-and-renewals) requires separate approval.

Report discrepancies and record results before [cleanup](https://developers.nextcommerce.com/docs/testing#cleaning-up). The dashboard's **Delete Test Orders** action removes all test orders in the store. Approval to place a test order does not authorize deletion.

## From a source URL to a proposal

When the user supplies only a public funnel or store URL without an approved offer sheet or campaign key, read public HTML or user-provided source without submitting forms or using cart or checkout endpoints. Record source URLs and capture dates. Describe the observed products, variants, prices and currency, offer wording, page structure and navigation; mark checkout rules, shipping, subscriptions and post-purchase behavior unknown when the source does not establish them. A displayed price is not proof of a NEXT package or offer.

In the project’s README or handoff, record the proposed pages, products, prices, offers, shipping and outstanding decisions about domains, payment and analytics. For a project using Campaigns OS, follow the project’s pinned `node_modules/@nextcommerce/campaigns-os/docs/campaign-build-brief.md` for the `campaigns-os-build-brief/v1` format. Leave missing IDs and bindings unresolved.

## Inspect an existing or cloned build

Read the repository’s brief and existing records before inferring intent from code.

**Existing Campaigns OS projects only.** Compare the project’s pin with the installed version. Read `node_modules/@nextcommerce/campaigns-os/AGENTS.md` and use the `docs/` files in that same package for the references below. If a file is missing, use the matching release tag or pinned commit. If the toolkit is missing or the versions disagree, flag the mismatch and leave the installation unchanged.

If the installed version matches and the packet belongs to this campaign and revision, run `npx --no-install campaigns-os next --packet <packet-path> --json` from the project root, replacing `<packet-path>` with the existing file’s path. In CampaignSpec v5, `select` chooses before payment, `checkout_step` collects a form step, and `checkout` takes payment.

For an optional inspection from the project root, see `docs/campaign-standardization-report.md` in that same pinned installation.

```bash
npx --no-install campaigns-os standardize --target /path/to/existing-campaign --no-doctor --json
```

The report inspects source without modifying the target and does not migrate the project, prove checkout or certify a launch. If the application is not recognized, record that and inspect its own integration rather than changing frameworks to satisfy the detector.

For a clone, record the source commit and list the bindings to replace: campaign and store identity, packages, offers, domains, analytics IDs, URLs and custom business logic. Prior QA applies to the source campaign; new bindings need their own order read-back proof via Steps 4–5 above. For a maintenance task on a Build Packet repo, compare the requested change with the existing brief, spec and commerce configuration, following the reconciliation and handoff procedure in the pinned toolkit’s `docs/build-packet.md`.

## If the task includes launch or tracking

A test order can succeed without a live gateway. Before launch, have the operator find the **Payment Gateway Group** in the campaign's **Settings**, then review the gateways in that [group](https://docs.nextcommerce.com/docs/features/payments#gateway-group-orchestration) under the store's **Settings → Payments**. Hold launch until the operator confirms each condition that applies.

- Active live gateways cover the accepted card types and currencies, and any other gateway payment methods the campaign offers.
- The [Test Gateway](https://docs.nextcommerce.com/docs/features/payments/gateways/test-gateway#test-transactions) is removed or inactive.
- If the campaign offers PayPal, its **PayPal Account** setting uses a Live account. If the setting is blank, check the store's [default PayPal account](https://docs.nextcommerce.com/docs/features/payments/paypal#configure-paypal). PayPal accounts are separate from gateway groups.

Follow [campaign hosting](https://developers.nextcommerce.com/docs/campaigns/hosting) for provider settings and rollback. Get approval before deploying, changing domains or publishing. Test a production build on a Development hostname. Confirm HTTPS and checkout before setting the live hostname to Production with launch approval.

Before sending analytics, get approval and follow [Set up tracking](https://developers.nextcommerce.com/docs/campaigns/tracking/getting-started). On [Shop Sync stores](https://developers.nextcommerce.com/docs/campaigns/tracking/shop-sync#count-each-sale-once), the campaign and a Shopify app can both report the same purchase. Check that each destination counts the sale once before launch. Leave checks requiring fulfillment or a real purchase to the operator and record them as pending.

## Leave work another session can continue

Update the project's README or existing handoff note with the following details.

1. The requested outcome, chosen implementation and host, source URLs or clone commit, and unresolved business questions.
2. Links to the approved offer sheet, brief and any existing project artifacts. Keep credentials out.
3. Installed tool, SDK, and skill versions, working directory, build command and output directory.
4. Which commerce bindings you verified with `GET https://campaigns.apps.29next.com/api/v1/campaigns/`, which are missing or inherited, and which actions still need approval.
5. Checks and journeys tested, what they prove, outstanding defects and the next action or missing input. For each test order, record its `number`, the displayed total and, where authorized, the total returned by `GET https://campaigns.apps.29next.com/api/v1/orders/<ref_id>/`.

A returning session reads that note, checks the current revision and installed versions, and resumes without resetting the project or replaying completed writes. Let Campaigns OS commands create their own stage records when that optional branch is in use; never hand-write a passing Assembly Report or reuse a source campaign's QA for a clone.

Report in plain language: what can be reviewed now, what is still unconfigured or unproved, and what is needed to continue. Stop at the user's requested boundary.
