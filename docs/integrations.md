# Manual integrations

Use **Connections** as the website owner. Select the right site before saving settings. The app encrypts per-site credentials with its existing server key. Never commit credentials to the repo. Replacing settings clears the previous result. A saved configuration still needs a successful request to verify access.

## Website checks

**Site crawl** follows public HTTPS links and sitemap indexes for the selected host and its www alias. Choose a limit from 100 to 20,000 URLs. Keep the tab open until the queue finishes, or pause and resume later. Starting again replaces the existing scan. Download the CSV first to retain it. No recurring worker is configured. The crawler checks robots rules, skips common binary extensions, and only keeps numeric page query parameters. JavaScript rendering, authenticated content, other subdomains and unlisted URLs are outside its scope. HTML responses are limited to 1.5 MB, sitemaps to 12 MB and 150 files.

**Backlink discovery** accepts pasted referring URLs without credentials. GA4 referrers can include redirects or apps. Bing reads inbound links for up to five linked target URLs from the first page. DataForSEO requests up to 100 referring domains. Verify the oldest unchecked candidates eight at a time. A verified result means the sampled static HTML contained an HTTPS link to the selected domain. The queue holds 500 candidates per site. Remove old entries to free space.

**Agents** still runs its quick sample separately. It includes saved crawl counts, backlink results and relevant Google summaries. It does not trigger external paid integrations. GPT-6 Luna requires its own explicit opt-in for each report.

## Google

Use a Google Cloud web application OAuth client. Add the following redirect URI and configure GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in the Vercel project, then redeploy.

`https://seo-agent-v2-silk.vercel.app/api/connections/google/callback`

| Source | Setup |
|---|---|
| Search Console and Analytics | Enable Search Console API, Google Analytics Admin API and Google Analytics Data API. Authorize the account and select each property. |
| Business Profile | Request Business Profile API access. Enable Account Management, Business Information, Business Profile Performance and Google My Business API for reviews. Select a managed location. Use Change property to review another location. |
| Merchant Center | Enable Merchant API and complete developer registration for the Cloud project. Authorize an account with Merchant Center access. The check samples 100 products and reads local inventory for the first three. |

Business Profile and Merchant Center use the management scopes Google provides. The connectors only issue reads. Check again refreshes the stored summary. A provider may restrict some metrics even if listing access works.

## Other providers

Save the following values in each site's Connections panel. Only run a paid request if you accept the provider's charges.

| Provider | Values and permissions |
|---|---|
| Bing Webmaster Tools | API key for the verified HTTPS site, including the correct www variant |
| IndexNow | An 8–128 character IndexNow key and a publicly hosted matching key file at the root of the managed domain. Only explicitly submitted changed URLs are sent. |
| DataForSEO | API login and password, location code and language code. Enable the relevant products, including Backlinks. The paid map operation sends nine live tasks. Enter a keyword, latitude and longitude separated by vertical bars. |
| Magnific | Magnific API key with Mystic access and brand style instructions. The prompt includes saved brand colours. Copy the task ID and check status manually to retrieve the generated URL. |
| WordPress and WooCommerce | Public REST and Store APIs on the selected domain. No password required. |
| Shopify | Admin API token with read_content and read_products and the shop slug before .myshopify.com |
| Webflow | Site ID and token with pages:read and ecommerce:read |
| Perplexity | API key with Agent API access. The app compares citation URLs against the selected domain. |
| SocialPilot | MCP API key. List supported read tools first. Enter the exact tool name, a vertical bar and JSON arguments following its schema. Availability depends on the workspace and tools exposed by SocialPilot. |
| Meta | Facebook Page ID and Page access token with page engagement read access |
| LinkedIn | Organization ID, supported YYYYMM API version and access token with organization and share statistics access |

CMS checks read up to 30 records at a time. There are no CMS writes. The draft planner stores review dates locally to the site and never sends posts. Image generation, paid queries and IndexNow submissions require explicit owner confirmation. No scheduler, webhook, token purchase or background billing job is installed.
