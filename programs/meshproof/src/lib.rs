//! MeshProof: on-chain registry of 3D-print design offers and print licences
//! (Solana Devnet).
//!
//! An `Offer` is an immutable record signed by its issuer. It pins the raw
//! file hash, the geometry fingerprint, the licence terms and a fixed price.
//! A new version of a design is a new offer; there is no update instruction.
//!
//! A `License` is one permission per offer and holder. It becomes active
//! either by payment in Devnet USDC or by a manual grant signed by the issuer,
//! and it records which of the two happened.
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

    /// The holder opens a pending order for one offer. This creates the
    /// licence account and its USDC deposit account, which only this program
    /// can move. Anyone may then fund that account.
    pub fn open_order(ctx: Context<OpenOrder>) -> Result<()> {
        let offer = &ctx.accounts.offer;
        let holder = ctx.accounts.holder.key();
        require_keys_neq!(holder, offer.issuer, ErrorCode::HolderIsIssuer);
        require_keys_neq!(holder, offer.beneficiary, ErrorCode::HolderIsIssuer);

        token::create_associated_account(
            &ctx.accounts.holder,
            &ctx.accounts.order_token,
            &ctx.accounts.license.to_account_info(),
            &ctx.accounts.mint,
            &ctx.accounts.system_program,
            &ctx.accounts.token_program,
            &ctx.accounts.associated_token_program,
        )?;

        let license = &mut ctx.accounts.license;
        license.layout_version = LICENSE_LAYOUT_VERSION;
        license.bump = ctx.bumps.license;
        license.offer = offer.key();
        license.holder = holder;
        license.status = LicenseStatus::Pending;
        license.origin = LicenseOrigin::Unset;
        license.opened_slot = Clock::get()?.slot;
        license.activated_slot = 0;
        license.paid_amount = 0;
        Ok(())
    }

    /// Anyone may settle a pending order once its deposit covers the price.
    /// Exactly the price moves to the beneficiary and the licence becomes
    /// active in the same transaction. Any excess stays recoverable.
    pub fn settle(ctx: Context<Settle>) -> Result<()> {
        require!(
            ctx.accounts.license.status == LicenseStatus::Pending,
            ErrorCode::LicenseAlreadyActive
        );

        let price = ctx.accounts.offer.price;
        let license_key = ctx.accounts.license.key();
        let deposited =
            token::balance(&ctx.accounts.order_token, &ctx.accounts.mint.key(), &license_key)?;
        require!(deposited >= price, ErrorCode::InsufficientDeposit);

        token::create_associated_account(
            &ctx.accounts.payer,
            &ctx.accounts.beneficiary_token,
            &ctx.accounts.beneficiary,
            &ctx.accounts.mint,
            &ctx.accounts.system_program,
            &ctx.accounts.token_program,
            &ctx.accounts.associated_token_program,
        )?;

        let offer_key = ctx.accounts.offer.key();
        let holder = ctx.accounts.license.holder;
        let bump = [ctx.accounts.license.bump];
        let seeds: &[&[u8]] = &[LICENSE_SEED, offer_key.as_ref(), holder.as_ref(), &bump];
        token::transfer(
            &ctx.accounts.order_token,
            &ctx.accounts.mint,
            &ctx.accounts.beneficiary_token,
            &ctx.accounts.license.to_account_info(),
            &ctx.accounts.token_program,
            price,
            Some(seeds),
        )?;

        let license = &mut ctx.accounts.license;
        license.status = LicenseStatus::Active;
        license.origin = LicenseOrigin::Paid;
        license.activated_slot = Clock::get()?.slot;
        license.paid_amount = price;
        Ok(())
    }

    /// The holder takes back whatever sits in the order's deposit account:
    /// an unsettled deposit, an excess, or a late deposit after activation.
    /// The destination is always the holder's own USDC account.
    pub fn recover(ctx: Context<Recover>) -> Result<()> {
        let license_key = ctx.accounts.license.key();
        let amount =
            token::balance(&ctx.accounts.order_token, &ctx.accounts.mint.key(), &license_key)?;
        require!(amount > 0, ErrorCode::NothingToRecover);

        token::create_associated_account(
            &ctx.accounts.holder,
            &ctx.accounts.holder_token,
            &ctx.accounts.holder,
            &ctx.accounts.mint,
            &ctx.accounts.system_program,
            &ctx.accounts.token_program,
            &ctx.accounts.associated_token_program,
        )?;

        let offer_key = ctx.accounts.offer.key();
        let holder = ctx.accounts.holder.key();
        let bump = [ctx.accounts.license.bump];
        let seeds: &[&[u8]] = &[LICENSE_SEED, offer_key.as_ref(), holder.as_ref(), &bump];
        token::transfer(
            &ctx.accounts.order_token,
            &ctx.accounts.mint,
            &ctx.accounts.holder_token,
            &ctx.accounts.license.to_account_info(),
            &ctx.accounts.token_program,
            amount,
            Some(seeds),
        )
    }

    /// Atomic purchase from the holder's own USDC: the price moves from the
    /// holder to the beneficiary and the licence becomes active together.
    pub fn purchase(ctx: Context<Purchase>) -> Result<()> {
        let offer = &ctx.accounts.offer;
        let holder = ctx.accounts.holder.key();
        require_keys_neq!(holder, offer.issuer, ErrorCode::HolderIsIssuer);
        require_keys_neq!(holder, offer.beneficiary, ErrorCode::HolderIsIssuer);

        let price = offer.price;
        let offer_key = offer.key();
        let slot = Clock::get()?.slot;

        {
            let license = &mut ctx.accounts.license;
            if license.layout_version == 0 {
                license.layout_version = LICENSE_LAYOUT_VERSION;
                license.bump = ctx.bumps.license;
                license.offer = offer_key;
                license.holder = holder;
                license.opened_slot = slot;
            } else {
                require!(
                    license.status == LicenseStatus::Pending,
                    ErrorCode::LicenseAlreadyActive
                );
            }
        }

        let available =
            token::balance(&ctx.accounts.holder_token, &ctx.accounts.mint.key(), &holder)?;
        require!(available >= price, ErrorCode::InsufficientFunds);

        token::create_associated_account(
            &ctx.accounts.holder,
            &ctx.accounts.beneficiary_token,
            &ctx.accounts.beneficiary,
            &ctx.accounts.mint,
            &ctx.accounts.system_program,
            &ctx.accounts.token_program,
            &ctx.accounts.associated_token_program,
        )?;
        token::transfer(
            &ctx.accounts.holder_token,
            &ctx.accounts.mint,
            &ctx.accounts.beneficiary_token,
            &ctx.accounts.holder,
            &ctx.accounts.token_program,
            price,
            None,
        )?;

        let license = &mut ctx.accounts.license;
        license.status = LicenseStatus::Active;
        license.origin = LicenseOrigin::Paid;
        license.activated_slot = slot;
        license.paid_amount = price;
        Ok(())
    }

    /// The offer's issuer grants a licence without charge. It never replaces
    /// an active licence, and it is refused while a pending order holds funds,
    /// so a deposit cannot be hidden behind a manual grant.
    pub fn grant_manual(ctx: Context<GrantManual>) -> Result<()> {
        let offer_key = ctx.accounts.offer.key();
        let holder = ctx.accounts.holder.key();
        require_keys_neq!(holder, ctx.accounts.issuer.key(), ErrorCode::HolderIsIssuer);

        let slot = Clock::get()?.slot;
        let license_key = ctx.accounts.license.key();
        let license = &mut ctx.accounts.license;

        if license.layout_version == 0 {
            license.layout_version = LICENSE_LAYOUT_VERSION;
            license.bump = ctx.bumps.license;
            license.offer = offer_key;
            license.holder = holder;
            license.opened_slot = slot;
        } else {
            require!(
                license.status == LicenseStatus::Pending,
                ErrorCode::LicenseAlreadyActive
            );
            // The deposit account exists once an order was opened.
            if *ctx.accounts.order_token.owner == TOKEN_PROGRAM_ID {
                let deposited =
                    token::balance(&ctx.accounts.order_token, &USDC_DEVNET_MINT, &license_key)?;
                require!(deposited == 0, ErrorCode::OrderIsFunded);
            }
        }

        license.status = LicenseStatus::Active;
        license.origin = LicenseOrigin::Manual;
        license.activated_slot = slot;
        license.paid_amount = 0;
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

#[derive(Accounts)]
pub struct OpenOrder<'info> {
    #[account(mut)]
    pub holder: Signer<'info>,
    #[account(
        seeds = [OFFER_SEED, offer.issuer.as_ref(), offer.offer_id.as_bytes()],
        bump = offer.bump
    )]
    pub offer: Box<Account<'info, Offer>>,
    #[account(
        init,
        payer = holder,
        space = 8 + License::INIT_SPACE,
        seeds = [LICENSE_SEED, offer.key().as_ref(), holder.key().as_ref()],
        bump
    )]
    pub license: Box<Account<'info, License>>,
    /// CHECK: must be the licence's canonical associated token account. It is
    /// created here by the Associated Token program, owned by the licence PDA.
    #[account(
        mut,
        address = token::associated_address(&license.key(), &USDC_DEVNET_MINT) @ ErrorCode::InvalidTokenAccount
    )]
    pub order_token: UncheckedAccount<'info>,
    /// CHECK: fixed Devnet USDC mint, owned by the SPL Token program.
    #[account(address = USDC_DEVNET_MINT @ ErrorCode::InvalidMint, owner = TOKEN_PROGRAM_ID @ ErrorCode::InvalidMint)]
    pub mint: UncheckedAccount<'info>,
    /// CHECK: classic SPL Token program, checked by address.
    #[account(address = TOKEN_PROGRAM_ID @ ErrorCode::InvalidProgram)]
    pub token_program: UncheckedAccount<'info>,
    /// CHECK: Associated Token program, checked by address.
    #[account(address = ASSOCIATED_TOKEN_PROGRAM_ID @ ErrorCode::InvalidProgram)]
    pub associated_token_program: UncheckedAccount<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Settle<'info> {
    /// Pays fees and, if needed, the rent of the beneficiary's token account.
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(
        seeds = [OFFER_SEED, offer.issuer.as_ref(), offer.offer_id.as_bytes()],
        bump = offer.bump
    )]
    pub offer: Box<Account<'info, Offer>>,
    #[account(
        mut,
        seeds = [LICENSE_SEED, offer.key().as_ref(), license.holder.as_ref()],
        bump = license.bump,
        has_one = offer @ ErrorCode::OfferMismatch
    )]
    pub license: Box<Account<'info, License>>,
    /// CHECK: the licence's canonical associated token account; contents are
    /// validated before any transfer.
    #[account(
        mut,
        address = token::associated_address(&license.key(), &USDC_DEVNET_MINT) @ ErrorCode::InvalidTokenAccount
    )]
    pub order_token: UncheckedAccount<'info>,
    /// CHECK: must be the beneficiary fixed in the offer.
    #[account(address = offer.beneficiary @ ErrorCode::InvalidBeneficiary)]
    pub beneficiary: UncheckedAccount<'info>,
    /// CHECK: the beneficiary's canonical associated token account.
    #[account(
        mut,
        address = token::associated_address(&offer.beneficiary, &USDC_DEVNET_MINT) @ ErrorCode::InvalidBeneficiary
    )]
    pub beneficiary_token: UncheckedAccount<'info>,
    /// CHECK: fixed Devnet USDC mint, owned by the SPL Token program.
    #[account(address = USDC_DEVNET_MINT @ ErrorCode::InvalidMint, owner = TOKEN_PROGRAM_ID @ ErrorCode::InvalidMint)]
    pub mint: UncheckedAccount<'info>,
    /// CHECK: classic SPL Token program, checked by address.
    #[account(address = TOKEN_PROGRAM_ID @ ErrorCode::InvalidProgram)]
    pub token_program: UncheckedAccount<'info>,
    /// CHECK: Associated Token program, checked by address.
    #[account(address = ASSOCIATED_TOKEN_PROGRAM_ID @ ErrorCode::InvalidProgram)]
    pub associated_token_program: UncheckedAccount<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Recover<'info> {
    #[account(mut)]
    pub holder: Signer<'info>,
    #[account(
        seeds = [OFFER_SEED, offer.issuer.as_ref(), offer.offer_id.as_bytes()],
        bump = offer.bump
    )]
    pub offer: Box<Account<'info, Offer>>,
    #[account(
        seeds = [LICENSE_SEED, offer.key().as_ref(), holder.key().as_ref()],
        bump = license.bump,
        has_one = offer @ ErrorCode::OfferMismatch,
        has_one = holder @ ErrorCode::NotHolder
    )]
    pub license: Box<Account<'info, License>>,
    /// CHECK: the licence's canonical associated token account; contents are
    /// validated before any transfer.
    #[account(
        mut,
        address = token::associated_address(&license.key(), &USDC_DEVNET_MINT) @ ErrorCode::InvalidTokenAccount
    )]
    pub order_token: UncheckedAccount<'info>,
    /// CHECK: the holder's canonical associated token account, the only
    /// destination a recovery can have.
    #[account(
        mut,
        address = token::associated_address(&holder.key(), &USDC_DEVNET_MINT) @ ErrorCode::InvalidTokenAccount
    )]
    pub holder_token: UncheckedAccount<'info>,
    /// CHECK: fixed Devnet USDC mint, owned by the SPL Token program.
    #[account(address = USDC_DEVNET_MINT @ ErrorCode::InvalidMint, owner = TOKEN_PROGRAM_ID @ ErrorCode::InvalidMint)]
    pub mint: UncheckedAccount<'info>,
    /// CHECK: classic SPL Token program, checked by address.
    #[account(address = TOKEN_PROGRAM_ID @ ErrorCode::InvalidProgram)]
    pub token_program: UncheckedAccount<'info>,
    /// CHECK: Associated Token program, checked by address.
    #[account(address = ASSOCIATED_TOKEN_PROGRAM_ID @ ErrorCode::InvalidProgram)]
    pub associated_token_program: UncheckedAccount<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Purchase<'info> {
    #[account(mut)]
    pub holder: Signer<'info>,
    #[account(
        seeds = [OFFER_SEED, offer.issuer.as_ref(), offer.offer_id.as_bytes()],
        bump = offer.bump
    )]
    pub offer: Box<Account<'info, Offer>>,
    #[account(
        init_if_needed,
        payer = holder,
        space = 8 + License::INIT_SPACE,
        seeds = [LICENSE_SEED, offer.key().as_ref(), holder.key().as_ref()],
        bump
    )]
    pub license: Box<Account<'info, License>>,
    /// CHECK: the holder's canonical associated token account; contents are
    /// validated before the transfer.
    #[account(
        mut,
        address = token::associated_address(&holder.key(), &USDC_DEVNET_MINT) @ ErrorCode::InvalidTokenAccount
    )]
    pub holder_token: UncheckedAccount<'info>,
    /// CHECK: must be the beneficiary fixed in the offer.
    #[account(address = offer.beneficiary @ ErrorCode::InvalidBeneficiary)]
    pub beneficiary: UncheckedAccount<'info>,
    /// CHECK: the beneficiary's canonical associated token account.
    #[account(
        mut,
        address = token::associated_address(&offer.beneficiary, &USDC_DEVNET_MINT) @ ErrorCode::InvalidBeneficiary
    )]
    pub beneficiary_token: UncheckedAccount<'info>,
    /// CHECK: fixed Devnet USDC mint, owned by the SPL Token program.
    #[account(address = USDC_DEVNET_MINT @ ErrorCode::InvalidMint, owner = TOKEN_PROGRAM_ID @ ErrorCode::InvalidMint)]
    pub mint: UncheckedAccount<'info>,
    /// CHECK: classic SPL Token program, checked by address.
    #[account(address = TOKEN_PROGRAM_ID @ ErrorCode::InvalidProgram)]
    pub token_program: UncheckedAccount<'info>,
    /// CHECK: Associated Token program, checked by address.
    #[account(address = ASSOCIATED_TOKEN_PROGRAM_ID @ ErrorCode::InvalidProgram)]
    pub associated_token_program: UncheckedAccount<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct GrantManual<'info> {
    #[account(mut)]
    pub issuer: Signer<'info>,
    #[account(
        seeds = [OFFER_SEED, issuer.key().as_ref(), offer.offer_id.as_bytes()],
        bump = offer.bump,
        has_one = issuer @ ErrorCode::NotIssuer
    )]
    pub offer: Box<Account<'info, Offer>>,
    /// CHECK: the wallet that receives the licence. It does not sign.
    pub holder: UncheckedAccount<'info>,
    #[account(
        init_if_needed,
        payer = issuer,
        space = 8 + License::INIT_SPACE,
        seeds = [LICENSE_SEED, offer.key().as_ref(), holder.key().as_ref()],
        bump
    )]
    pub license: Box<Account<'info, License>>,
    /// CHECK: the licence's canonical associated token account. It exists
    /// only if an order was opened; its balance is read when it does.
    #[account(
        address = token::associated_address(&license.key(), &USDC_DEVNET_MINT) @ ErrorCode::InvalidTokenAccount
    )]
    pub order_token: UncheckedAccount<'info>,
    pub system_program: Program<'info, System>,
}

