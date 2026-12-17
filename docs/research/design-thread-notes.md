# Design thread: research found before the split

The design thread stopped its own research when the work was split into four threads. It had only found leads, nothing read in full:

- The MCP spec has an authorization page for a 2026-07-28 version as well as 2025-11-25 (modelcontextprotocol.io/specification/2026-07-28/basic/authorization). Worth checking what changed, especially Client ID Metadata Documents vs Dynamic Client Registration.
- From the earlier design work (read in full): claude.ai custom connectors accept OAuth with DCR or CIMD, or no auth. Static request headers there are org-wide and in beta, so they can't tell learners apart. Claude Code uses its own CIMD and a loopback redirect (claude.com/docs/connectors/building/authentication.md).
- Cloudflare offers workers-oauth-provider (an OAuth provider for Workers) and McpAgent on Durable Objects for remote MCP (blog.cloudflare.com/building-ai-agents-with-mcp-authn-authz-and-durable-objects/). Not read yet.
- ts-fsrs 5.4.1: createEmptyCard, fsrs().next(card, now, Rating), and Rating.Again/Hard/Good/Easy. Needs Node 20+.
- mcp-handler 1.1.0 (Vercel): Next.js and Nuxt, Streamable HTTP and SSE. It needs @modelcontextprotocol/sdk 1.26.0 or later. Probably moot if the stack moves to Effect on Cloudflare.
