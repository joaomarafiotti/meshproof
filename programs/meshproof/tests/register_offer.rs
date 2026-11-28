//! LiteSVM tests for `register_offer`. Run `anchor build` first: the tests load
//! the compiled program from `target/deploy/meshproof.so`.

use {
    anchor_lang::{
        prelude::Pubkey,
        solana_program::{instruction::Instruction, system_program},
        AccountDeserialize, InstructionData, ToAccountMetas,
    },
    litesvm::LiteSVM,
    meshproof::{
        constants::{GEOMETRY_VERSION, OFFER_SEED, USDC_DEVNET_MINT},
        state::Offer,
        RegisterOfferArgs,
    },
    solana_keypair::Keypair,
    solana_message::{Message, VersionedMessage},
    solana_signer::Signer,
    solana_transaction::versioned::VersionedTransaction,
};

const RAW_SHA256: [u8; 32] = [0x11; 32];
const GEOMETRY_DIGEST: [u8; 32] = [0x22; 32];
const TERMS_HASH: [u8; 32] = [0x33; 32];
const PRICE: u64 = 5_000_000;

fn setup() -> LiteSVM {
    let mut svm = LiteSVM::new();
    let bytes = include_bytes!(concat!(
        env!("CARGO_TARGET_TMPDIR"),
        "/../deploy/meshproof.so"
    ));
    svm.add_program(meshproof::id(), bytes).unwrap();
    svm
}

fn funded(svm: &mut LiteSVM) -> Keypair {
    let keypair = Keypair::new();
    svm.airdrop(&keypair.pubkey(), 1_000_000_000).unwrap();
    keypair
}

fn offer_address(issuer: &Pubkey, offer_id: &str) -> Pubkey {
    Pubkey::find_program_address(
        &[OFFER_SEED, issuer.as_ref(), offer_id.as_bytes()],
        &meshproof::id(),
    )
    .0
}

fn args(offer_id: &str) -> RegisterOfferArgs {
    RegisterOfferArgs {
        offer_id: offer_id.to_string(),
        raw_sha256: RAW_SHA256,
        geometry_digest: GEOMETRY_DIGEST,
        geometry_version: GEOMETRY_VERSION,
        terms_hash: TERMS_HASH,
        terms_version: 1,
        price: PRICE,
    }
}

/// Sends `register_offer` signed by `issuer`, writing to `offer`.
fn register(svm: &mut LiteSVM, issuer: &Keypair, offer: Pubkey, args: RegisterOfferArgs) -> bool {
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
    let blockhash = svm.latest_blockhash();
    let message = Message::new_with_blockhash(&[instruction], Some(&issuer.pubkey()), &blockhash);
    let tx = VersionedTransaction::try_new(VersionedMessage::Legacy(message), &[issuer]).unwrap();
    svm.send_transaction(tx).is_ok()
}

fn read_offer(svm: &LiteSVM, address: &Pubkey) -> Option<Offer> {
    let account = svm.get_account(address)?;
    if account.owner != meshproof::id() {
        return None;
    }
    let mut data: &[u8] = &account.data;
    Offer::try_deserialize(&mut data).ok()
}

#[test]
fn registers_an_offer_with_the_declared_values() {
    let mut svm = setup();
    let issuer = funded(&mut svm);
    let address = offer_address(&issuer.pubkey(), "bracket-v1");

    assert!(register(&mut svm, &issuer, address, args("bracket-v1")));

    let offer = read_offer(&svm, &address).expect("offer account exists");
    assert_eq!(offer.layout_version, 1);
    assert_eq!(offer.issuer, issuer.pubkey());
    assert_eq!(offer.offer_id, "bracket-v1");
    assert_eq!(offer.raw_sha256, RAW_SHA256);
    assert_eq!(offer.geometry_digest, GEOMETRY_DIGEST);
    assert_eq!(offer.geometry_version, GEOMETRY_VERSION);
    assert_eq!(offer.terms_hash, TERMS_HASH);
    assert_eq!(offer.terms_version, 1);
    assert_eq!(offer.price, PRICE);
    assert_eq!(offer.mint, USDC_DEVNET_MINT);
    assert_eq!(offer.beneficiary, issuer.pubkey());
}

#[test]
fn an_offer_cannot_be_overwritten() {
    let mut svm = setup();
    let issuer = funded(&mut svm);
    let address = offer_address(&issuer.pubkey(), "bracket-v1");
    assert!(register(&mut svm, &issuer, address, args("bracket-v1")));

    let mut changed = args("bracket-v1");
    changed.price = 1;
    changed.geometry_digest = [0x99; 32];
    assert!(!register(&mut svm, &issuer, address, changed));

    let offer = read_offer(&svm, &address).unwrap();
    assert_eq!(offer.price, PRICE);
    assert_eq!(offer.geometry_digest, GEOMETRY_DIGEST);
}

#[test]
fn two_issuers_can_register_the_same_file_separately() {
    let mut svm = setup();
    let first = funded(&mut svm);
    let second = funded(&mut svm);
    let first_address = offer_address(&first.pubkey(), "bracket-v1");
    let second_address = offer_address(&second.pubkey(), "bracket-v1");
    assert_ne!(first_address, second_address);

    assert!(register(&mut svm, &first, first_address, args("bracket-v1")));
    assert!(register(&mut svm, &second, second_address, args("bracket-v1")));

    assert_eq!(read_offer(&svm, &first_address).unwrap().issuer, first.pubkey());
    assert_eq!(read_offer(&svm, &second_address).unwrap().issuer, second.pubkey());
}

#[test]
fn a_signer_cannot_register_under_another_issuer() {
    let mut svm = setup();
    let attacker = funded(&mut svm);
    let victim = Keypair::new();
    let victim_address = offer_address(&victim.pubkey(), "bracket-v1");

    assert!(!register(&mut svm, &attacker, victim_address, args("bracket-v1")));
    assert!(read_offer(&svm, &victim_address).is_none());
}

#[test]
fn rejects_invalid_arguments() {
    let mut svm = setup();
    let issuer = funded(&mut svm);

    let mut zero_price = args("zero-price");
    zero_price.price = 0;
    let mut bad_version = args("bad-version");
    bad_version.geometry_version = GEOMETRY_VERSION + 1;
    let mut zero_terms_version = args("zero-terms");
    zero_terms_version.terms_version = 0;
    let mut empty_digest = args("empty-digest");
    empty_digest.geometry_digest = [0; 32];

    for bad in [
        zero_price,
        bad_version,
        zero_terms_version,
        empty_digest,
        args("Upper-Case"),
        args("has space"),
        args(""),
    ] {
        let address = offer_address(&issuer.pubkey(), &bad.offer_id);
        let label = bad.offer_id.clone();
        assert!(!register(&mut svm, &issuer, address, bad), "accepted: {label}");
        assert!(read_offer(&svm, &address).is_none(), "created: {label}");
    }
}