fn is_valid_offer_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= MAX_OFFER_ID_LEN
        && id
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
}

/// Minimal, explicit calls into the classic SPL Token and Associated Token
/// programs. Every account passed here is address-checked by the caller.
pub mod token {
    use super::*;
    use anchor_lang::solana_program::{
        instruction::{AccountMeta, Instruction},
        program::{invoke, invoke_signed},
    };

    const TOKEN_ACCOUNT_LEN: usize = 165;
    const STATE_OFFSET: usize = 108;
    const STATE_INITIALIZED: u8 = 1;

    /// Canonical associated token account. The owner may be a program address.
    pub fn associated_address(owner: &Pubkey, mint: &Pubkey) -> Pubkey {
        Pubkey::find_program_address(
            &[owner.as_ref(), TOKEN_PROGRAM_ID.as_ref(), mint.as_ref()],
            &ASSOCIATED_TOKEN_PROGRAM_ID,
        )
        .0
    }

    /// Balance of a token account after checking that the SPL Token program
    /// owns it, that it is initialised and not frozen, and that its mint and
    /// its token owner are the expected ones.
    pub fn balance(account: &AccountInfo, mint: &Pubkey, owner: &Pubkey) -> Result<u64> {
        require_keys_eq!(*account.owner, TOKEN_PROGRAM_ID, ErrorCode::InvalidTokenAccount);
        let data = account.try_borrow_data()?;
        require!(data.len() == TOKEN_ACCOUNT_LEN, ErrorCode::InvalidTokenAccount);
        require!(data[STATE_OFFSET] == STATE_INITIALIZED, ErrorCode::InvalidTokenAccount);
        require!(data[0..32] == mint.to_bytes(), ErrorCode::InvalidTokenAccount);
        require!(data[32..64] == owner.to_bytes(), ErrorCode::InvalidTokenAccount);
        let mut amount = [0u8; 8];
        amount.copy_from_slice(&data[64..72]);
        Ok(u64::from_le_bytes(amount))
    }

