//! LiteSVM tests for orders, settlement, recovery, atomic purchase and manual
//! grants. Run `anchor build` first: the tests load `target/deploy/meshproof.so`.
//!
//! Token accounts are written directly in the SPL Token layout so the tests
//! need no token crate. Deposits use a real SPL Token `Transfer`.

use {
    anchor_lang::{
        prelude::Pubkey,
        solana_program::{
            instruction::{AccountMeta, Instruction},
            system_program,
        },
        AccountDeserialize, InstructionData, ToAccountMetas,
    },
    litesvm::LiteSVM,
    meshproof::{
        constants::{
            ASSOCIATED_TOKEN_PROGRAM_ID, GEOMETRY_VERSION, LICENSE_SEED, OFFER_SEED,
            TOKEN_PROGRAM_ID, USDC_DEVNET_MINT,
        },
        state::{License, LicenseOrigin, LicenseStatus},
        RegisterOfferArgs,
    },
    solana_account::Account,
    solana_keypair::Keypair,
    solana_message::{Message, VersionedMessage},
    solana_signer::Signer,
    solana_transaction::versioned::VersionedTransaction,
};

const PRICE: u64 = 5_000_000;
const OFFER_ID: &str = "bracket-v1";

// ------------------------------------------------------------------ fixtures

struct World {
    svm: LiteSVM,
    issuer: Keypair,
    holder: Keypair,
    offer: Pubkey,
}

fn world() -> World {
    let mut svm = LiteSVM::new();
    let bytes = include_bytes!(concat!(
        env!("CARGO_TARGET_TMPDIR"),
        "/../deploy/meshproof.so"
    ));
    svm.add_program(meshproof::id(), bytes).unwrap();
    install_mint(&mut svm, USDC_DEVNET_MINT);

    let issuer = funded(&mut svm);
    let holder = funded(&mut svm);
    let offer = register_offer(&mut svm, &issuer, OFFER_ID, PRICE);
    World { svm, issuer, holder, offer }
}

fn funded(svm: &mut LiteSVM) -> Keypair {
    let keypair = Keypair::new();
    svm.airdrop(&keypair.pubkey(), 10_000_000_000).unwrap();
    keypair
}

/// Writes an initialised 6-decimal mint in the SPL Token layout.
fn install_mint(svm: &mut LiteSVM, address: Pubkey) {
    let mut data = vec![0u8; 82];
    data[36..44].copy_from_slice(&1_000_000_000_000u64.to_le_bytes()); // supply
    data[44] = 6; // decimals
    data[45] = 1; // is_initialized
    svm.set_account(
        address,
        Account { lamports: 1_461_600, data, owner: TOKEN_PROGRAM_ID, executable: false, rent_epoch: 0 },
    )
    .unwrap();
}

fn ata(owner: &Pubkey) -> Pubkey {
    ata_for(owner, &USDC_DEVNET_MINT)
}

fn ata_for(owner: &Pubkey, mint: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(
        &[owner.as_ref(), TOKEN_PROGRAM_ID.as_ref(), mint.as_ref()],
        &ASSOCIATED_TOKEN_PROGRAM_ID,
    )
    .0
}

/// Gives `owner` an associated USDC account holding `amount`.
fn give_usdc(svm: &mut LiteSVM, owner: &Pubkey, amount: u64) -> Pubkey {
    let address = ata(owner);
    let mut data = vec![0u8; 165];
    data[0..32].copy_from_slice(USDC_DEVNET_MINT.as_ref());
    data[32..64].copy_from_slice(owner.as_ref());
    data[64..72].copy_from_slice(&amount.to_le_bytes());
    data[108] = 1; // initialised
    svm.set_account(
        address,
        Account { lamports: 2_039_280, data, owner: TOKEN_PROGRAM_ID, executable: false, rent_epoch: 0 },
    )
    .unwrap();
    address
}

/// Balance of a token account, or `None` when it does not exist.
fn usdc(svm: &LiteSVM, token_account: &Pubkey) -> Option<u64> {
    let account = svm.get_account(token_account)?;
    if account.owner != TOKEN_PROGRAM_ID || account.data.len() != 165 {
        return None;
    }
    Some(u64::from_le_bytes(account.data[64..72].try_into().unwrap()))
}

