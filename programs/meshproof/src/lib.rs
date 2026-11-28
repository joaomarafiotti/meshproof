//! MeshProof: on-chain registry of 3D-print design offers (Solana Devnet).
//!
//! An `Offer` is an immutable record signed by its issuer. It pins the raw
//! file hash, the geometry fingerprint, the licence terms and a fixed price.
//! A new version of a design is a new offer; there is no update instruction.
//!
//! Registering an offer records what the issuer declared. It is not evidence
//! of intellectual-property ownership.

use anchor_lang::prelude::*;

declare_id!("H8A2WFQTKEtX3oEd8FzctaVzAH9kSUDVfpHBy5cf2uhW");

#[program]
pub mod meshproof {
    use super::*;

    /// Creates the immutable offer `["offer", issuer, offer_id]`.
    pub fn register_offer(ctx: Context<RegisterOffer>, args: RegisterOfferArgs) -> Result<()> {
        require!(is_valid_offer_id(&args.offer_id), ErrorCode::InvalidOfferId);
        require!(
            args.geometry_version == GEOMETRY_VERSION,
            ErrorCode::UnsupportedGeometryVersion
        );
        require!(args.terms_version > 0, ErrorCode::InvalidTermsVersion);
        require!(args.price > 0, ErrorCode::InvalidPrice);
        require!(args.raw_sha256 != [0u8; 32], ErrorCode::EmptyDigest);
        require!(args.geometry_digest != [0u8; 32], ErrorCode::EmptyDigest);
        require!(args.terms_hash != [0u8; 32], ErrorCode::EmptyDigest);

        let clock = Clock::get()?;
        let issuer = ctx.accounts.issuer.key();

        let offer = &mut ctx.accounts.offer;
        offer.layout_version = OFFER_LAYOUT_VERSION;
        offer.bump = ctx.bumps.offer;
        offer.issuer = issuer;
        offer.raw_sha256 = args.raw_sha256;
        offer.geometry_digest = args.geometry_digest;
        offer.geometry_version = args.geometry_version;
        offer.terms_hash = args.terms_hash;
        offer.terms_version = args.terms_version;
        offer.price = args.price;
        offer.mint = USDC_DEVNET_MINT;
        // MVP: the issuer is the financial beneficiary.
        offer.beneficiary = issuer;
        offer.created_slot = clock.slot;
        offer.created_at = clock.unix_timestamp;
        offer.offer_id = args.offer_id;

        Ok(())
    }
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug)]
pub struct RegisterOfferArgs {
    /// 1 to 32 characters from `a-z`, `0-9` and `-`.
    pub offer_id: String,
    /// SHA-256 of the original file bytes.
    pub raw_sha256: [u8; 32],
    /// Digest produced by the `meshproof-geometry-v1` fingerprint.
    pub geometry_digest: [u8; 32],
    pub geometry_version: u16,
    /// SHA-256 of the full licence terms text.
    pub terms_hash: [u8; 32],
    pub terms_version: u16,
    /// Price in the smallest unit of the mint (USDC has 6 decimals).
    pub price: u64,
}

#[derive(Accounts)]
#[instruction(args: RegisterOfferArgs)]
pub struct RegisterOffer<'info> {
    #[account(mut)]
    pub issuer: Signer<'info>,
    #[account(
        init,
        payer = issuer,
        space = 8 + Offer::INIT_SPACE,
        seeds = [OFFER_SEED, issuer.key().as_ref(), args.offer_id.as_bytes()],
        bump
    )]
    pub offer: Account<'info, Offer>,
    pub system_program: Program<'info, System>,
}

fn is_valid_offer_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= MAX_OFFER_ID_LEN
        && id
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
}

pub mod constants {
    use super::*;

    #[constant]
    pub const OFFER_SEED: &[u8] = b"offer";

    pub const MAX_OFFER_ID_LEN: usize = 32;

    #[constant]
    pub const OFFER_LAYOUT_VERSION: u8 = 1;

    /// Version of the off-chain geometry fingerprint this program accepts.
    #[constant]
    pub const GEOMETRY_VERSION: u16 = 1;

    /// USDC on Solana Devnet, as published by Circle:
    /// https://developers.circle.com/stablecoins/usdc-contract-addresses
    #[constant]
    pub const USDC_DEVNET_MINT: Pubkey = pubkey!("4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU");
}

pub mod error {
    use super::*;

    #[error_code]
    pub enum ErrorCode {
        #[msg("Offer id must be 1 to 32 characters from a-z, 0-9 and '-'")]
        InvalidOfferId,
        #[msg("Unsupported geometry fingerprint version")]
        UnsupportedGeometryVersion,
        #[msg("Terms version must be greater than zero")]
        InvalidTermsVersion,
        #[msg("Price must be greater than zero")]
        InvalidPrice,
        #[msg("Digests must not be all zeros")]
        EmptyDigest,
    }
}

pub mod state {
    use super::*;

    /// Immutable offer. Fixed-size fields come first so clients can filter
    /// with `memcmp`: issuer at byte 10, raw_sha256 at 42, geometry_digest at 74.
    #[account]
    #[derive(InitSpace)]
    pub struct Offer {
        pub layout_version: u8,
        pub bump: u8,
        pub issuer: Pubkey,
        pub raw_sha256: [u8; 32],
        pub geometry_digest: [u8; 32],
        pub geometry_version: u16,
        pub terms_hash: [u8; 32],
        pub terms_version: u16,
        pub price: u64,
        pub mint: Pubkey,
        pub beneficiary: Pubkey,
        pub created_slot: u64,
        pub created_at: i64,
        #[max_len(MAX_OFFER_ID_LEN)]
        pub offer_id: String,
    }
}

use constants::*;
use error::ErrorCode;
use state::Offer;
