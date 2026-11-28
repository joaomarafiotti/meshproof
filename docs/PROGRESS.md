# MeshProof + Licensing — progresso

Registro vivo do estado do projeto. Só entram aqui resultados **observados**
(comando/ação, data e resultado). Especificação: [SPECIFICATION.md](SPECIFICATION.md).

- **Prazo:** 29/11/2026 04h00 BRT (07h00 UTC) · meta interna 03h00 BRT
- **Modalidade de release:** indefinida (A, B ou Verify — depende da prova Pollar)
- **Program ID (Devnet):** —
- **URL pública:** —
- **Repositório público:** —

## Estado atual

**Etapa 0 — preparação do workspace: concluída** (28/11/2026, 17h14 BRT).
Nenhum código de produto, deploy, configuração Pollar ou publicação ainda.

## Provas da primeira hora (seção 2)

| Prova | Estado | Evidência |
|---|---|---|
| Rust/Devnet (D1) | Pendente — bloqueada por toolchain ausente (Solana/Agave CLI, Anchor) | — |
| STL / impressão geométrica (G1) | Pendente | — |
| Pollar / compra | Pendente — exige conta e app em Test mode criados pelo João | — |

## Critérios de aceite (seção 6)

| ID | Exercício | Estado | Evidência |
|---|---|---|---|
| D1 | Programa implantado e instrução executada | Pendente | — |
| G1 | Arquivo exato, variantes e controle quase igual | Pendente | — |
| G2 | Arquivo inválido, pesado e registros concorrentes | Pendente | — |
| L1 | Emissão manual | Pendente | — |
| P1 | Pagamento real no caminho escolhido | Pendente | — |
| P2 | Transação rejeitada ou saldo insuficiente | Pendente | — |
| P3 | Repetição e concorrência | Pendente | — |
| S1 | Contas trocadas ou não autorizadas | Pendente | — |
| U1 | Entrada pública, retorno e falha de rede | Pendente | — |
| R1 | Release reproduzível | Pendente | — |

## Ambiente (inspecionado em 28/11/2026, 17h14 BRT)

Máquina: macOS 15.7.7, Apple Silicon (arm64), ~604 GiB livres.

| Ferramenta | Versão encontrada |
|---|---|
| Git | 2.39.5 (Apple Git-154) |
| Node.js | v24.22.1 (arm64) |
| npm / npx | 11.19.1 |
| corepack | 0.36.0 |
| rustc / cargo | 1.97.1 (stable-aarch64-apple-darwin) |
| rustup | 1.29.0 |
| clippy, rustfmt | presentes em `~/.cargo/bin` |
| Python | 3.15.2 |
| Homebrew | 7.0.16 |
| Apple clang / make | 17.0.0 / GNU Make 3.81 (Command Line Tools) |
| OpenSSL | 4.1.0 (Homebrew) |
| curl, jq | 8.7.1, 1.7.1 |

Ausentes: Solana/Agave CLI (`solana`, `solana-keygen`, `cargo-build-sbf`,
`solana-test-validator`), Anchor (`anchor`, `avm`), `spl-token`, `yarn`, `pnpm`,
`gh`, `pkg-config`, `protoc`, Docker. Não existe `~/.config/solana` (nenhum
keypair nem configuração de CLI).

## Bloqueios e riscos conhecidos

- Toolchain Solana/Anchor ausente: bloqueia D1 e os testes Rust. Instalação é global e aguarda ok do João.
- Compatibilidade Rust 1.97.1 × versão do Anchor/Agave ainda não verificada.
- Sem keypair de Devnet e sem SOL de teste; faucet tem limite de taxa.
- Pollar: conta, app em Test mode, origens liberadas e chave publicável dependem do João.
- Carteira de navegador com duas contas (designer e gráfica) depende do João.
- Publicação: sem `gh` e sem chave SSH configurada; hospedagem HTTPS ainda não escolhida.

## Registro

| Data/hora (BRT) | Ação | Resultado |
|---|---|---|
| 28/11 17h14 | Inspeção do ambiente | Ver tabela acima |
| 28/11 17h14 | `git init -b main`, `.gitignore`, `.env.example`, `CLAUDE.md`, `docs/`, estrutura de diretórios | Criados; nenhum commit feito |