    /// Associated Token `CreateIdempotent`: creates the account if missing.
    pub fn create_associated_account<'info>(
        payer: &AccountInfo<'info>,
        account: &AccountInfo<'info>,
        owner: &AccountInfo<'info>,
        mint: &AccountInfo<'info>,
        system_program: &AccountInfo<'info>,
        token_program: &AccountInfo<'info>,
        associated_token_program: &AccountInfo<'info>,
    ) -> Result<()> {
        let instruction = Instruction {
            program_id: ASSOCIATED_TOKEN_PROGRAM_ID,
            accounts: vec![
                AccountMeta::new(payer.key(), true),
                AccountMeta::new(account.key(), false),
                AccountMeta::new_readonly(owner.key(), false),
                AccountMeta::new_readonly(mint.key(), false),
                AccountMeta::new_readonly(system_program.key(), false),
                AccountMeta::new_readonly(token_program.key(), false),
            ],
            data: vec![1],
        };
        invoke(
            &instruction,
            &[
                payer.clone(),
                account.clone(),
                owner.clone(),
                mint.clone(),
                system_program.clone(),
                token_program.clone(),
                associated_token_program.clone(),
            ],
        )?;
        Ok(())
    }

    /// SPL Token `TransferChecked` with the fixed USDC decimals.
    pub fn transfer<'info>(
        source: &AccountInfo<'info>,
        mint: &AccountInfo<'info>,
        destination: &AccountInfo<'info>,
        authority: &AccountInfo<'info>,
        token_program: &AccountInfo<'info>,
        amount: u64,
        authority_seeds: Option<&[&[u8]]>,
    ) -> Result<()> {
        let mut data = Vec::with_capacity(10);
        data.push(12);
        data.extend_from_slice(&amount.to_le_bytes());
        data.push(USDC_DECIMALS);
        let instruction = Instruction {
            program_id: TOKEN_PROGRAM_ID,
            accounts: vec![
                AccountMeta::new(source.key(), false),
                AccountMeta::new_readonly(mint.key(), false),
                AccountMeta::new(destination.key(), false),
                AccountMeta::new_readonly(authority.key(), true),
            ],
            data,
        };
        let infos = [
            source.clone(),
            mint.clone(),
            destination.clone(),
            authority.clone(),
            token_program.clone(),
        ];
        match authority_seeds {
            Some(seeds) => invoke_signed(&instruction, &infos, &[seeds])?,
            None => invoke(&instruction, &infos)?,
        }
        Ok(())
    }
}

