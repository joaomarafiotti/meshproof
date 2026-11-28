# MeshProof + Licensing — instruções permanentes

Projeto solo do João para o Dev3pack Global Hackathon 2026.
Alvos: Best App Overall on Solana e Best Solana App powered by Pollar.

**Prazo:** entrega em 29/11/2026 às 04h00 de Brasília (07h00 UTC). Meta interna de envio: 03h00.
Reservar os 90 minutos finais para vídeo, documentação, links e submissão.

## Fontes de verdade

- `docs/SPECIFICATION.md` — especificação de produto e execução. Ler antes de decidir escopo. Não editar o conteúdo sem pedido do João.
- `docs/PROGRESS.md` — estado atual, validações, evidências e bloqueios. **Atualizar ao fim de cada etapa.**

## Produto em uma frase

"Drop a 3D print file. Match it to a registered design and verify who can sell physical prints."
Designer registra uma oferta imutável (Devnet); a gráfica identifica o STL, adquire a permissão; qualquer visitante verifica por leitura do programa.

## Regras que não mudam

### Segurança
- Nunca commitar `.env`, arquivos de keypair, seed phrases ou secrets. Conferir `git status` antes de cada commit.
- Keypairs ficam **fora** do repositório. Nunca imprimir o conteúdo de um keypair em logs ou no chat.
- No frontend só entra a chave **publicável** da Pollar. Tudo com prefixo `VITE_` é público.
- Nunca pedir seed phrase ao usuário.
- Exclusivamente Devnet e recursos de teste gratuitos. Não contratar serviços.

### Autorização
- Não instalar nada globalmente (Homebrew, `cargo install`, `npm -g`, instaladores via `curl | sh`) sem informar o João antes e receber o ok.
- Não fazer deploy, não publicar no GitHub e não publicar URL sem autorização explícita para aquela etapa.
- Commits só quando o João pedir ou autorizar a etapa; commits pequenos.
- Se uma chave de teste ou aprovação de carteira exigir ação do João, pedir apenas essa ação e seguir com o trabalho independente.

### Honestidade das evidências
- README e `docs/PROGRESS.md` recebem somente assinaturas, IDs e métricas **observados**. Nada de valores inventados ou alvos apresentados como medição.
- Um comando que compila ou um modal que abre não comprova o fluxo. Critério só é marcado concluído com a evidência descrita na seção 6 da especificação.
- Dados de amostra são rotulados como exemplos. Faucet nunca é apresentado como rampa da Pollar.
- Não prometer fiscalização de vendas, DRM, contagem de impressões ou validade jurídica universal. Similaridade geométrica e anterioridade de registro não demonstram titularidade.

### Decisão de produto (seção 2 da especificação)
- Geometria + Devnet funcionando mantêm MeshProof; a Pollar decide a modalidade de compra.
- Compra A (depósito via SDK Pollar no ATA da License PDA + liquidação) é a preferida. B (rampa Pollar + compra atômica) só após provar rampa, mesma carteira e compra. Se apenas a Pollar falhar: entregar Verify (concessão manual) e não selecionar Pollar no formulário.
- Geometria mínima falhando rápido: plano StudioSplit, informando a mudança. Não introduzir uma quarta proposta.
- Reduzir escopo com base em resultado observado. Cortar opcionais primeiro.
- Aguardar confirmação de uma transação em andamento; nunca gerar uma segunda cobrança por timeout.

## Convenções

- **Idioma:** interface, README, código, comentários e mensagens de commit em inglês (banca). Conversa com o João e docs internos (`CLAUDE.md`, `PROGRESS.md`) em português.
- **Program ID único** e idêntico em fonte Rust, `Anchor.toml`, cliente, README e formulário.
- **Configuração de rede centralizada** em um único módulo; nada de RPC/cluster/mint espalhados.
- Valores monetários em inteiros de unidades mínimas; aritmética checada no Rust.
- Links de Explorer sempre com cluster explícito (`?cluster=devnet`).
- Lockfiles (`package-lock.json`, `Cargo.lock`) ficam no Git.
- Usar o menor starter compatível e conferir as versões realmente instaladas antes de escrever código contra uma API (Anchor, cliente Solana, Pollar SDK). Em dúvida sobre API da Pollar, consultar a documentação da versão instalada.

## Estrutura do repositório

```
programs/meshproof/   Programa Rust/Anchor (src/lib.rs) e testes LiteSVM (tests/)
app/                  Workspace npm da aplicação web (React + TS + Vite, ainda sem UI)
app/src/geometry/     Fingerprint geométrico v1 e leitor STL, com testes Vitest
fixtures/             STLs originais do projeto e vectors.json (redistribuíveis)
scripts/              Geração de fixtures, relatório G1 e scripts D1 de Devnet
docs/                 SPECIFICATION.md, PROGRESS.md
Anchor.toml, Cargo.toml, rust-toolchain.toml, package.json (workspaces)
```

## Toolchain e comandos

Versões fixadas: Anchor 1.2.2 (via AVM), Solana CLI 4.1.2, Rust 1.89.0 só neste
projeto (`rust-toolchain.toml`), Node 24. Não trocar de versão sem motivo observado.
O cliente TypeScript é `@anchor-lang/core` (não `@coral-xyz/anchor`).

Em shells que não carregam o perfil, prefixar com
`export PATH="$HOME/.local/share/solana/install/active_release/bin:$PATH"`.

```
anchor build                          # compila; gera target/deploy e target/idl
anchor program deploy --provider.cluster devnet   # só com autorização (`anchor deploy` está obsoleto)
cargo test                            # testes LiteSVM (exigem anchor build antes)
npm test && npm run typecheck         # geometria
node scripts/generate-fixtures.mjs    # regenera fixtures
node scripts/g1-report.ts [--write]   # hashes reais e vectors.json
node scripts/d1-register-offer.ts     # transação real de registro (confere genesis da Devnet)
node scripts/d1-read-offer.mjs <oferta> [assinatura]   # leitura independente por JSON-RPC
```

- Keypair de desenvolvimento: `~/.config/solana/meshproof-devnet-keypair.json` (fora do repo).
- `solana airdrop` não funciona: o faucet por RPC da Devnet está fechado. SOL de teste só por https://faucet.solana.com, ação do João.
- O algoritmo `meshproof-geometry-v1` é versionado: qualquer mudança de convenção exige novo identificador e novos vetores.

## Ordem de trabalho

1. As três provas da primeira hora: D1 (Rust/Devnet), G1 (STL) e transporte Pollar. Iniciar faucet e build cedo; usar o tempo de espera para a prova geométrica.
2. Fatia completa primeiro: registrar oferta → identificar arquivo → emitir ou comprar → verificar em janela limpa.
3. Depois design e README.
4. Antes de encerrar: executar a matriz de aceite, conferir cada link, entregar evidências, roteiro de vídeo e campos sugeridos da submissão. O João revisa e envia o formulário oficial.
