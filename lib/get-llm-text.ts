import { source } from '@/lib/source';
import setup from '@/lib/generated/agent-setup.json';
import type { InferPageType } from 'fumadocs-core/source';

// Keep the full procedure in the machine-readable bundles, off the human page.
export async function getLLMBody(page: InferPageType<typeof source>) {
  const processed = await page.data.getText('processed');
  if (page.url !== '/docs/agent-setup') return processed;

  // Keep the example, but omit its mobile line-wrapping container.
  const guide = processed.replace(/^<div className="[^"]+">\n([\s\S]*?)\n<\/div>$/gm, '$1');
  return `${guide}\n\n${setup.prompt}`;
}

export async function getLLMText(page: InferPageType<typeof source>) {
  return `# ${page.data.title} (${page.url})\n\n${await getLLMBody(page)}`;
}