fn license_address(offer: &Pubkey, holder: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(
        &[LICENSE_SEED, offer.as_ref(), holder.as_ref()],
        &meshproof::id(),
    )
    .0
}

fn license(svm: &LiteSVM, offer: &Pubkey, holder: &Pubkey) -> Option<License> {
    let account = svm.get_account(&license_address(offer, holder))?;
    if account.owner != meshproof::id() {
        return None;
    }
    let mut data: &[u8] = &account.data;
    License::try_deserialize(&mut data).ok()
}

fn send(svm: &mut LiteSVM, instruction: Instruction, signer: &Keypair) -> bool {
    svm.expire_blockhash();
    let blockhash = svm.latest_blockhash();
    let message = Message::new_with_blockhash(&[instruction], Some(&signer.pubkey()), &blockhash);
    let tx = VersionedTransaction::try_new(VersionedMessage::Legacy(message), &[signer]).unwrap();
    svm.send_transaction(tx).is_ok()
}

// -------------------------------------------------------------- instructions

fn register_offer(svm: &mut LiteSVM, issuer: &Keypair, offer_id: &str, price: u64) -> Pubkey {
    let offer = Pubkey::find_program_address(
        &[OFFER_SEED, issuer.pubkey().as_ref(), offer_id.as_bytes()],
        &meshproof::id(),
    )
    .0;
    let args = RegisterOfferArgs {
        offer_id: offer_id.to_string(),
        raw_sha256: [0x11; 32],
        geometry_digest: [0x22; 32],
        geometry_version: GEOMETRY_VERSION,
        terms_hash: [0x33; 32],
        terms_version: 1,
        price,
    };
    let instruction = Instruction::new_with_bytes(
        meshproof::id(),
        &meshproof::instruction::RegisterOffer { args }.data(),
        meshproof::accounts::RegisterOffer {
            issuer: issuer.pubkey(),
            offer,
            system_program: system_program::ID,
        }
        .to_account_metas(None),
    );
    assert!(send(svm, instruction, issuer));
    offer
}

fn open_order(svm: &mut LiteSVM, offer: &Pubkey, holder: &Keypair) -> bool {
    let license = license_address(offer, &holder.pubkey());
    let instruction = Instruction::new_with_bytes(
        meshproof::id(),
        &meshproof::instruction::OpenOrder {}.data(),
        meshproof::accounts::OpenOrder {
            holder: holder.pubkey(),
            offer: *offer,
            license,
            order_token: ata(&license),
            mint: USDC_DEVNET_MINT,
            token_program: TOKEN_PROGRAM_ID,
            associated_token_program: ASSOCIATED_TOKEN_PROGRAM_ID,
            system_program: system_program::ID,
        }
        .to_account_metas(None),
    );
    send(svm, instruction, holder)
}

/// A deposit as an outside payer would make it: a plain SPL Token transfer
/// from the payer's USDC account into the order's deposit account.
fn deposit(svm: &mut LiteSVM, from: &Keypair, offer: &Pubkey, holder: &Pubkey, amount: u64) -> bool {
    let order_token = ata(&license_address(offer, holder));
    let mut data = vec![3u8];
    data.extend_from_slice(&amount.to_le_bytes());
    let instruction = Instruction {
        program_id: TOKEN_PROGRAM_ID,
        accounts: vec![
            AccountMeta::new(ata(&from.pubkey()), false),
            AccountMeta::new(order_token, false),
            AccountMeta::new_readonly(from.pubkey(), true),
        ],
        data,
    };
    send(svm, instruction, from)
}

struct SettleAccounts {
    offer: Pubkey,
    holder: Pubkey,
    beneficiary: Pubkey,
    beneficiary_token: Pubkey,
    mint: Pubkey,
}

fn settle_with(svm: &mut LiteSVM, payer: &Keypair, a: SettleAccounts) -> bool {
    let license = license_address(&a.offer, &a.holder);
    let instruction = Instruction::new_with_bytes(
        meshproof::id(),
        &meshproof::instruction::Settle {}.data(),
        meshproof::accounts::Settle {
            payer: payer.pubkey(),
            offer: a.offer,
            license,
            order_token: ata(&license),
            beneficiary: a.beneficiary,
            beneficiary_token: a.beneficiary_token,
            mint: a.mint,
            token_program: TOKEN_PROGRAM_ID,
            associated_token_program: ASSOCIATED_TOKEN_PROGRAM_ID,
            system_program: system_program::ID,
        }
        .to_account_metas(None),
    );
    send(svm, instruction, payer)
}

