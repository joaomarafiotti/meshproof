# MeshProof + Licensing — progresso

Registro vivo do estado do projeto. Só entram aqui resultados **observados**
(comando/ação, data e resultado). Especificação: [SPECIFICATION.md](SPECIFICATION.md).

- **Prazo:** 29/11/2026 04h00 BRT (07h00 UTC) · meta interna 03h00 BRT
- **Modalidade de release:** indefinida (A, B ou Verify — depende da prova Pollar)
- **Program ID (Devnet, implantado):** `H8A2WFQTKEtX3oEd8FzctaVzAH9kSUDVfpHBy5cf2uhW`
- **URL pública:** —
- **Repositório público:** —

## Estado atual (28/11/2026, 17h56 BRT)

| Prova | Estado | Resumo |
|---|---|---|
| D1 — Rust/Devnet | **PASS** | Programa implantado na Devnet, `register_offer` finalizada, conta lida por dois clientes independentes |
| G1 — impressão geométrica | **PASS** (em Node; falta repetir no navegador/URL pública) | 32 testes; original, variantes e controle quase igual com hashes reais abaixo |
| Pollar / compra | Pendente — não iniciada (aguarda revisão do João) | — |

## D1 — Rust/Devnet

### Evidências na Devnet (28/11/2026, 17h53–17h56 BRT)

Cluster: Devnet, genesis `EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG`,
RPC `https://api.devnet.solana.com`.

