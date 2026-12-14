# FN-DEMO01 local review kit

This branch combines the accepted FN-PR01 candidate with the independent FN-PR02 and FN-PR04 patch candidates for local review. Research Lead owns final integration and acceptance. Claude's PR03/PR05 work and the separate dependency major-upgrade candidate are not included.

| Candidate | Original commit |
| --- | --- |
| FN-PR01 nested validation | `23cbe92e995c19d869b81c5dea158ddff2700852` |
| FN-PR02 history pagination | `ab6fd9b77acadf4e0002edbbd011106b9c286a7e` |
| FN-PR04 same-major patches | `f120d4aa272658bdc9313e5d1d9ed98f5528c00d` |

Use Node.js 22.5 or newer. From the repository root:

```sh
npm ci
npm run build:all
node --import tsx demo/run.mjs --check-only
node --import tsx demo/run.mjs
```

The runner prints a read-only sample link at `http://127.0.0.1:8891`. It uses the real compiled frontend and server, the upstream sample's 23 people and 3 places, and a fresh SQLite file under the git-ignored `data/fn-demo01/` directory. Synthetic changes create 205 history entries and restore the sample's original person data before review. No real email is sent, Google sign-in and the development mailbox are disabled, and admin session tokens stay in process memory. Each run keeps its own database; it does not replace an existing tree.

Startup checks cover the sample share, app routes/assets, nested validation, pagination boundaries and traversal, unchanged state after rejected requests, and middleware behavior. `--check-only` stops its server after checking. The normal command keeps the loopback server running until interrupted. It does not deploy anything.

Reviewers can open the printed link and inspect the tree, relatives, list, events, timeline, statistics and map. Read-only sharing applies the product's usual privacy filtering. External sample photos and map tiles need Internet access.

While the demo is running, public HTTP checks can also be repeated with:

```sh
node demo/check.mjs
```

That command reads `data/fn-demo01/latest.json` and performs public checks only; it does not recover or persist an admin session. The full authenticated startup result is saved in `latest-checks.json`. Runtime evidence and the sample database are local artifacts, not files to commit or attach to a public PR. HTTP checks do not replace visual browser review.