fn settle(w: &mut World, payer: &Keypair) -> bool {
    let accounts = SettleAccounts {
        offer: w.offer,
        holder: w.holder.pubkey(),
        beneficiary: w.issuer.pubkey(),
        beneficiary_token: ata(&w.issuer.pubkey()),
        mint: USDC_DEVNET_MINT,
    };
    settle_with(&mut w.svm, payer, accounts)
}

/// `signer` asks to recover the order that belongs to `holder`.
fn recover(svm: &mut LiteSVM, offer: &Pubkey, holder: &Pubkey, signer: &Keypair) -> bool {
    let license = license_address(offer, holder);
    let instruction = Instruction::new_with_bytes(
        meshproof::id(),
        &meshproof::instruction::Recover {}.data(),
        meshproof::accounts::Recover {
            holder: signer.pubkey(),
            offer: *offer,
            license,
            order_token: ata(&license),
            holder_token: ata(&signer.pubkey()),
            mint: USDC_DEVNET_MINT,
            token_program: TOKEN_PROGRAM_ID,
            associated_token_program: ASSOCIATED_TOKEN_PROGRAM_ID,
            system_program: system_program::ID,
        }
        .to_account_metas(None),
    );
    send(svm, instruction, signer)
}

fn purchase(svm: &mut LiteSVM, offer: &Pubkey, beneficiary: &Pubkey, holder: &Keypair) -> bool {
    let instruction = Instruction::new_with_bytes(
        meshproof::id(),
        &meshproof::instruction::Purchase {}.data(),
        meshproof::accounts::Purchase {
            holder: holder.pubkey(),
            offer: *offer,
            license: license_address(offer, &holder.pubkey()),
            holder_token: ata(&holder.pubkey()),
            beneficiary: *beneficiary,
            beneficiary_token: ata(beneficiary),
            mint: USDC_DEVNET_MINT,
            token_program: TOKEN_PROGRAM_ID,
            associated_token_program: ASSOCIATED_TOKEN_PROGRAM_ID,
            system_program: system_program::ID,
        }
        .to_account_metas(None),
    );
    send(svm, instruction, holder)
}

fn grant_manual(svm: &mut LiteSVM, offer: &Pubkey, holder: &Pubkey, issuer: &Keypair) -> bool {
    let license = license_address(offer, holder);
    let instruction = Instruction::new_with_bytes(
        meshproof::id(),
        &meshproof::instruction::GrantManual {}.data(),
        meshproof::accounts::GrantManual {
            issuer: issuer.pubkey(),
            offer: *offer,
            holder: *holder,
            license,
            order_token: ata(&license),
            system_program: system_program::ID,
        }
        .to_account_metas(None),
    );
    send(svm, instruction, issuer)
}

// --------------------------------------------------------------- path A tests

#[test]
fn order_is_opened_funded_by_a_transfer_and_settled_by_anyone() {
    let mut w = world();
    let holder = w.holder.pubkey();
    give_usdc(&mut w.svm, &holder, PRICE);

    assert!(open_order(&mut w.svm, &w.offer, &w.holder));
    let pending = license(&w.svm, &w.offer, &holder).unwrap();
    assert_eq!(pending.status, LicenseStatus::Pending);
    assert_eq!(pending.origin, LicenseOrigin::Unset);
    assert_eq!(pending.offer, w.offer);
    assert_eq!(pending.holder, holder);

    // The deposit account belongs to the licence address, not to the holder.
    let order_token = ata(&license_address(&w.offer, &holder));
    let account = w.svm.get_account(&order_token).unwrap();
    assert_eq!(&account.data[32..64], license_address(&w.offer, &holder).as_ref());
    assert_eq!(usdc(&w.svm, &order_token), Some(0));

    assert!(deposit(&mut w.svm, &w.holder, &w.offer, &holder, PRICE));
    assert_eq!(usdc(&w.svm, &order_token), Some(PRICE));

    let stranger = funded(&mut w.svm);
    assert!(settle(&mut w, &stranger));

    let active = license(&w.svm, &w.offer, &holder).unwrap();
    assert_eq!(active.status, LicenseStatus::Active);
    assert_eq!(active.origin, LicenseOrigin::Paid);
    assert_eq!(active.paid_amount, PRICE);
    assert!(active.activated_slot >= active.opened_slot);
    assert_eq!(usdc(&w.svm, &ata(&w.issuer.pubkey())), Some(PRICE));
    assert_eq!(usdc(&w.svm, &order_token), Some(0));
    assert_eq!(usdc(&w.svm, &ata(&holder)), Some(0));
}

