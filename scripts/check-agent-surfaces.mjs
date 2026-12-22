/**
 * Post-build assertions for the agent entry surfaces.
 * Run after `npm run build`; exits 1 on the first failing group.
 */

import { readFileSync, readdirSync, existsSync } from 'fs';
import { join, resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { load as loadYaml } from 'js-yaml';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const OUT = join(ROOT, 'out');
const capabilitySource = loadYaml(readFileSync(join(ROOT, 'content', 'capabilities.yaml'), 'utf8'));
const authoredCapabilities = Array.isArray(capabilitySource?.capabilities) ? capabilitySource.capabilities : [];

const failures = [];
function check(condition, message) {
  if (!condition) failures.push(message);
}

function read(path) {
  return existsSync(path) ? readFileSync(path, 'utf8') : null;
}

// llms.txt
const llmsPath = join(OUT, 'llms.txt');
const llms = read(llmsPath);
check(llms !== null, 'out/llms.txt does not exist');
if (llms !== null) {
  const firstLine = llms.split('\n')[0];
  check(firstLine === '# Next Commerce Developer Docs', `llms.txt first line is ${JSON.stringify(firstLine)}`);
  const relative = llms.match(/\]\(\//g) ?? [];
  check(relative.length === 0, `llms.txt has ${relative.length} relative markdown link(s)`);
  for (const needle of [
    'https://docs.nextcommerce.com/llms.txt',
    'https://docs.nextcommerce.com/changelog',
    '/api/admin/2024-04-01.yaml',
    '/docs/webhooks',
    'AGENTS.md',
  ]) {
    check(llms.includes(needle), `llms.txt is missing ${JSON.stringify(needle)}`);
  }
  const pageSections = llms.slice(llms.indexOf('\n## Overview\n')).split(/^## /m).slice(1);
  check(pageSections.find(section => section.startsWith('Campaigns\n'))?.includes('/docs/agent-setup)'),
    'llms.txt should list the guide under Campaigns');
  for (const section of pageSections) {
    const lines = section.split('\n').filter((line) => line.startsWith('- ['));
    const sorted = [...lines].sort((a, b) => a.localeCompare(b));
    check(lines.every((line, index) => line === sorted[index]), `llms.txt section ${JSON.stringify(section.split('\n')[0])} is not sorted`);
  }
}

// 404 page
const notFound = read(join(OUT, '404.html'));
check(notFound !== null, 'out/404.html does not exist');
if (notFound !== null) {
  for (const needle of ['/llms.txt', 'https://docs.nextcommerce.com']) {
    check(notFound.includes(needle), `404.html is missing ${JSON.stringify(needle)}`);
  }
}

// stats.json and the home page
const statsPath = join(ROOT, 'lib', 'generated', 'stats.json');
const statsRaw = read(statsPath);
check(statsRaw !== null, 'lib/generated/stats.json does not exist');
if (statsRaw !== null) {
  const stats = JSON.parse(statsRaw);
  check(stats.adminApiOperations > 0, `stats.adminApiOperations is ${stats.adminApiOperations}`);
  check(stats.webhookEvents > 0, `stats.webhookEvents is ${stats.webhookEvents}`);
  const index = read(join(OUT, 'index.html'));
  check(index !== null, 'out/index.html does not exist');
  if (index !== null) {
    for (const needle of [
      `<span>${stats.adminApiOperations} Admin API Endpoints</span>`,
      `<span>${stats.webhookEvents} Webhook Events</span>`,
    ]) {
      check(index.includes(needle), `index.html is missing ${JSON.stringify(needle)}`);
    }
  }
}

// Capability map: the JSON served at /capabilities.json and its schema remain
// machine-readable surfaces. The former human-readable projection stays absent.
const capPath = join(OUT, 'capabilities.json');
const capRaw = read(capPath);
check(capRaw !== null, 'out/capabilities.json does not exist');
let capabilityMap = null;
if (capRaw !== null) {
  try {
    capabilityMap = JSON.parse(capRaw);
  } catch (e) {
    check(false, `capabilities.json is not valid JSON: ${e.message}`);
  }
}
check(read(join(OUT, 'capabilities.schema.json')) !== null, 'out/capabilities.schema.json does not exist');
if (capabilityMap) {
  check(capabilityMap.version === 1, `capabilities.json version is ${capabilityMap.version}`);
  check(Array.isArray(capabilityMap.capabilities) && capabilityMap.capabilities.length >= 8, 'capabilities.json has fewer than 8 capabilities');
  check(Array.isArray(capabilityMap.bundles) && capabilityMap.bundles.length === 6, 'capabilities.json does not list 6 bundles');
  const payments = capabilityMap.capabilities.find((c) => c.id === 'payments-gateways');
  const disputes = capabilityMap.capabilities.find((c) => c.id === 'disputes');
  const authoredOperationIds = (id) => authoredCapabilities.find((c) => c.id === id)?.api_operations ?? [];
  const outputOperationIds = (capability) => capability?.api_operations.map((operation) => operation.id) ?? [];
  for (const capability of [payments, disputes]) {
    const expected = authoredOperationIds(capability?.id);
    const actual = outputOperationIds(capability);
    check(
      actual.length === expected.length && expected.every((id) => actual.includes(id)),
      `${capability?.id ?? 'missing capability'} operations differ between capabilities.yaml and capabilities.json`,
    );
  }
  check(!payments?.api_operations.some((op) => op.id.startsWith('disputes')), 'payments-gateways still contains dispute operations');
  check(disputes?.api_operations.every((op) => op.id.startsWith('disputes')), 'disputes contains a non-dispute operation');
  const capPage = read(join(OUT, 'docs', 'capabilities.html')) ?? read(join(OUT, 'docs', 'capabilities', 'index.html'));
  check(capPage === null, 'out/docs/capabilities should not be built');
  for (const c of capabilityMap.capabilities) {
    for (const url of c.developer_docs) {
      const rel = url.replace('https://developers.nextcommerce.com', '');
      const html = read(join(OUT, `${rel}.html`)) ?? read(join(OUT, rel, 'index.html'));
      check(html !== null, `developer page ${rel} cited by ${c.id} was not built`);
    }
  }
}

// The human guide links to the full procedure served to coding agents.
const setupSource = read(join(ROOT, 'content', 'agent-setup.md'));
check(setupSource !== null, 'content/agent-setup.md does not exist');
const setupPrompt = read(join(OUT, 'agent-setup', 'prompt.md'));
check(setupPrompt !== null, 'out/agent-setup/prompt.md does not exist');
if (setupPrompt !== null) {
  if (setupSource !== null) check(setupPrompt === setupSource.trimEnd() + '\n', 'agent setup prompt differs from its canonical source');
  check(setupPrompt.startsWith('<!-- next-commerce-agent-setup version='), 'agent setup prompt has no version marker');
  check(!/\]\(\//.test(setupPrompt), 'agent setup prompt contains a relative Markdown link');
  for (const needle of [
    '# Start or continue a NEXT campaign with an AI agent',
    '## Before writing',
    '## Choose the entry point',
    '## Leave work another session can continue',
    'node_modules/@nextcommerce/campaigns-os/AGENTS.md',
    'npx --no-install campaigns-os next --packet',
    'npx --no-install campaigns-os standardize --target',
    'GET https://campaigns.apps.29next.com/api/v1/campaigns/',
    'GET https://campaigns.apps.29next.com/api/v1/orders/<ref_id>/',
    'data-next-defer',
    'data-next-upsell-context',
    '/llms/campaigns.txt',
    '/docs/campaigns/admin-api#campaign-provisioning-flow',
    '/docs/skills#available-skills',
    '/docs/campaigns/hosting',
    '/docs/campaigns/tracking/getting-started',
    '/docs/campaigns/tracking/shop-sync#count-each-sale-once',
    'supports_post_purchase_upsells',
    '/docs/campaigns/admin-api#repricing-across-currencies',
    '/recipes/language-and-currency/',
    '/docs/admin-api/reference/subscriptions/subscriptionsList',
    '/docs/testing#testing-subscriptions-and-renewals',
    'does not automatically send [test orders]',
    'order, customer and transaction reports by default',
    'Approval to place a test order does not authorize deletion',
    'is_test',
    'total_incl_tax',
    'demo campaign',
    'campaigns-os-build-brief/v1',
    'select',
    'checkout_step',
    '| New project, empty folder |',
    'window.nextConfig.apiKey',
    'src/<selected-route-slug>/assets/config.js',
    '/docs/features/payments#gateway-group-orchestration',
    '/docs/features/payments/gateways/test-gateway#test-transactions',
    '/docs/features/payments/paypal#configure-paypal',
    'npx campaign-init --help',
    'npx campaign-init --non-interactive --json',
    '--template <selected-template>',
    '| GitHub Copilot |',
    '_site/',
    'https://developers.nextcommerce.com/llms.txt?ref=agent-setup',
  ]) {
    check(setupPrompt.includes(needle), `agent setup prompt is missing ${JSON.stringify(needle)}`);
  }
  const promptLines = setupPrompt.split('\n');
  const startProject = promptLines.indexOf('## Start a new Page Kit project');
  const connectPages = promptLines.indexOf('### 2. Connect the pages');
  check(startProject >= 0 && connectPages > startProject,
    'agent setup prompt should cover new projects before connecting pages');
  check(!setupPrompt.includes('--api-key'), 'agent setup prompt asks for an API key during bootstrap');
  check(!/\bGET\s+\/api\//.test(setupPrompt), 'Campaigns API calls in the agent prompt must include the API host');
  check(!setupPrompt.includes('npx skills add'), 'agent setup prompt duplicates the optional skill-install workflow');
  check(!/campaigns-os\/(?:blob|tree)\/main\//.test(setupPrompt), 'pilot guidance must match the installed toolkit');
  check(!setupPrompt.includes('next-campaigns-setup'), 'agent setup should keep one Page Kit workflow');
  check(!setupPrompt.includes('--template apollo'), 'agent setup prompt silently chooses the Apollo template');
  check(!setupPrompt.includes('agent-starter'), 'agent setup prompt silently chooses a project identity');
}
const setupGuide = read(join(OUT, 'docs', 'agent-setup.html')) ?? read(join(OUT, 'docs', 'agent-setup', 'index.html'));
check(setupGuide !== null, 'out/docs/agent-setup.html does not exist');
if (setupGuide !== null) {
  const promptURL = 'https://developers.nextcommerce.com/agent-setup/prompt.md';
  check(setupGuide.includes(`Read ${promptURL}`), 'agent setup guide is missing the starter prompt');
  check(setupGuide.includes(`href="${promptURL}"`), 'agent setup guide needs a direct link to the full instructions');
  const sidebar = setupGuide.match(/<aside\b[^>]*id="nd-sidebar"[^>]*>([\s\S]*?)<\/aside>/)?.[1] ?? '';
  check(sidebar.includes('href="/docs/agent-setup"') && sidebar.includes('Create with Agents') && sidebar.includes('href="/docs/campaigns/templates"'),
    'Create with Agents should stay in the Campaigns sidebar');
  check(setupGuide.includes('href="/docs/campaigns#1-prerequisites"') && setupGuide.includes('href="/docs/campaigns/api/orders/orderRetrieve"'),
    'the guide should link to campaign setup and order verification');
  check(setupGuide.includes('href="/docs/testing#test-cards"') && setupGuide.includes('href="/docs/testing#cleaning-up"'),
    'the guide should link to NEXT test cards and explain cleanup');
  check(!setupGuide.includes('## Leave work another session can continue') && !setupGuide.includes('campaigns-os next --packet'),
    'the human guide should not embed the full technical prompt');
}
if (setupPrompt !== null) {
  for (const path of ['llms-full.txt', 'llms/campaigns.txt']) {
    const text = read(join(OUT, path)) ?? '';
    check(text.includes(setupPrompt.trim()), `${path} is missing the full campaign instructions`);
    check(text.includes('Read https://developers.nextcommerce.com/agent-setup/prompt.md') && !text.includes('[&_pre]:whitespace-pre-wrap'),
      `${path} should include the starter example without its layout styles`);
  }
}

const evaluationPrompt = read(join(OUT, 'evaluate', 'prompt.md'));
check(evaluationPrompt !== null, 'out/evaluate/prompt.md does not exist');
if (evaluationPrompt !== null) {
  check(evaluationPrompt.startsWith('<!-- next-commerce-evaluation-prompt version='), 'evaluation prompt has no version marker');
  check(!/\]\(\//.test(evaluationPrompt), 'evaluation prompt contains a relative Markdown link');
  for (const needle of [
    'https://developers.nextcommerce.com/capabilities.json?ref=agent-evaluation',
    'https://developers.nextcommerce.com/llms/platform.txt?ref=agent-evaluation',
    'https://docs.nextcommerce.com/llms.txt?ref=agent-evaluation',
    'Cite every material claim',
    'What is not documented',
  ]) {
    check(evaluationPrompt.includes(needle), `evaluation prompt is missing ${JSON.stringify(needle)}`);
  }
}

const headersFile = read(join(OUT, '_headers'));
check(headersFile !== null, 'out/_headers does not exist');
if (headersFile !== null) {
  for (const path of ['/agent-setup/prompt.md', '/evaluate/prompt.md']) {
    const escaped = path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rule = new RegExp(`^${escaped}\\r?\\n(?:[ \\t]+[^\\r\\n]+\\r?\\n)*?[ \\t]+Content-Type:\\s*text/plain;\\s*charset=utf-8\\b`, 'im');
    check(rule.test(headersFile), `out/_headers does not serve ${path} as text/plain; charset=utf-8`);
  }
}

// Domain bundles: plain Markdown, absolute links, bounded size, no MDX residue.
// Budget: 400 KB per bundle. The largest (storefront, 18 pages) is ~200 KB at
// 2026-09-03; the full corpus is ~1.5 MB. Raise the budget deliberately, in this
// file, if a bundle legitimately grows past it.
const BUNDLE_BUDGET_BYTES = 400_000;
const MDX_RESIDUE = /^(import|export)\s|<\/?[A-Z][A-Za-z0-9]*[\s>/]|\{\/\*/m;
// Placeholders like <YOUR API KEY> inside code fences are prose, not components.
function outsideCodeFences(text) {
  return text.replace(/^(```|~~~)[\s\S]*?^\1[^\n]*$/gm, '');
}
if (capabilityMap) {
  for (const b of capabilityMap.bundles) {
    const path = join(OUT, 'llms', `${b.id}.txt`);
    const text = read(path);
    check(text !== null, `out/llms/${b.id}.txt does not exist`);
    if (text === null) continue;
    if (b.capabilities.includes('campaigns')) {
      check(text.includes('## Leave work another session can continue'), `llms/${b.id}.txt omits the campaign continuation procedure`);
      // A link in Getting Started is not a substitute for a guide's full page.
      const campaigns = capabilityMap.capabilities.find(c => c.id === 'campaigns');
      const pages = new Set([...text.matchAll(/^# .+ \((https:\/\/[^)\s]+)\)$/gm)].map(match => match[1]));
      for (const section of ['hosting', 'tracking']) {
        for (const file of readdirSync(join(ROOT, 'content', 'docs', 'campaigns', section))) {
          if (!/\.mdx?$/.test(file)) continue;
          const slug = file.replace(/\.mdx?$/, '');
          const url = `https://developers.nextcommerce.com/docs/campaigns/${section}${slug === 'index' ? '' : '/' + slug}`;
          check(campaigns?.developer_docs.includes(url), `Campaigns capability omits ${url}`);
          check(pages.has(url), `llms/${b.id}.txt omits the page for ${url}`);
        }
      }
    }
    const bytes = Buffer.byteLength(text, 'utf8');
    check(bytes <= BUNDLE_BUDGET_BYTES, `llms/${b.id}.txt is ${bytes} bytes, over the ${BUNDLE_BUDGET_BYTES} byte budget`);
    check(text.startsWith(`# Next Commerce: ${b.title}`), `llms/${b.id}.txt first line is not the bundle title`);
    check(!MDX_RESIDUE.test(outsideCodeFences(text)), `llms/${b.id}.txt still contains MDX (import/export line or a component tag)`);
    const relative = text.match(/\]\(\//g) ?? [];
    check(relative.length === 0, `llms/${b.id}.txt has ${relative.length} relative markdown link(s)`);
    check(text.includes('## Pages'), `llms/${b.id}.txt has no Pages section`);
    for (const id of b.capabilities) check(text.includes(`(id: ${id})`), `llms/${b.id}.txt does not render capability ${id}`);
  }
  // llms.txt must advertise every bundle and the map, and demote the full corpus.
  if (llms !== null) {
    check(llms.includes('/capabilities.json'), 'llms.txt does not link the capability map');
    for (const b of capabilityMap.bundles) check(llms.includes(b.url), `llms.txt does not link bundle ${b.id}`);
    const bundlesAt = llms.indexOf('## Domain bundles');
    const fullAt = llms.indexOf('/llms-full.txt');
    check(bundlesAt !== -1 && fullAt > bundlesAt, 'llms.txt lists the full corpus before the domain bundles');
  }
}

// Keep machine-only taxonomy out of human recovery navigation.
if (notFound !== null) check(!notFound.includes('/docs/capabilities'), '404.html links the removed capability page');

if (failures.length > 0) {
  console.error('check-agent-surfaces: FAIL');
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log('check-agent-surfaces: OK');
