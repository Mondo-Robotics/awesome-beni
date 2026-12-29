# The Awesome Beni Awards

[Open the 2026 ballot](https://mondo-robotics.github.io/awesome-beni/awards/2026/)

The official 2026 ballot features 28 nominations from 18 creators and teams in the [Awesome Beni catalog](https://github.com/Mondo-Robotics/awesome-beni/blob/9dd53c6cb65f59c04be7604d144769487a10f4d8/readme.md). The five shortlists contain 9, 2, 5, 8 and 4 projects. Headphones and Racing Wing enter Best Ear of the Year. The only official entry, MONDO Robotics’ Beni Christmas Set, joins four community projects in Best Dressed Beni. Independent projects can share an author. The six Bad Beni Shades designs share one spot. Select a creator to browse their work.

Each category has one round and one choice per voter. The highest vote count wins, with all tied projects sharing the award. If No Award wins or ties for first, the award stays vacant. Skips are excluded. A category with zero valid votes stays vacant.

Voting closes at **2027-01-01 12:00:00 UTC**, the end of December 31 [Anywhere on Earth](https://www.ieee802.org/16/aoe.html). This is 20:00 in Beijing. The Worker accepts only complete ballots received before that instant. Each GitHub account can resubmit until then. Only its last accepted revision counts. After the cutoff, voting is read-only.

The frontend and Worker both use `abas-2026-official`. Drafts, sign-in state and D1 ballots are scoped to the round. The server rejects out-of-round reads and writes and retains all three previous trials unchanged. No schema change is required.

Entries retain author credits and links to their original projects and images. The ballot serves WebP copies from `public/images`. The Beni mascot comes from the repository. Font licenses are included in `public/fonts`.

## Ballot images

The gallery uses thumbnails up to 480 px wide, animated covers up to 300 px and avatars up to 96 px. The detail dialog loads a preview up to 1200 px wide. Original videos stay on the author's host. When the page is idle, it warms only the next eligible award’s thumbnails and avatars. Browsers reporting data saver or a slow connection skip this step.

The build needs no image service or network access to the source media. To refresh the local copies after a catalog change, install the optional encoder with `npm install --no-save --package-lock=false sharp@0.35.4` and run `node scripts/prepare-images.mjs`. For offline regeneration, set `ABAS_SOURCE_CACHE` to a directory containing original files named by the SHA-256 hex digest of their source URL. Keep `app/images.json` and its referenced WebPs together, remove unreferenced files from `public/images`, then run `npm test`.

## Development

Use Node 24 in this directory. Run `npm ci` and `npm test` to check the types, run the SQLite-backed Worker tests and build the site. Serve `dist` locally to preview it. OAuth sign-in requires the registered GitHub Pages URL.

The Awards workflow validates pull requests. On main it publishes only `dist` to GitHub Pages. A push to the public project never receives credentials for the personal Cloudflare account. The Worker has an independent deployment.

## Ballot API

The GitHub OAuth app uses one exact redirect URL, state and PKCE. Only a public identity is required. Access and refresh tokens are discarded after the identity check. The API saves a session hash for six hours, removes expired sessions during sign-in, and stores the numeric GitHub ID with each submitted ballot. The last accepted revision replaces the previous choices. Drafts stay in the browser. Only aggregate vote totals are available to signed-in participants who submitted a ballot.

To maintain the API with Wrangler, copy `worker/config.example.json` to the ignored `wrangler.jsonc` and insert the existing D1 ID. New installations need `worker/schema.sql` applied to the D1 binding before first use. Deploy with `wrangler deploy` and set `GITHUB_CLIENT_SECRET` as an encrypted Worker secret. Keep private settings outside Git. Set the GitHub app metadata in `app/config.ts` and align the API origin in `app/auth.ts` and `app/index.html` when using a different host.

The Worker checks the round on all ballot reads and writes and enforces the deadline using its own clock. Update the Worker and frontend together for any future round.