#[test]
fn a_second_settlement_pays_nothing() {
    let mut w = world();
    let holder = w.holder.pubkey();
    give_usdc(&mut w.svm, &holder, 3 * PRICE);
    assert!(open_order(&mut w.svm, &w.offer, &w.holder));
    // Twice the price is deposited, as a duplicated payment would do.
    assert!(deposit(&mut w.svm, &w.holder, &w.offer, &holder, 2 * PRICE));

    let payer = funded(&mut w.svm);
    assert!(settle(&mut w, &payer));
    assert!(!settle(&mut w, &payer));

    let order_token = ata(&license_address(&w.offer, &holder));
    assert_eq!(usdc(&w.svm, &ata(&w.issuer.pubkey())), Some(PRICE));
    assert_eq!(usdc(&w.svm, &order_token), Some(PRICE));

    // The duplicate stays recoverable by the holder.
    assert!(recover(&mut w.svm, &w.offer, &holder, &w.holder));
    assert_eq!(usdc(&w.svm, &order_token), Some(0));
    assert_eq!(usdc(&w.svm, &ata(&holder)), Some(2 * PRICE));
}

#[test]
fn a_partial_deposit_does_not_activate_and_can_be_recovered() {
    let mut w = world();
    let holder = w.holder.pubkey();
    give_usdc(&mut w.svm, &holder, PRICE);
    assert!(open_order(&mut w.svm, &w.offer, &w.holder));
    assert!(deposit(&mut w.svm, &w.holder, &w.offer, &holder, PRICE - 1));

    let payer = funded(&mut w.svm);
    assert!(!settle(&mut w, &payer));
    assert_eq!(license(&w.svm, &w.offer, &holder).unwrap().status, LicenseStatus::Pending);
    assert_eq!(usdc(&w.svm, &ata(&w.issuer.pubkey())), None);

    assert!(recover(&mut w.svm, &w.offer, &holder, &w.holder));
    assert_eq!(usdc(&w.svm, &ata(&holder)), Some(PRICE));
    assert_eq!(usdc(&w.svm, &ata(&license_address(&w.offer, &holder))), Some(0));

    // Nothing left: neither a settlement nor another recovery does anything.
    assert!(!settle(&mut w, &payer));
    assert!(!recover(&mut w.svm, &w.offer, &holder, &w.holder));
    assert_eq!(license(&w.svm, &w.offer, &holder).unwrap().status, LicenseStatus::Pending);
}

#[test]
fn a_late_deposit_after_activation_is_recoverable() {
    let mut w = world();
    let holder = w.holder.pubkey();
    give_usdc(&mut w.svm, &holder, PRICE + 7);
    assert!(open_order(&mut w.svm, &w.offer, &w.holder));
    assert!(deposit(&mut w.svm, &w.holder, &w.offer, &holder, PRICE));
    let payer = funded(&mut w.svm);
    assert!(settle(&mut w, &payer));

    assert!(deposit(&mut w.svm, &w.holder, &w.offer, &holder, 7));
    assert!(recover(&mut w.svm, &w.offer, &holder, &w.holder));
    assert_eq!(usdc(&w.svm, &ata(&holder)), Some(7));
    assert_eq!(usdc(&w.svm, &ata(&w.issuer.pubkey())), Some(PRICE));
    assert_eq!(license(&w.svm, &w.offer, &holder).unwrap().status, LicenseStatus::Active);
}

#[test]
fn only_the_holder_can_recover() {
    let mut w = world();
    let holder = w.holder.pubkey();
    give_usdc(&mut w.svm, &holder, PRICE);
    assert!(open_order(&mut w.svm, &w.offer, &w.holder));
    assert!(deposit(&mut w.svm, &w.holder, &w.offer, &holder, PRICE - 1));

    let thief = funded(&mut w.svm);
    let issuer = w.issuer.insecure_clone();
    assert!(!recover(&mut w.svm, &w.offer, &holder, &thief));
    assert!(!recover(&mut w.svm, &w.offer, &holder, &issuer));
    assert_eq!(usdc(&w.svm, &ata(&license_address(&w.offer, &holder))), Some(PRICE - 1));
    assert_eq!(usdc(&w.svm, &ata(&thief.pubkey())), None);
}

