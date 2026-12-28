# WalletConnect (Reown AppKit), self-hosted

`wallet.js` loads this only when someone picks WalletConnect. Pinned: `@reown/appkit@1.8.24` and
`@reown/appkit-adapter-ethers@1.8.24` (16 Sep 2026), wallets only: no email or social logins, no swaps, on-ramp or analytics.

Rebuild (from an empty folder with `SOURCE-entry.js.txt` saved as `entry.js`):

```
npm i @reown/appkit@1.8.24 @reown/appkit-adapter-ethers@1.8.24 ethers@6.13.4 esbuild
npx esbuild entry.js --bundle --format=esm --splitting --minify --target=es2020 --outdir=out --entry-names=appkit --chunk-names=c-[hash] --legal-comments=none
```

Then copy `out/*.js` into a folder named after the version, so old pages never mix versions. The project id in `wallet.js`
is a public client id, limited to this site's domains in the WalletConnect dashboard.