| Evidência | Valor |
|---|---|
| Program ID | [`H8A2WFQTKEtX3oEd8FzctaVzAH9kSUDVfpHBy5cf2uhW`](https://explorer.solana.com/address/H8A2WFQTKEtX3oEd8FzctaVzAH9kSUDVfpHBy5cf2uhW?cluster=devnet) |
| Programa executável | Sim (`getAccountInfo`: `executable = true`; dono `BPFLoaderUpgradeab1e11111111111111111111111`) |
| ProgramData | `A3BqNcBajDQrZpchvFoHzqVLahqdKqj3sLeG5yvALBXP`, 128.048 bytes |
| Autoridade de upgrade | `D8xBRDh2su6tZgB6jSpeezW2boEyNRes4mBvBhmkWvA` (keypair de desenvolvimento) |
| Transação de deploy (slot 527353717) | [`2pekeVGE…B7WHQfT`](https://explorer.solana.com/tx/2pekeVGEaAWYLevCMEsiF9wTFsQy2gbg8GxjY3XnufdjWRgt1k5YL8fp13zBa7DizbQS5vGJ8QSxzJGmAB7WHQfT?cluster=devnet) |
| IDL publicada on-chain (metadata) | `FsBWqT9wL4u2tKrZjBCAJskrprTN7hhdbKuKoEZQ89dS` |
| Transação `register_offer` (slot 527353825, finalizada, sem erro) | [`3PeKaA1d…NQgFVC`](https://explorer.solana.com/tx/3PeKaA1dprRQrfB5HEe8hdEszib8oq13xch8VTFiaNWkWiq8pcUVjhcFvKQG52BmSktnGC9eieokbgMFTqNQgFVC?cluster=devnet) |
| Conta Offer (`offer_id = d1-smoke-1`) | [`HuysgJiABUSNM9fvNxQ7n5nMxUvwdjwmwmcaL3ZVmxqD`](https://explorer.solana.com/address/HuysgJiABUSNM9fvNxQ7n5nMxUvwdjwmwmcaL3ZVmxqD?cluster=devnet) |

Assinaturas completas:

- deploy: `2pekeVGEaAWYLevCMEsiF9wTFsQy2gbg8GxjY3XnufdjWRgt1k5YL8fp13zBa7DizbQS5vGJ8QSxzJGmAB7WHQfT`
- `register_offer`: `3PeKaA1dprRQrfB5HEe8hdEszib8oq13xch8VTFiaNWkWiq8pcUVjhcFvKQG52BmSktnGC9eieokbgMFTqNQgFVC`

Conta Offer decodificada por `scripts/d1-read-offer.mjs` (JSON-RPC puro, sem o
cliente Anchor, commitment `finalized`), 266 bytes, dona = programa:

| Campo | Valor lido na Devnet |
|---|---|
| issuer | `D8xBRDh2su6tZgB6jSpeezW2boEyNRes4mBvBhmkWvA` |
| raw_sha256 | `e36860e15c3284dbb8baf2718ec1f4618196658e896c2e1fd55423f34b542955` (igual a `bracket-original.stl`) |
| geometry_digest | `08f2dde002ef55437422f34ad1ccf44c12a85bb795b7645f07db109200aa9d8d` (igual ao vetor de referência) |
| geometry_version | 1 |
| terms_hash / terms_version | `34eb8f09…fb377cd6` / 1 (**texto provisório de teste, não é a licença final**) |
| price | 5.000.000 (5 USDC de teste, 6 decimais) |
| mint | `4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU` |
| beneficiary | `D8xBRDh2su6tZgB6jSpeezW2boEyNRes4mBvBhmkWvA` (igual ao emissor) |
| created_slot / created_at | 527353825 / 2026-11-28T20:53:51Z |

As 10 verificações do script passaram: programa executável, conta pertence ao
programa, discriminador, digests iguais aos da fixture, beneficiário igual ao
emissor, transação sem erro, assinada pelo emissor, toca a conta e chama o
programa. Segundo cliente: `solana confirm -v` mostrou `Status: Ok`,
`Program log: Instruction: RegisterOffer`, 8.276 unidades de computação; e
`solana account` mostrou o dono `H8A2…2uhW`.

Esta oferta `d1-smoke-1` é um dado de prova, emitido pela carteira de
desenvolvimento. Não é a oferta da demonstração.

Saldo da carteira de desenvolvimento: 2,5 SOL recebidos pelo faucet web (ação
do João); 1,836704731 SOL após deploy, IDL e registro.

### Feito e observado antes do deploy

- Programa Anchor próprio em `programs/meshproof/src/lib.rs` com a instrução
  `register_offer`, que cria a conta imutável `Offer` na PDA
  `["offer", emissor, offer_id]`.
- `anchor build`: sucesso. `target/deploy/meshproof.so` com 128.048 bytes,
  SHA-256 `c36f1b32b1a4e079b0cf45696c61df33a274a629eb458abca4802abc40ee27a4`.
  Custo de rent do programa segundo `solana rent`: 0,65113408 SOL.
- `cargo test`: 5 de 5 testes LiteSVM passaram (registro com os valores
  declarados; oferta não pode ser sobrescrita; dois emissores registram o mesmo
  arquivo em contas separadas; signatário não registra em nome de outro
  emissor; argumentos inválidos são recusados sem criar conta).
- Mint de USDC Devnet fixado no programa: `4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU`.
  Conferido na página da Circle e por `getAccountInfo` na Devnet (dono
  `TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA`, tipo mint, 6 decimais).
- Ensaio completo em **validador local** (não é evidência de Devnet):
  `scripts/d1-register-offer.ts` enviou a instrução com os digests reais da
  fixture e `scripts/d1-read-offer.mjs` leu a conta por JSON-RPC puro e passou
  nas 10 verificações (programa executável, dono da conta, discriminador,
  digests iguais aos da fixture, transação assinada pelo emissor).
- CLI configurada exclusivamente para Devnet
  (`https://api.devnet.solana.com`, genesis `EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG`).
  O script de registro confere o genesis hash antes de assinar e recusa outra rede.
- Keypair de desenvolvimento criado fora do repositório:
  `~/.config/solana/meshproof-devnet-keypair.json` (permissão 600, seed phrase
  nunca exibida). Endereço público: `D8xBRDh2su6tZgB6jSpeezW2boEyNRes4mBvBhmkWvA`.
- Keypair do programa em `target/deploy/meshproof-keypair.json` (ignorado pelo
  Git), com cópia em `~/.config/solana/meshproof-program-keypair.json`.

### Faucet (resolvido)

`solana airdrop` falhou 4 vezes. A chamada direta `requestAirdrop` devolveu:
`{"code": 410, "message": "The RPC faucet is closed on this cluster. Request test SOL at https://faucet.solana.com"}`.
Não é limite de taxa: o faucet por RPC está fechado. SOL de teste só pelo
faucet web. Nenhuma nova solicitação foi feita depois do envio do João.

## G1 — impressão geométrica

Algoritmo `meshproof-geometry-v1`, grade 100.000, em `app/src/geometry/`.
Convenções documentadas no cabeçalho de `fingerprint.ts`. Fixtures geradas por
`scripts/generate-fixtures.mjs` (peça original do projeto, 100 × 40 × 5 mm, dois
furos diferentes e um canto chanfrado). Vetores em `fixtures/vectors.json`.

Comandos: `node scripts/generate-fixtures.mjs`, `node scripts/g1-report.ts --write`,
`npm test` (32 de 32 passaram), `npm run typecheck` (sem erros).

| Arquivo | SHA-256 bruto | Digest geométrico | Resultado contra o original |
|---|---|---|---|
| `bracket-original.stl` (binário, 568 triângulos) | `e36860e1…4b542955` | `08f2dde0…00aa9d8d` | **exact-file** |
| `bracket-transformed.stl` (mm→polegada, translação, faces embaralhadas) | `3eb7e7e9…5b97dce1` | `08f2dde0…00aa9d8d` | **matching-geometry** |
| `bracket-reordered.stl` (faces invertidas, vértices girados, outro cabeçalho) | `7637960c…cf4ecb1d` | `08f2dde0…00aa9d8d` | **matching-geometry** |
| `bracket-original-ascii.stl` (ASCII equivalente) | `df113f42…9ad1851e` | `08f2dde0…00aa9d8d` | **matching-geometry** |
| `bracket-near-identical.stl` (furo menor deslocado 0,5 mm, mesma caixa envolvente) | `22ea54d0…13d5924c` | `1ae75aee…f57004eb` | **no-match** |
| `bracket-stretched.stl` (escala não uniforme, x +10%) | `a265a015…ba5848d8` | `71aaf3b1…4eaf7a56` | **no-match** |
| `bracket-remeshed.stl` (mesma peça, 64/48 segmentos por furo, 696 triângulos) | `9facfdae…b556a86f` | `d0d0a6b0…c75ddab9` | **no-match** (esperado no v1) |

Valores completos em `fixtures/vectors.json`.

Entradas inválidas testadas (erro tipado, sem travar): arquivo vazio, acima de
8 MiB, acima de 50.000 triângulos (binário e ASCII), binário truncado, binário
com bytes sobrando, zero triângulos, coordenada não finita (binário e ASCII),
sem extensão espacial, ASCII truncado, ASCII malformado, bytes que não são STL.
Binário com cabeçalho iniciado por "solid" é lido como binário.

### Limitações observadas

- **Fronteira de quantização.** A peça de demonstração foi modelada em grade de
  0,001 mm com 100 mm de comprimento, então cada coordenada cai no centro de uma
  célula e a impressão é estável. Em modelos com coordenadas arbitrárias isso
  não vale: em 8 modelos fora da grade (a peça esticada por fatores diferentes
  por eixo), submetidos à mesma conversão mm→polegada com translação,
  **7 coincidiram e 1 não**. O v1 pode dar "no match" falso para um arquivo
  transformado de terceiros.
- **Translação grande.** A peça de referência manteve a impressão deslocada em
  100, 1.000 e 10.000 unidades e perdeu em 100.000 (perda de precisão do
  float32 no próprio arquivo).
- **Remalhamento** muda a impressão (linha `bracket-remeshed.stl` acima).
- Rotação e espelhamento não são cobertos pelo v1; não foram testados.

### Medição de tempo

`bracket-original.stl` (568 triângulos), 20 execuções em Node v24.22.1 neste
Apple M3: mediana entre 0,16 e 0,86 ms nas três execuções do relatório. É
medição em Node, não no navegador; a meta de 2 s da especificação ainda precisa
ser medida no navegador.

## Toolchain instalado (28/11/2026)

| Ferramenta | Versão em uso | Caminho do binário |
|---|---|---|
| Solana/Agave CLI | solana-cli 4.1.2 (src:182084b8, client:Agave) | `~/.local/share/solana/install/active_release/bin/solana` |
| solana-keygen | 4.1.2 | mesmo diretório |
| cargo-build-sbf | 4.1.0 (platform-tools v1.57 em `~/.cache/solana`) | mesmo diretório |
| AVM | avm 1.2.2 | `~/.cargo/bin/avm` |
| Anchor CLI | anchor-cli 1.2.2 | `~/.cargo/bin/anchor` → `~/.avm/bin/avm` → `~/.avm/bin/anchor-1.2.2` |
| Rust do projeto | rustc 1.89.0 (via `rust-toolchain.toml`) | `~/.rustup/toolchains/1.89.0-aarch64-apple-darwin` |
| Rust padrão global | rustc 1.97.1 (inalterado) | `~/.cargo/bin/rustc` |

Fontes usadas:

- Agave: instalador oficial `https://release.anza.xyz/stable/install` (script lido antes de executar).
- AVM: `cargo install --git https://github.com/otter-sec/anchor --tag v1.2.2 avm --locked`.
  O repositório canônico do Anchor hoje é `otter-sec/anchor`: `coral-xyz/anchor`
  e `solana-foundation/anchor` redirecionam para ele (mesmo id 325891672), e o
  crates.io do `anchor-lang` aponta para lá. O crate `avm` do crates.io é outro
  projeto e não foi usado.
- Anchor CLI: `avm install 1.2.2` e `avm use 1.2.2`.

Versões fixadas no projeto: `Anchor.toml` (`anchor_version = "1.2.2"`,
`solana_version = "4.1.2"`), `rust-toolchain.toml` (1.89.0), `Cargo.lock`,
`package-lock.json` (`@anchor-lang/core` 1.2.2, TypeScript 7.0.2, Vitest 5.1.2).

### Ajustes de PATH

Feitos pelo instalador da Agave, uma linha em cada arquivo:

```
export PATH="/Users/<usuário>/.local/share/solana/install/active_release/bin:$PATH"
```

adicionada a `~/.zprofile` e a `~/.profile`. Nenhum outro arquivo de perfil foi
alterado. `anchor` e `avm` ficam em `~/.cargo/bin`, que já estava no PATH.
Terminais abertos antes da instalação precisam ser reabertos.

### Incompatibilidades e efeitos não pedidos

- **Anchor 1.2.2 trocou a versão ativa da Solana CLI.** O instalador oficial
  instalou o canal estável (4.4.2). Na primeira execução do `anchor`, o AVM
  baixou e ativou a 4.1.2, que é a versão associada ao Anchor 1.2.2. A 4.4.2
  continua em disco, inativa
  (`~/.local/share/solana/install/releases/stable-1def29ed…`).
- **Rust 1.97.1 × Anchor 1.2.2.** O starter do Anchor fixa Rust 1.89.0 por
  `rust-toolchain.toml`. O rustup baixou esse toolchain (522 MB) só para este
  projeto; o Rust padrão global não foi alterado.
- A Devnet reporta versão 4.5.0-beta.0; a CLI em uso é 4.1.2. O deploy e a
  transação funcionaram sem problema.
- `anchor deploy` está marcado como obsoleto no Anchor 1.2.2 (o aviso indica
  `anchor program deploy`). Funcionou; usar o comando novo nos próximos deploys.
- Espaço em disco usado: cerca de 413 MB (Solana), 35 MB (AVM), 522 MB
  (Rust 1.89.0) e 1,4 GB (platform-tools em `~/.cache/solana`).

## Critérios de aceite (seção 6)

| ID | Exercício | Estado | Evidência |
|---|---|---|---|
| D1 | Programa implantado e instrução executada | **Concluído** (28/11 17h56) | Ver seção D1 |
| G1 | Arquivo exato, variantes e controle quase igual | Parcial: passa em Node; falta URL pública | Ver seção G1 |
| G2 | Arquivo inválido, pesado e registros concorrentes | Parcial: erros de entrada testados; dois emissores testados em LiteSVM; falta a interface | — |
| L1 | Emissão manual | Pendente | — |
| P1 | Pagamento real no caminho escolhido | Pendente | — |
| P2 | Transação rejeitada ou saldo insuficiente | Pendente | — |
| P3 | Repetição e concorrência | Pendente | — |
| S1 | Contas trocadas ou não autorizadas | Pendente (só `register_offer` coberto) | — |
| U1 | Entrada pública, retorno e falha de rede | Pendente | — |
| R1 | Release reproduzível | Pendente | — |

## Bloqueios e riscos conhecidos

- SOL de Devnet só pelo faucet web (ação do João). Restam cerca de 1,84 SOL; cada
  novo deploy do programa maior pode exigir mais.
- Fragilidade do fingerprint v1 em modelos fora da grade (ver limitações do G1).
- Pollar: conta, app em Test mode, origens liberadas e chave publicável dependem do João.
- Carteira de navegador com duas contas (designer e gráfica) depende do João.
- Publicação: sem `gh` e sem chave SSH configurada; hospedagem HTTPS ainda não escolhida.

## Registro

| Data/hora (BRT) | Ação | Resultado |
|---|---|---|
| 28/11 17h14 | Inspeção do ambiente e preparação do workspace | Concluída |
| 28/11 17h22 | Commit local `31cf6f1` da preparação | Sem remote, sem push |
| 28/11 17h26 | Instalador oficial da Agave | solana-cli 4.4.2; PATH em `~/.zprofile` e `~/.profile` |
| 28/11 17h27 | `cargo install … avm` (tag v1.2.2) | avm 1.2.2 em 1 min 47 s |
| 28/11 17h29 | `avm install 1.2.2`, `avm use 1.2.2` | anchor-cli 1.2.2; Solana CLI ativa passou a 4.1.2 |
| 28/11 17h29 | Keypair de Devnet e `solana config set --url devnet` | Endereço `D8xBRDh2…mkWvA` |
| 28/11 17h29–17h37 | `solana airdrop` (4 tentativas) e `requestAirdrop` | Falhou: faucet por RPC fechado (410) |
| 28/11 17h31 | Fixtures geradas | 7 arquivos STL |
| 28/11 17h33 | `anchor build` | Sucesso, 128.048 bytes |
| 28/11 17h33 | `npm test`, `npm run typecheck` | 32 de 32; sem erros de tipo |
| 28/11 17h35 | `cargo test` (LiteSVM) | 5 de 5 |
| 28/11 17h36 | Ensaio dos scripts D1 em validador local | Registro e leitura independentes passaram |
| 28/11 17h53 | Saldo conferido por RPC da Devnet | 2,5 SOL (faucet web, enviado pelo João) |
| 28/11 17h54 | `anchor deploy --provider.cluster devnet` | Program ID `H8A2…2uhW`, slot 527353717, IDL publicada |
| 28/11 17h54 | `node scripts/d1-register-offer.ts d1-smoke-1` | Assinatura `3PeKaA1d…NQgFVC`, finalizada |
| 28/11 17h55 | `node scripts/d1-read-offer.mjs`, `solana confirm -v`, `solana account` | 10 de 10 verificações; valores iguais aos enviados |