#[test]
fn settlement_rejects_substituted_accounts() {
    let mut w = world();
    let holder = w.holder.pubkey();
    give_usdc(&mut w.svm, &holder, PRICE);
    assert!(open_order(&mut w.svm, &w.offer, &w.holder));
    assert!(deposit(&mut w.svm, &w.holder, &w.offer, &holder, PRICE));

    let attacker = funded(&mut w.svm);
    let attacker_token = give_usdc(&mut w.svm, &attacker.pubkey(), 0);
    let issuer = w.issuer.pubkey();
    let good = || SettleAccounts {
        offer: w.offer,
        holder,
        beneficiary: issuer,
        beneficiary_token: ata(&issuer),
        mint: USDC_DEVNET_MINT,
    };

    // Another recipient, with and without the matching token account.
    let a = SettleAccounts { beneficiary: attacker.pubkey(), beneficiary_token: attacker_token, ..good() };
    assert!(!settle_with(&mut w.svm, &attacker, a));
    let a = SettleAccounts { beneficiary_token: attacker_token, ..good() };
    assert!(!settle_with(&mut w.svm, &attacker, a));

    // Another mint.
    let fake_mint = Keypair::new().pubkey();
    install_mint(&mut w.svm, fake_mint);
    let a = SettleAccounts { mint: fake_mint, ..good() };
    assert!(!settle_with(&mut w.svm, &attacker, a));

    // A cheaper offer from the same issuer cannot settle this order.
    let issuer_keypair = w.issuer.insecure_clone();
    let cheap = register_offer(&mut w.svm, &issuer_keypair, "cheap", 1);
    let a = SettleAccounts { offer: cheap, ..good() };
    assert!(!settle_with(&mut w.svm, &attacker, a));

    // Another holder's (missing) licence cannot be activated with this deposit.
    let a = SettleAccounts { holder: attacker.pubkey(), ..good() };
    assert!(!settle_with(&mut w.svm, &attacker, a));

    assert_eq!(license(&w.svm, &w.offer, &holder).unwrap().status, LicenseStatus::Pending);
    assert_eq!(usdc(&w.svm, &ata(&license_address(&w.offer, &holder))), Some(PRICE));
    assert_eq!(usdc(&w.svm, &attacker_token), Some(0));
    assert!(license(&w.svm, &w.offer, &attacker.pubkey()).is_none());
}

#[test]
fn the_issuer_cannot_buy_its_own_offer() {
    let mut w = world();
    let issuer = w.issuer.insecure_clone();
    give_usdc(&mut w.svm, &issuer.pubkey(), PRICE);

    assert!(!open_order(&mut w.svm, &w.offer, &issuer));
    assert!(!purchase(&mut w.svm, &w.offer, &issuer.pubkey(), &issuer));
    assert!(license(&w.svm, &w.offer, &issuer.pubkey()).is_none());
    assert_eq!(usdc(&w.svm, &ata(&issuer.pubkey())), Some(PRICE));
}

// --------------------------------------------------------------- path B tests

#[test]
fn atomic_purchase_pays_and_activates_once() {
    let mut w = world();
    let holder = w.holder.pubkey();
    let issuer = w.issuer.pubkey();
    give_usdc(&mut w.svm, &holder, 2 * PRICE);

    assert!(purchase(&mut w.svm, &w.offer, &issuer, &w.holder));
    let active = license(&w.svm, &w.offer, &holder).unwrap();
    assert_eq!(active.status, LicenseStatus::Active);
    assert_eq!(active.origin, LicenseOrigin::Paid);
    assert_eq!(active.paid_amount, PRICE);
    assert_eq!(usdc(&w.svm, &ata(&issuer)), Some(PRICE));
    assert_eq!(usdc(&w.svm, &ata(&holder)), Some(PRICE));

    // A repeat fails before any debit.
    assert!(!purchase(&mut w.svm, &w.offer, &issuer, &w.holder));
    assert_eq!(usdc(&w.svm, &ata(&issuer)), Some(PRICE));
    assert_eq!(usdc(&w.svm, &ata(&holder)), Some(PRICE));
}

