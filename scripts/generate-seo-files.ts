// Generates sitemap.xml and robots.txt at build time
// Run: bun run scripts/generate-seo-files.ts
import { parseArgs } from 'node:util';

const USAGE = `Usage: bun scripts/generate-seo-files.ts [options]
       bun run seo [-- [options]]

Generate sitemap.xml and robots.txt for the public landing routes.

Options:
  -h, --help  Show this help message and exit

Reads:
  NEXT_PUBLIC_SITE_URL environment variable (defaults to https://tenetpg.com).

Modifies:
  apps/web/public/sitemap.xml
  apps/web/public/robots.txt`;

function parseCliArgs(argv: string[]): { help: boolean } {
  try {
    const { values } = parseArgs({
      args: argv,
      options: {
        help: { type: 'boolean', short: 'h', default: false },
      },
      strict: true,
      allowPositionals: false,
    });
    return { help: Boolean(values.help) };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`Error: ${message}\n`);
    console.error(USAGE);
    process.exit(2);
  }
}

async function main(): Promise<void> {
  const cli = parseCliArgs(process.argv.slice(2));
  if (cli.help) {
    console.log(USAGE);
    process.exit(0);
  }

  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://tenetpg.com';
  const publicRoutes = ['/', '/#features', '/#about', '/#contact'];

  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${publicRoutes.map((route) => `  <url><loc>${baseUrl}${route}</loc><changefreq>monthly</changefreq><priority>${route === '/' ? '1.0' : '0.7'}</priority></url>`).join('\n')}
</urlset>`;

  await Bun.write('apps/web/public/sitemap.xml', sitemap);

  const robots = `User-agent: *
Allow: /
Disallow: /login
Disallow: /dashboard
Disallow: /settings
Disallow: /tenants
Disallow: /rooms
Disallow: /floors
Disallow: /payments
Disallow: /invoices
Disallow: /electricity
Disallow: /complaints
Disallow: /enquiries
Disallow: /meals
Disallow: /menus
Disallow: /services
Disallow: /notifications
Disallow: /notices
Disallow: /visitors
Disallow: /guardians
Disallow: /assets
Disallow: /leaves
Disallow: /attendance

Sitemap: ${baseUrl}/sitemap.xml
`;

  await Bun.write('apps/web/public/robots.txt', robots);

  console.log('SEO files generated successfully');
}

main().catch((err) => {
  console.error('Failed to generate SEO files:', err);
  process.exit(1);
});
