/**
 * Generates both views of the agent setup instructions from one Markdown file:
 * the raw prompt served at /agent-setup/prompt.md and the human docs page.
 */

import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { join, resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const sourcePath = join(ROOT, 'content', 'agent-setup.md');
const evaluationSourcePath = join(ROOT, 'content', 'evaluate-next.md');
const generatedDir = join(ROOT, 'lib', 'generated');
const docsDir = join(ROOT, 'content', 'docs', 'agent-setup');
const source = readFileSync(sourcePath, 'utf8').trimEnd() + '\n';
const evaluationSource = readFileSync(evaluationSourcePath, 'utf8').trimEnd() + '\n';

if (!/^<!-- next-commerce-agent-setup version=\d+ date=\d{4}-\d{2}-\d{2} -->\n/.test(source)) {
  throw new Error('content/agent-setup.md must start with a versioned, dated setup comment');
}
if (/\]\(\//.test(source)) {
  throw new Error('content/agent-setup.md must use absolute links');
}
if (!/^<!-- next-commerce-evaluation-prompt version=\d+ date=\d{4}-\d{2}-\d{2} -->\n/.test(evaluationSource)) {
  throw new Error('content/evaluate-next.md must start with a versioned, dated evaluation comment');
}
if (/\]\(\//.test(evaluationSource)) {
  throw new Error('content/evaluate-next.md must use absolute links');
}

mkdirSync(generatedDir, { recursive: true });
writeFileSync(join(generatedDir, 'agent-setup.json'), JSON.stringify({ prompt: source }, null, 2) + '\n');
writeFileSync(join(generatedDir, 'evaluation-prompt.json'), JSON.stringify({ prompt: evaluationSource }, null, 2) + '\n');

const promptHeading = /^# Start or continue a NEXT campaign with an AI agent$/m;
const humanSource = source.replace(/^<!--[^\n]+-->\n+/, '');
if (!promptHeading.test(humanSource)) {
  throw new Error('content/agent-setup.md must contain the expected setup heading');
}
const humanInstructions = humanSource.replace(promptHeading, '## Instructions your agent receives');
const guide = `---
title: Start or continue a campaign with an agent
description: Preview a design, connect a campaign to the Campaign Cart SDK and check a test order against the approved offer
---

Start with what you have. You can preview pages before connecting a store. Manage campaigns and offers in the Campaigns App.

<Cards>
  <Card title="Preview a design" href="#build-a-local-preview-before-connecting-commerce-optional-page-kit-branch" description="Start a static project with a template and review it locally." />
  <Card title="Plan from a URL" href="#from-a-source-url-to-a-proposal" description="Turn a public page into a brief and identify missing offer details." />
  <Card title="Continue a project" href="#choose-the-entry-point" description="Pick up an existing repo, saved Map or pilot handoff." />
  <Card title="Connect and test an offer" href="#from-a-design-and-offer-sheet-to-a-verified-test-order" description="Match products and prices, then verify an approved test order." />
</Cards>

## Give your agent the task

Open your project folder in a coding agent. Use an empty folder for a new project. Copy this instruction and add your task.

\`\`\`text
Read https://developers.nextcommerce.com/agent-setup/prompt.md and help me build or update a NEXT campaign. Check the existing repo or handoff first. Keep the current tools, versions and host. Prepare a local preview and list any missing inputs. Stop before store changes, test orders or publishing.
\`\`\`

If your agent cannot open the link, copy the [instructions below](#instructions-your-agent-receives) into your chat. You can also follow them yourself.

${humanInstructions}`;

mkdirSync(docsDir, { recursive: true });
writeFileSync(join(docsDir, 'index.mdx'), guide);
console.log('Generated campaign agent quickstart, human guide, and evaluation prompt from canonical Markdown sources');