#[test]
fn atomic_purchase_without_funds_changes_nothing() {
    let mut w = world();
    let holder = w.holder.pubkey();
    let issuer = w.issuer.pubkey();
    give_usdc(&mut w.svm, &holder, PRICE - 1);

    assert!(!purchase(&mut w.svm, &w.offer, &issuer, &w.holder));
    assert!(license(&w.svm, &w.offer, &holder).is_none());
    assert_eq!(usdc(&w.svm, &ata(&holder)), Some(PRICE - 1));
    assert_eq!(usdc(&w.svm, &ata(&issuer)), None);

    // Paying somebody other than the offer's beneficiary is refused.
    give_usdc(&mut w.svm, &holder, PRICE);
    let other = Keypair::new().pubkey();
    assert!(!purchase(&mut w.svm, &w.offer, &other, &w.holder));
    assert_eq!(usdc(&w.svm, &ata(&holder)), Some(PRICE));
}

// ---------------------------------------------------------- manual grant tests

#[test]
fn the_issuer_grants_a_licence_without_charge() {
    let mut w = world();
    let holder = w.holder.pubkey();
    let issuer = w.issuer.insecure_clone();

    assert!(grant_manual(&mut w.svm, &w.offer, &holder, &issuer));
    let granted = license(&w.svm, &w.offer, &holder).unwrap();
    assert_eq!(granted.status, LicenseStatus::Active);
    assert_eq!(granted.origin, LicenseOrigin::Manual);
    assert_eq!(granted.paid_amount, 0);
    assert_eq!(granted.holder, holder);

    // A control address has no licence.
    let control = Keypair::new().pubkey();
    assert!(license(&w.svm, &w.offer, &control).is_none());

    // Granting twice, or to the issuer itself, is refused.
    assert!(!grant_manual(&mut w.svm, &w.offer, &holder, &issuer));
    assert!(!grant_manual(&mut w.svm, &w.offer, &issuer.pubkey(), &issuer));
}

#[test]
fn only_the_issuer_of_the_offer_can_grant() {
    let mut w = world();
    let holder = w.holder.pubkey();
    let impostor = funded(&mut w.svm);

    assert!(!grant_manual(&mut w.svm, &w.offer, &holder, &impostor));
    // The holder cannot grant to itself either.
    let holder_keypair = w.holder.insecure_clone();
    assert!(!grant_manual(&mut w.svm, &w.offer, &holder, &holder_keypair));
    assert!(license(&w.svm, &w.offer, &holder).is_none());
}

#[test]
fn a_manual_grant_never_replaces_a_paid_licence() {
    let mut w = world();
    let holder = w.holder.pubkey();
    let issuer = w.issuer.insecure_clone();
    give_usdc(&mut w.svm, &holder, PRICE);
    assert!(purchase(&mut w.svm, &w.offer, &issuer.pubkey(), &w.holder));

    assert!(!grant_manual(&mut w.svm, &w.offer, &holder, &issuer));
    let kept = license(&w.svm, &w.offer, &holder).unwrap();
    assert_eq!(kept.origin, LicenseOrigin::Paid);
    assert_eq!(kept.paid_amount, PRICE);
}

#[test]
fn a_manual_grant_cannot_hide_a_funded_order() {
    let mut w = world();
    let holder = w.holder.pubkey();
    let issuer = w.issuer.insecure_clone();
    give_usdc(&mut w.svm, &holder, PRICE);
    assert!(open_order(&mut w.svm, &w.offer, &w.holder));
    assert!(deposit(&mut w.svm, &w.holder, &w.offer, &holder, PRICE - 1));

    assert!(!grant_manual(&mut w.svm, &w.offer, &holder, &issuer));
    assert_eq!(license(&w.svm, &w.offer, &holder).unwrap().status, LicenseStatus::Pending);

    // Once the holder has taken the deposit back, the grant is allowed.
    assert!(recover(&mut w.svm, &w.offer, &holder, &w.holder));
    assert!(grant_manual(&mut w.svm, &w.offer, &holder, &issuer));
    let granted = license(&w.svm, &w.offer, &holder).unwrap();
    assert_eq!(granted.status, LicenseStatus::Active);
    assert_eq!(granted.origin, LicenseOrigin::Manual);
    assert_eq!(usdc(&w.svm, &ata(&holder)), Some(PRICE));
}
