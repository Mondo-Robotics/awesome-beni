# The Awesome Beni Awards

[Open the 2026 ballot](https://mondo-robotics.github.io/awesome-beni/awards/2026/)

This public trial uses fifteen example projects from Awesome Beni. Results are separate from official voting. Entries link to the original projects. Thumbnail images load from their original hosts. The Beni mascot comes from the repository. Font licenses are included in `public/fonts`.

## Development

Use Node 24 in this directory. Run `npm ci` and `npm test` to check the types, run the SQLite-backed Worker tests and build the site. Serve `dist` locally to preview it. OAuth sign-in requires the registered GitHub Pages URL.

The Awards workflow validates pull requests. On main it publishes only `dist` to GitHub Pages. A push to the public project never receives credentials for the personal Cloudflare account. The Worker has an independent deployment.

## Ballot API

The GitHub OAuth app uses one exact redirect URL, state and PKCE. Only a public identity is required. Access and refresh tokens are discarded after the identity check. The API saves a session hash for six hours, removes expired sessions during sign-in, and stores the numeric GitHub ID with each submitted ballot. The last accepted revision replaces the previous choices. Drafts stay in the browser. Only aggregate trial totals are available to signed-in participants who submitted a ballot.

To maintain the API with Wrangler, copy `worker/config.example.json` to the ignored `wrangler.jsonc` and insert the existing D1 ID. New installations need `worker/schema.sql` applied to the D1 binding before first use. Deploy with `wrangler deploy` and set `GITHUB_CLIENT_SECRET` as an encrypted Worker secret. Keep private settings outside Git. Set the GitHub app metadata in `app/config.ts` and align the API origin in `app/auth.ts` and `app/index.html` when using a different host.

The round guard only accepts trial ballots. Official voting needs a final shortlist, its own round ID, dates and a results-release policy. Update both the Worker and frontend together for a new round.
