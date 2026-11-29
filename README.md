# MeshProof

**Drop a 3D print file. Match it to a registered design and verify who can sell physical prints.**

A print shop receives an STL outside the designer's own platform. Before printing it for sale, the shop wants to know two things: does this file correspond to a registered design, and has its wallet been given permission to sell physical prints of it?

MeshProof answers both from on-chain data. A designer registers an immutable offer on Solana. The shop identifies the file in the browser, buys the license with test USDC through Pollar, and gets a public receipt anyone can check without a wallet.

**Demo video: [youtu.be/-iMffDecUfA](https://youtu.be/-iMffDecUfA)**

<a href="https://youtu.be/-iMffDecUfA"><img src="https://img.youtube.com/vi/-iMffDecUfA/maxresdefault.jpg" alt="Watch the MeshProof demo video on YouTube" width="640"></a>

**Live demo: [joaomarafiotti.github.io/meshproof](https://joaomarafiotti.github.io/meshproof/)** (no wallet needed to verify a file or open a receipt)

Built solo for the Dev3pack Global Hackathon 2026. **Everything runs on Solana Devnet with test assets.**

| | |
|---|---|
| ![Registered file](docs/screenshots/01-registered-file.png) | ![Re-exported copy](docs/screenshots/02-re-exported-copy.png) |
| **Registered file → Exact file.** The hashes are identical | **Re-exported copy → Matching geometry.** Every byte changed, the shape did not, so the design's license still applies |
| ![Look-alike](docs/screenshots/03-look-alike.png) | ![No license](docs/screenshots/04-no-license.png) |
| **Look-alike → No match.** One hole moved 0.5 mm: a different fingerprint, no license | **No license for this wallet.** The commercial license, its price and the payment through Pollar |
| ![Active license](docs/screenshots/05-active-license.png) | ![Public receipt](docs/screenshots/06-public-receipt.png) |
| **Active commercial license**, paid in test USDC through Pollar | **Public receipt**, read from the program with no wallet |

Screenshots are taken from the running app against Solana Devnet. The wallet shown bought the demo license during a manual test.

## Status

| | |
|---|---|
| Program (Solana Devnet) | [`H8A2WFQTKEtX3oEd8FzctaVzAH9kSUDVfpHBy5cf2uhW`](https://explorer.solana.com/address/H8A2WFQTKEtX3oEd8FzctaVzAH9kSUDVfpHBy5cf2uhW?cluster=devnet) |
| Demo offer | `mp01-bracket-v1`, 2 test USDC: [`43foaFjb82dWCtfL8PxBr8c5VZLfTVJDevB5daBbvCDi`](https://explorer.solana.com/address/43foaFjb82dWCtfL8PxBr8c5VZLfTVJDevB5daBbvCDi?cluster=devnet) |
| A real license to inspect | Holder [`AnSsFEfQ…WLgVep5i`](https://explorer.solana.com/address/AnSsFEfQJqCMZAbLyJYPnQ2NW84EgXz4FesaWLgVep5i?cluster=devnet), license account [`7yzA62ik…q8mzPJj`](https://explorer.solana.com/address/7yzA62ikgcY5XG71bzkuvVwsVdAzZEAuT3nJyq8mzPJj?cluster=devnet): active, paid 2 test USDC through Pollar. [Open its public receipt](https://joaomarafiotti.github.io/meshproof/#/license/43foaFjb82dWCtfL8PxBr8c5VZLfTVJDevB5daBbvCDi/AnSsFEfQJqCMZAbLyJYPnQ2NW84EgXz4FesaWLgVep5i) |
| Live demo | [https://joaomarafiotti.github.io/meshproof/](https://joaomarafiotti.github.io/meshproof/) (GitHub Pages, HTTPS) |
| Demo video | [https://youtu.be/-iMffDecUfA](https://youtu.be/-iMffDecUfA) (YouTube) |

## Try it

No wallet is needed for any of these. Each link opens the live app, which reads Solana Devnet.

| Open | What you should see |
|---|---|
| [Registered file](https://joaomarafiotti.github.io/meshproof/?sample=original) | **Exact file**: file hash and geometry fingerprint identical |
| [Re-exported copy](https://joaomarafiotti.github.io/meshproof/?sample=transformed) | **Matching geometry**: file hash changed, fingerprint matched |
| [Look-alike](https://joaomarafiotti.github.io/meshproof/?sample=look-alike) | **No match**: one mounting hole moved 0.5 mm |
| [Public receipt of a real purchase](https://joaomarafiotti.github.io/meshproof/#/license/43foaFjb82dWCtfL8PxBr8c5VZLfTVJDevB5daBbvCDi/AnSsFEfQJqCMZAbLyJYPnQ2NW84EgXz4FesaWLgVep5i) | **Active commercial license**, with its three transactions on Solana Explorer |

You can also drop your own STL: it is fingerprinted in the browser and never uploaded.

To buy the license yourself you need a Solana wallet extension set to Devnet, a little Devnet SOL ([faucet.solana.com](https://faucet.solana.com)) and 2 test USDC ([faucet.circle.com](https://faucet.circle.com)); then sign in with that wallet in the Pollar dialog. The purchase uses your own wallet: a session opened with email or Google has no wallet of yours and cannot buy in this demo.

## How it works

### 1. Identify the file, on the device

The STL is read in a Web Worker and never uploaded. Two values are computed:

- the **SHA-256** of the original bytes;
- a **geometry fingerprint** (`meshproof-geometry-v1`): vertex positions are centred on the bounding box, divided by the largest extent, quantised to a fixed integer grid, sorted inside each triangle and across triangles, serialised and hashed.

The app then reads offers from the program's accounts, exact hash first and fingerprint second, and shows one of **Exact file**, **Matching geometry**, **Multiple registrations** or **No match**. With several registrations the user chooses; MeshProof never picks an author.

Version 1 of the fingerprint covers re-saved copies, a different header, re-ordered triangles and vertices, translation and positive uniform scale, in the cases tested. See [Limitations](#limitations).

### 2. Buy the license

One license exists per offer and holder wallet. The purchase is three steps, each visible on-chain:

| Step | Who signs | What happens |
|---|---|---|
| Open order | The holder's wallet | The program creates the license account (pending) and a USDC deposit account that only the program can move |
| **Pay through Pollar** | The holder's wallet, in a transaction built and submitted by Pollar | `sendPayment` from the Pollar SDK transfers the price in Devnet USDC to the order's deposit account |
| Activate | Anyone | The program moves exactly the price to the issuer and activates the license in the same transaction |

Payment and activation are two transactions. Between them, the holder can continue or take the deposit back; a partial, duplicated or late deposit stays recoverable by the holder, always to the holder's own USDC account.

### 3. Verify, with no wallet

A receipt link shows the holder, the issuer, the design, the terms, how the license was obtained and the transactions involved, read from Devnet when the page opens. Another address can be checked on the same page and can give a different answer.

## Where Pollar is used

Exactly these two things, with `@pollar/core`, `@pollar/react` and `@pollar/solana-wallet-standard-adapter` **0.12.0** in Test mode:

1. **Sign-in**: Sign In With Solana with the user's own wallet.
2. **The payment**: `sendPayment({ chain: 'SOLANA', destination, amount, mint })`. Pollar builds the transfer, the wallet signs it, Pollar submits it. The destination is the license order address, which is owned by the MeshProof program.

The order and the activation are instructions of the MeshProof program. They are signed in the same wallet session (`signSolanaTransaction`) and sent through a public RPC node. Pollar does not custody the funds or decide who holds a license: the on-chain balance of the order is the only thing the program trusts.

Recorded end-to-end run on Devnet (offer `pollar-proof-1`, 1 test USDC):

| Step | Transaction |
|---|---|
| Open order | [`t5UtfxXw…3Pbie`](https://explorer.solana.com/tx/t5UtfxXwtPGQYXcWPaataEs6iwHVFEsEAh3yiJzBB57YdZ2VYgy4VTDwFcP1KkGuz4TpbfGfcEUq4pu33P3Pbie?cluster=devnet) |
| Payment through Pollar | [`2YhtHsAJ…X6vj9v`](https://explorer.solana.com/tx/2YhtHsAJ4HM5rURr8ogW7bc2rB4Y2HTxUfRKGLfW4qG7RVq61U8uCpRVGg8S1zUmvQwBmA7MZbN7YtrgRYX6vj9v?cluster=devnet) |
| Settle and activate | [`44YAb94a…2ixUy`](https://explorer.solana.com/tx/44YAb94a2dBxE7dGGBkgSG75uS3Em43wP1jc1x7PM57QnHrfmXXxJSZV9ng7yLJsRzhkLi42dno8mnucdrK2ixUy?cluster=devnet) |

The same flow through the product interface (demo offer `mp01-bracket-v1`, 2 test USDC):

| Step | Transaction |
|---|---|
| Open order | [`3rkmQDaN…wAQAdq`](https://explorer.solana.com/tx/3rkmQDaN3W1aRSoFXAizaKZgbzc31gvkgvFbhGHDpUfU9tA4bcmmEck5Rotv6ePeeW1JGU19aMZZnBqrCDwAQAdq?cluster=devnet) |
| Payment through Pollar | [`9tkV32MW…Jb9kH`](https://explorer.solana.com/tx/9tkV32MWhxFkqbkghqNz1nJdWR1WZ8abzUzSHDDXJPvucqq1qHy5nkd5a1gfFcHMuaioUyPncUK1o52qrDJb9kH?cluster=devnet) |
| Settle and activate | [`3RU2mr3D…vSkMSs2`](https://explorer.solana.com/tx/3RU2mr3D4wCPa85ZBzTzwNQWk1cuWxdtH7fXSAYzSieWZsrjbkWYBwpYTDnqF19JEXwvGpfBEKCmmD28WvSkMSs2?cluster=devnet) |

In the code: [`app/src/wallet/session.tsx`](app/src/wallet/session.tsx) wraps the Pollar provider (sign-in, `sendPayment`, `signSolanaTransaction`); [`app/src/chain/purchase.ts`](app/src/chain/purchase.ts) runs the three steps, resumes from the on-chain state and never repeats a payment; [`app/src/pollar-check/`](app/src/pollar-check/) is the internal page used for the first end-to-end proof.

In both payment transactions the fee payer is the same Pollar wallet, and the credit lands in the order's own deposit account. A receipt labels a deposit "paid through Pollar" only when its fee was paid by that wallet; any other deposit is shown as a plain deposit. The license card applies the same check before it shows "USDC payment via Pollar". The test USDC came from Circle's faucet, not from a Pollar ramp.

## The program

Rust with Anchor 1.2.2, in [`programs/meshproof/src/lib.rs`](programs/meshproof/src/lib.rs).

| Account | Address | Content |
|---|---|---|
| `Offer` | `["offer", issuer, offer_id]` | Immutable: issuer, file SHA-256, geometry digest and version, terms hash and version, price, mint, beneficiary |
| `License` | `["license", offer, holder]` | Status (pending or active), origin (paid or manual), slots, amount paid |

| Instruction | Signer | Effect |
|---|---|---|
| `register_offer` | Issuer | Creates the offer |
| `open_order` | Holder | Creates a pending license and its deposit account |
| `settle` | Anyone | Pays the issuer exactly the price and activates |
| `recover` | Holder | Returns the deposit account's balance to the holder |
| `purchase` | Holder | Atomic alternative: pays from the holder's own USDC and activates |
| `grant_manual` | Issuer | Activates without charge; never replaces a paid license and is refused while an order holds funds |

The mint is fixed to Circle's Devnet USDC (`4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU`) and the classic SPL Token program. An issuer cannot buy its own offer.

**Solana features used.** Program-derived addresses for offers and licenses; an associated token account owned by the license address as the order's escrow, which only the program can move; CPIs to the SPL Token and Associated Token programs written by hand to keep the binary small; settlement that anyone can trigger; `getProgramAccounts` with `memcmp` filters to find an offer by file hash or by fingerprint; program logs to rebuild the receipt timeline.

**Tests.** 18 tests on LiteSVM ([`programs/meshproof/tests/`](programs/meshproof/tests/)): registration rules and two issuers registering the same file separately; settlement by anyone, with a second settlement paying nothing; partial and late deposits staying recoverable, by the holder only; substituted accounts rejected; the issuer unable to buy its own offer; the atomic purchase; manual grants never replacing a paid license or hiding a funded order.

## Run it

Requirements: Node 24, and for the program Rust 1.89 (pinned by `rust-toolchain.toml`), Solana CLI 4.1.2 and Anchor 1.2.2.

```bash
npm install
cp .env.example app/.env.local      # then set VITE_POLLAR_PUBLISHABLE_KEY (a Pollar publishable key, Test mode)
npm run dev --workspace app         # http://localhost:5173
```

Without a Pollar key the app still identifies files and shows licenses and receipts; only sign-in and purchase are disabled. The origin you serve from must be allowed in the Pollar dashboard.

```bash
npm test                            # geometry, formatting and error-message tests (Vitest)
npm run typecheck
npm run build --workspace app       # static build in app/dist

anchor build                        # compiles the program
cargo test                          # 18 program tests on LiteSVM (need `anchor build` first)
```

**Deployment.** Every push to `main` is tested, built and published to GitHub Pages by [`.github/workflows/pages.yml`](.github/workflows/pages.yml). The Pollar publishable key comes from a repository secret, so it is not in the Git history; the workflow accepts only a Test mode key and publishes nothing when the key is missing.

## Example files

Every STL in [`fixtures/`](fixtures/) is an original part created for this project by [`scripts/generate-fixtures.mjs`](scripts/generate-fixtures.mjs): a 100 × 40 × 5 mm mounting bracket with two different holes and a chamfered corner, plus variants. Their hashes and fingerprints are in [`fixtures/vectors.json`](fixtures/vectors.json) and checked by the tests. The license text is [`app/public/terms/meshproof-print-license-v1.txt`](app/public/terms/meshproof-print-license-v1.txt); its SHA-256 is fixed in the demo offer and re-checked by the app.

## Limitations

- **A registration is a declaration by a wallet.** Geometric similarity and an earlier registration do not show intellectual-property ownership, and a wallet address is not a legal identity.
- **No enforcement.** MeshProof does not monitor sales, count prints or apply DRM, and the license text is a demonstration, not legal advice.
- **Fingerprint v1 is exact-geometry.** Rotation, mirroring, re-meshing and non-uniform scale produce a different fingerprint. Uniform scale is normalised away, so physical size is not part of the match; the preview shows dimensions in file units because STL stores no unit.
- **Quantisation boundaries.** A coordinate that falls near the edge of a grid cell can move to the neighbouring cell after a transformation. In a measurement with eight models placed off the grid, seven matched after an inch conversion and one did not. The demo part is modelled on a 0.001 mm grid, where this does not happen.
- **Input limits.** Up to 8 MiB and 50,000 triangles per file.
- **Fees.** Pollar pays the network fee of the payment. Opening the order and activating are paid by the holder in Devnet SOL.
- **Catalogue.** Two engineering test offers made by this project's own wallet while proving the deployment are left out of file identification; they remain on-chain.
- **Public RPC.** The app reads `api.devnet.solana.com`, which rate-limits each IP address. A refused read is retried automatically; if it still fails, the page says so and offers to try again, and nothing is shown as confirmed in the meantime.
- **Devnet only.** Assets have no monetary value. A settled payment is not refundable through the program.

## Built during the hackathon

All code in this repository was written during the hackathon weekend; the first commit is dated 28 November 2026 and there is no pre-existing code. The planning document in [`docs/SPECIFICATION.md`](docs/SPECIFICATION.md) (Portuguese) was prepared by the author before coding started. Third-party code is limited to the open-source dependencies pinned in `package-lock.json` and `Cargo.lock`. AI coding tools were used, as the event rules allow.

## Repository

```
programs/meshproof/   Anchor program and LiteSVM tests
app/                  React + TypeScript + Vite web app
app/src/geometry/     STL reader, fingerprint v1, Web Worker
app/src/chain/        Program client, purchase flow, error messages
app/src/pages/        Verifier (entry) and public receipt
app/src/components/   3D viewer, comparison strip, license card
fixtures/             Example STL files and reference vectors
scripts/              Fixture generator, offer registration, Devnet checks, screenshot helper
docs/                 Specification (Portuguese), progress log with evidence, screenshots
.github/workflows/    Tests, build and GitHub Pages deployment
```

## License

Code and example files: [MIT](LICENSE). The text in [`app/public/terms/`](app/public/terms/) is the demonstration print license that the on-chain offer refers to; it is not the license of this repository.