pub mod constants {
    use super::*;

    #[constant]
    pub const OFFER_SEED: &[u8] = b"offer";

    #[constant]
    pub const LICENSE_SEED: &[u8] = b"license";

    pub const MAX_OFFER_ID_LEN: usize = 32;

    #[constant]
    pub const OFFER_LAYOUT_VERSION: u8 = 1;

    #[constant]
    pub const LICENSE_LAYOUT_VERSION: u8 = 1;

    /// Version of the off-chain geometry fingerprint this program accepts.
    #[constant]
    pub const GEOMETRY_VERSION: u16 = 1;

    /// USDC on Solana Devnet, as published by Circle:
    /// https://developers.circle.com/stablecoins/usdc-contract-addresses
    #[constant]
    pub const USDC_DEVNET_MINT: Pubkey = pubkey!("4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU");

    pub const USDC_DECIMALS: u8 = 6;

    /// Classic SPL Token program. Token-2022 accounts are not accepted.
    pub const TOKEN_PROGRAM_ID: Pubkey = pubkey!("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");

    pub const ASSOCIATED_TOKEN_PROGRAM_ID: Pubkey =
        pubkey!("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");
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
        #[msg("The licence holder must be different from the offer's issuer")]
        HolderIsIssuer,
        #[msg("This licence is already active")]
        LicenseAlreadyActive,
        #[msg("The order's deposit does not cover the price yet")]
        InsufficientDeposit,
        #[msg("The holder's USDC balance does not cover the price")]
        InsufficientFunds,
        #[msg("There is nothing to recover from this order")]
        NothingToRecover,
        #[msg("This order holds funds; recover them before a manual grant")]
        OrderIsFunded,
        #[msg("Only the offer's issuer can do this")]
        NotIssuer,
        #[msg("Only the licence holder can do this")]
        NotHolder,
        #[msg("The licence does not belong to this offer")]
        OfferMismatch,
        #[msg("Unexpected token account")]
        InvalidTokenAccount,
        #[msg("Unexpected beneficiary account")]
        InvalidBeneficiary,
        #[msg("Unexpected mint: only Devnet USDC is accepted")]
        InvalidMint,
        #[msg("Unexpected program account")]
        InvalidProgram,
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

    /// One licence per offer and holder, at `["license", offer, holder]`.
    /// Byte offsets for `memcmp`: offer at 10, holder at 42, status at 74.
    /// While an order is open, this address also owns its USDC deposit account.
    #[account]
    #[derive(InitSpace)]
    pub struct License {
        pub layout_version: u8,
        pub bump: u8,
        pub offer: Pubkey,
        pub holder: Pubkey,
        pub status: LicenseStatus,
        pub origin: LicenseOrigin,
        pub opened_slot: u64,
        pub activated_slot: u64,
        /// Amount moved to the beneficiary at activation; zero for a manual grant.
        pub paid_amount: u64,
    }

    #[derive(AnchorSerialize, AnchorDeserialize, InitSpace, Clone, Copy, Debug, PartialEq, Eq)]
    pub enum LicenseStatus {
        Pending,
        Active,
    }

    #[derive(AnchorSerialize, AnchorDeserialize, InitSpace, Clone, Copy, Debug, PartialEq, Eq)]
    pub enum LicenseOrigin {
        Unset,
        Paid,
        Manual,
    }
}

use constants::*;
use error::ErrorCode;
use state::{License, LicenseOrigin, LicenseStatus, Offer};
