# MeshProof + Licensing — progresso

Registro vivo do estado do projeto. Só entram aqui resultados **observados**
(comando/ação, data e resultado). Especificação: [SPECIFICATION.md](SPECIFICATION.md).

- **Prazo:** 29/11/2026 04h00 BRT (07h00 UTC) · meta interna 03h00 BRT
- **Modalidade de release:** caminho A provado; decisão final na revisão com o João
- **Program ID (Devnet, implantado):** `H8A2WFQTKEtX3oEd8FzctaVzAH9kSUDVfpHBy5cf2uhW`
- **URL pública:** https://joaomarafiotti.github.io/meshproof/ (GitHub Pages; no ar desde 28/11/2026 23h24 BRT)
- **Repositório público:** https://github.com/joaomarafiotti/meshproof
- **Vídeo de demonstração:** https://youtu.be/-iMffDecUfA (YouTube; publicado pelo João; 86 s e "não listado" segundo a página do vídeo, lida em 29/11/2026 02h00 BRT)

## Estado atual (28/11/2026, 20h35 BRT)

| Prova | Estado | Resumo |
|---|---|---|
| D1 — Rust/Devnet | **PASS** | Programa implantado na Devnet, `register_offer` finalizada, conta lida por dois clientes independentes |
| G1 — impressão geométrica | **PASS** (Node, navegador local e URL pública) | 32 testes; original, variantes e controle quase igual com hashes reais abaixo |
| Pollar / compra | **PASS** (caminho A) | `sendPayment` do SDK 0.12.0 financiou o pedido e o programa ativou a licença; ver seção Pollar |

## Deploy público — publicado e validado (28/11/2026, 23h34 BRT)

**URL:** https://joaomarafiotti.github.io/meshproof/

**Hospedagem:** GitHub Pages, publicado por GitHub Actions a partir do próprio
repositório público (`.github/workflows/pages.yml`). HTTPS, URL estável, nenhum
serviço ou conta nova, nenhuma instalação. O build usa `base: './'` e rotas por
hash, então funciona no subcaminho `/meshproof/`.

**Chave publicável da Pollar:** entra no build por um *secret* do repositório
(`VITE_POLLAR_PUBLISHABLE_KEY`), nunca pelo Git. Ela é pública por definição e
fica dentro do JavaScript publicado; a lista de origens da Pollar é o controle.
O workflow só aceita chave de Test mode (`pub_testnet_…`) e não publica nada se
a chave faltar.

**Feito pelo João (informado em 28/11, ~23h28):** Pages com fonte “GitHub
Actions”, secret criado, workflow executado manualmente e origem
`https://joaomarafiotti.github.io` adicionada às Allowed origins da Pollar.

Preparação e publicação, observadas:

| Ação | Resultado |
|---|---|
| Build em clone limpo do commit `a64d82b` (`npm ci`, testes, typecheck, build com a chave) | 40 de 40; 10 arquivos, 2,14 MB |
| Build servido localmente sob `/meshproof/`, Chrome headless | Exemplos, licença existente e comprovante leram a Devnet; sem erros de página |
| Push de `6485567` (workflow) | Execução `46211874798`: `build` com sucesso; `deploy` pulado porque o secret ainda não existia |
| Execução `46215612848` (`workflow_dispatch`, commit `a9e099d`, 02h24 UTC) | `build` e `deploy` com sucesso |

Validação da URL pública (28/11, 23h30–23h34 BRT; Chrome headless com perfil
temporário, sem extensão de carteira; todas as respostas de rede registradas):

| Verificação | Resultado observado |
|---|---|
| Carregamento | `200` em HTTPS com HSTS; `/meshproof` redireciona para `/meshproof/`; HTML, JS (1,63 MB), CSS, worker, STL e termos com `200` |
| Texto da licença servido | SHA-256 `df16a845…85ba`, igual ao hash fixado na oferta; a interface mostra “text matches the on-chain hash” |
| Chave no bundle público | 1 chave, igual à de `app/.env.local`, prefixo `pub_testnet_`; nenhuma chave secreta nem de mainnet |
| Registered file | “Exact file”; Identical + Identical = Exact registered file; MP-01 mounting bracket |
| Re-exported copy | “Matching geometry”; Changed + Matched = Same registered geometry |
| Look-alike | “No match”; Not registered + Not registered = No registered design; “No license available” |
| Upload de STL local (`bracket-reordered.stl`, `bracket-original-ascii.stl`, `bracket-remeshed.stl`) | Matching geometry, Matching geometry e No match, como previsto em `fixtures/README.md` |
| Licença existente (`?wallet=AnSs…ep5i`) | “Active license”; Paid 2 USDC, USDC payment via Pollar, Settled to designer, Verified on Solana |
| Comprovante público da mesma licença | “Active commercial license”; seis campos; linha do tempo com Order opened, USDC paid through Pollar, Designer paid + license activated; três links do Explorer com `?cluster=devnet` |
| Comprovante de carteira sem licença (`3tbq…PB5f`) | “No license for this wallet”; linha do tempo vazia |
| Pollar na origem pública | `sdk.api.pollar.xyz` respondeu `200` (e `204` no preflight); botão “Sign in” habilitado; o diálogo da Pollar abriu (“Log in or sign up”, e-mail e Google, “Protected by Pollar v0.12.0”) |
| Console | Nenhum erro, aviso ou requisição falha nas páginas acima, uma por vez |

Limites desta validação:

- **Nenhuma compra foi feita na origem pública** (decisão do João). O que foi
  observado é o SDK aceitando a origem e o diálogo de login abrindo, não um
  login concluído nem um pagamento.
- O navegador de teste não tem extensão de carteira, então a opção de carteira
  Solana no diálogo não pôde ser vista ali.
- **RPC público da Devnet com limite por IP:** ao rodar três sessões em paralelo
  logo depois de outras sete, uma delas recebeu `429` em `api.devnet.solana.com`
  e ficou em “Comparing…” com novas tentativas automáticas. Repetida sozinha,
  passou. É risco real para quem clicar rápido demais ou dividir IP.
- Login por e-mail ou Google abre sessão sem carteira própria; o app só compra
  com carteira externa. Um jurado sem extensão de carteira consegue verificar e
  abrir comprovantes, mas não comprar.

### Requisitos do hackathon lidos no FAQ público (28/11/2026)

Fonte: `https://hack.dev3pack.xyz/faq`, lido com navegador headless.

- Formulário em 5 passos: projeto (nome, frase, categoria opcional, endereço do
  contrato, hub, descrição); imagens; links e vídeo (vídeo, repositório, link
  ao vivo); equipe; revisão.
- Vídeo com menos de 3 minutos, estrito; demo real; link público.
- Código aberto obrigatório. Licença MIT adicionada em 28/11 (pedido do João).
- Devnet é aceita. Solo é permitido. Ferramentas de IA são permitidas.
- Código pré-existente deve ser declarado no README (feito).
- Sinais de julgamento: elegibilidade, clareza de produto, impacto real,
  qualidade da demo, deploy, qualidade do repositório, profundidade em
  Solana/SDK. Etapa 2: inspeção de código e verificação da demo ao vivo.
- Prazo: domingo, 29/11/2026; hora exata só no dashboard.
- **Não encontrado em página pública:** requisitos específicos do prêmio da
  Pollar. Estão no dashboard do participante, que exige login.

Conferido na Devnet nesta revisão (JSON-RPC, `finalized`): programa executável;
oferta `mp01-bracket-v1` com preço 2.000.000; as duas licenças ativas e pagas;
as seis transações citadas no README finalizadas e sem erro; todos os links de
Explorer com `?cluster=devnet`; Program ID idêntico em `lib.rs`, `Anchor.toml`,
`config.ts`, IDL, `.env.example` e README.

## Polish final para a demo (28/11/2026, 22h20 BRT)

Rodada só de frontend, pedida pelo João para clareza no vídeo. Estrutura visual
preservada. Programa Rust, PDAs, `app/src/geometry/`, `chain/purchase.ts`,
`chain/meshproof.ts`, `wallet/session.tsx`, oferta e termos on-chain: sem
alteração (`git status` nesses caminhos vazio).

O que mudou:

- **Pollar visível na compra:** selo “Payment powered by Pollar” logo abaixo do
  CTA (antes ficava no fim do card, abaixo da dobra); passo 2 do progresso virou
  “Pay 2 USDC through Pollar”.
- **Estado final:** “USDC payment via Pollar” entrou no bloco de fatos, e só
  aparece quando o depósito foi visto com taxa paga pela carteira da Pollar
  (mesma evidência do comprovante; novo `chain/usePollarPayment.ts`, somente
  leitura) ou quando o pagamento foi enviado pelo SDK nesta sessão.
- **Matching geometry:** “A different file with the same registered shape, so
  the design’s license still applies.”; a faixa de resultado repete a conclusão.
- **Legibilidade:** tamanhos de texto secundário aumentados em 0,5–1 px nos
  pontos lidos durante a demo; card FILE em uma linha com “Analyzed locally in
  your browser · never uploaded”.
- **Rodapé:** removido “not legal advice”; mantida a frase sobre autoria.
- **Sucesso:** anel verde único no card e convite discreto no CTA “Open public
  receipt” quando a compra termina nesta sessão.
- **Comprovante:** certificado mais compacto, “Paid through Pollar” na célula
  Payment, linha do tempo inteira visível em 1440×800.

Verificado nesta rodada: `npm test` 40 de 40, `npm run typecheck` sem erros,
`npm run build` com sucesso, `cargo test` 18 de 18. Seis capturas novas em
`docs/screenshots/` (1440×800, app contra a Devnet, sem erros de console).

**Não verificado:** login, compra, modal da Pollar, animação de sucesso e o
progresso em três passos com carteira real. Esses estados foram vistos apenas em
`#/ui-preview`, com dados de exemplo.

**Decisão do João (28/11, ~22h30):** rodada aprovada sem repetir a compra com
uma segunda carteira. Risco residual aceito: o fluxo completo foi validado antes
na Devnet e o código da compra não mudou; os estados visuais novos durante a
compra seguem sem teste com carteira real.

## MVP validado manualmente e polish de UI/UX (28/11/2026, 20h35 BRT)

### Fluxo final validado pelo João (interface da rodada 1)

O João declarou em 28/11/2026 que o fluxo final do MVP passou manualmente:
identificação do STL, compra de 2 USDC pela interface final usando Pollar,
ativação da licença na Devnet e abertura do comprovante público. As transações
correspondentes, lidas por RPC em `finalized`, sem erro:

| Passo | Assinatura | Slot | Pagador da taxa |
|---|---|---|---|
| `open_order` | `3rkmQDaN3W1aRSoFXAizaKZgbzc31gvkgvFbhGHDpUfU9tA4bcmmEck5Rotv6ePeeW1JGU19aMZZnBqrCDwAQAdq` | 527385560 | titular `AnSs…ep5i` |
| Pagamento via Pollar | `9tkV32MWhxFkqbkghqNz1nJdWR1WZ8abzUzSHDDXJPvucqq1qHy5nkd5a1gfFcHMuaioUyPncUK1o52qrDJb9kH` | 527385583 | carteira da Pollar `3Ge1…AHmF` (transação v0) |
| `settle` | `3RU2mr3D4wCPa85ZBzTzwNQWk1cuWxdtH7fXSAYzSieWZsrjbkWYBwpYTDnqF19JEXwvGpfBEKCmmD28WvSkMSs2` | 527385616 | titular `AnSs…ep5i` |

Estado lido: oferta `mp01-bracket-v1`, licença
`7yzA62ikgcY5XG71bzkuvVwsVdAzZEAuT3nJyq8mzPJj` **Active / Paid**, 2.000.000
pagos, ativada no slot 527385616; conta de USDC do emissor com 3 USDC (1 da
prova Pollar + 2 desta compra); titular com 17 USDC.

O pagador da taxa do pagamento foi a mesma carteira da Pollar nas duas compras
observadas. O comprovante usa esse endereço para rotular um depósito como
"paid through Pollar"; qualquer outro depósito aparece como depósito comum.

### Polish de UI/UX (somente frontend)

Sem alteração em: programa Rust, PDAs, fixtures, scripts, geometria/fingerprint,
`chain/purchase.ts` (fluxo de compra), `chain/errors.ts`, sessão Pollar,
configuração de rede, IDL, texto dos termos e oferta on-chain (conferido por
`git status` nesses caminhos antes do commit).

Mudanças de apresentação:

- Topo: título "Verify a 3D model. License it on-chain." e progressão
  Verify file → Match design → License → Receipt refletindo o estado real.
- Coluna esquerda fixa (corrigido o `overflow-x` no `body`, que impedia o
  `position: sticky`): arquivos de demonstração como blocos numerados com o
  resultado de cada um, viewer com grade de mesa de impressão e altura
  controlada, e a faixa "File hash + Geometry fingerprint = Result".
- Coluna direita em três níveis (FILE, MATCH, LICENSE); hashes, endereços e
  datas ficam em painéis de detalhe.
- Card de licença como compra: "Commercial print license", preço, o que
  permite, quem recebe, quem fica licenciado, progresso em três etapas,
  "USDC payment via Pollar", estado de sucesso com CTA do comprovante.
- Comprovante em formato de certificado com linha do tempo das transações.
- Leituras: `useOrderSnapshot` identifica a qual carteira a resposta pertence
  e tenta duas vezes antes de reportar "Unable to verify";
  `fetchLicenseEvents` devolve também o valor depositado.

Verificação desta rodada:

- `npm test` 40 de 40; `npm run typecheck` sem erros; `npm run build` ok
  (a galeria interna `#/ui-preview` não entra no build); `cargo test` 18 de 18.
- Capturas reais contra a Devnet em `docs/screenshots/` (1440×800, Chrome
  headless, sem erros no console): arquivo registrado, cópia re-exportada,
  peça parecida, sem licença, licença ativa e comprovante público.
- Medido com a página rolada até o fim e todos os detalhes abertos: coluna
  esquerda permanece fixa (topo em 72 px, base em 752 px num viewport de
  800 px), sem rolagem horizontal.
- Estados que exigem carteira (logado sem licença, compra em andamento,
  depósito parcial, recusa, saldo insuficiente) foram revisados só na galeria
  `#/ui-preview`, com DADOS DE EXEMPLO. **Não houve novo teste de carteira ou
  de pagamento Pollar depois do polish**: a compra pela interface nova ainda
  precisa de validação manual do João.

## MVP — rodada 1 (28/11/2026, 19h51 BRT)

Interface final iniciada em `app/src/` (a página interna de validação da Pollar
continua disponível em `#/pollar-check`, fora da navegação).

### Funciona e foi observado

Verificado em Chrome headless contra a Devnet real (capturas em `docs/screenshots/`):

- Abertura direta no verificador com a peça de exemplo carregada e visualização 3D.
- Fingerprint no navegador, em Web Worker; o arquivo não é enviado.
- Identificação por leitura das contas do programa (`getProgramAccounts` com
  `memcmp`): `bracket-original.stl` → **Exact file**; `bracket-transformed.stl`
  → **Matching geometry**; `bracket-near-identical.stl` → **No match**.
- Oferta de demonstração `mp01-bracket-v1`, 2 USDC de teste, conta
  `43foaFjb82dWCtfL8PxBr8c5VZLfTVJDevB5daBbvCDi`, assinatura
  `5EMJk1cRT5z7apE5iyaKMaTqGnwBmDtBKiaFiEBoBZ187GGoSrWoowoqSNxnVqv8y7nxXAgv1rAaSZGMrLGqgC8t`.
  Termos reais em `app/public/terms/meshproof-print-license-v1.txt`, SHA-256
  `df16a84528dd0cdea35b3d952c6213f79370be87bb97bc3ee5dffb5c009885ba`; o app
  recalcula o hash do texto e confere com o valor da oferta.
- Comprovante público `#/license/<oferta>/<carteira>` sem carteira: a licença
  real da prova Pollar aparece como **Active license**, com as três transações
  rotuladas a partir dos logs do programa; outra carteira aparece como
  **No license for this wallet**.
- Build de produção (`vite build`) servido localmente: verificador e comprovante
  funcionam. Numa origem não liberada na Pollar, o login fica indisponível e a
  consulta continua funcionando.
- Layout estreito (520 px) sem rolagem horizontal.
- Testes: `npm test` 40 de 40; `npm run typecheck` sem erros; `cargo test` 18 de 18.

### Implementado, ainda NÃO exercitado com carteira real nesta interface

- Login pela Pollar na interface final.
- Compra pelo caminho A na interface final (abrir pedido, pagar via Pollar,
  ativar), com retomada a partir do estado on-chain, recuperação de depósito e
  proteção contra pagamento repetido. O mesmo fluxo passou na página de
  validação; a interface final usa o mesmo cliente.
- Mensagens de recusa na carteira, saldo insuficiente e RPC indisponível
  (testadas só por testes unitários das mensagens).

### Fora desta rodada

- Jornada de registro pelo designer e concessão manual na interface (o programa
  já tem as instruções; hoje a oferta é registrada por script).
- Exemplo de registros múltiplos por emissores diferentes (G2).
- Deploy público, origem HTTPS na Pollar, vídeo.
- As duas ofertas de teste de engenharia (`d1-smoke-1`, `pollar-proof-1`) ficam
  fora da identificação de arquivos e são documentadas no README.

## Pollar — PASS no caminho A (28/11/2026, 19h34 BRT)

**Pollar end-to-end licensing flow: PASS** — declarado oficialmente pelo João em 28/11/2026 após observar na página A1, A2 e A3 com `status: success`, saldo de 19 USDC, depósito em 0 USDC e licença `ACTIVE (origin: paid, paid 1 USDC)`. As três assinaturas foram reconferidas por `getSignatureStatuses` (todas `finalized`, sem erro). Caminho B e rampa da Pollar ficam fora do escopo: o caminho preferido funcionou.

Uma operação real do SDK (`sendPayment`) participou do fluxo que terminou numa
licença ativa na Devnet. A chave publicável fica só em `app/.env.local`
(ignorado pelo Git) e não aparece neste arquivo.

### Ambiente

- SDK: `@pollar/core`, `@pollar/react` e `@pollar/solana-wallet-standard-adapter` **0.12.0** (API v3).
- App `MeshProof` em Test mode: `getAppConfig()` devolve `network: "testnet"`,
  `chains: ["SOLANA"]`, `walletProvisioning: "AT_LOGIN"`,
  `walletCustodyMode: "INTERNAL"`, `signConfirmation: "PROMPT"`.
- Cobrança por créditos: taxas pagas pelas carteiras da própria Pollar. Não
  existe sponsor wallet do app para criar ou abastecer.
- Origem `http://localhost:5173`. Página temporária de validação:
  `app/src/pollar-check/PollarCheck.tsx`.
- Rede: Solana Devnet, genesis `EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG`.

### Fluxo validado

| Passo | Quem fez | Evidência (Devnet, finalizada, sem erro) |
|---|---|---|
| Login | Sign In With Solana pela Phantom, via `@pollar/solana-wallet-standard-adapter` | Sessão `verified`, carteira `external`, endereço `AnSsFEfQJqCMZAbLyJYPnQ2NW84EgXz4FesaWLgVep5i` |
| USDC de teste | Faucet da Circle (não é rampa da Pollar) | 20 USDC na conta `APqY71R4v74dataYE5Mdf6G8c4bjWp7P2Qx9UJHg1u3r` |
| A1 `open_order` | Titular assina via `signSolanaTransaction` do SDK; envio por RPC | [`t5UtfxXw…3Pbie`](https://explorer.solana.com/tx/t5UtfxXwtPGQYXcWPaataEs6iwHVFEsEAh3yiJzBB57YdZ2VYgy4VTDwFcP1KkGuz4TpbfGfcEUq4pu33P3Pbie?cluster=devnet), slot 527378354 |
| **A2 pagamento** | **`sendPayment({ chain: 'SOLANA', destination, amount: '1000000', mint })` do SDK: a Pollar monta, a Phantom assina, a Pollar envia** | [`2YhtHsAJ…X6vj9v`](https://explorer.solana.com/tx/2YhtHsAJ4HM5rURr8ogW7bc2rB4Y2HTxUfRKGLfW4qG7RVq61U8uCpRVGg8S1zUmvQwBmA7MZbN7YtrgRYX6vj9v?cluster=devnet), slot 527378619 |
| A3 `settle` | Titular assina via `signSolanaTransaction`; envio por RPC | [`44YAb94a…2ixUy`](https://explorer.solana.com/tx/44YAb94a2dBxE7dGGBkgSG75uS3Em43wP1jc1x7PM57QnHrfmXXxJSZV9ng7yLJsRzhkLi42dno8mnucdrK2ixUy?cluster=devnet), slot 527378795 |

Assinaturas completas:

- A1: `t5UtfxXwtPGQYXcWPaataEs6iwHVFEsEAh3yiJzBB57YdZ2VYgy4VTDwFcP1KkGuz4TpbfGfcEUq4pu33P3Pbie`
- A2: `2YhtHsAJ4HM5rURr8ogW7bc2rB4Y2HTxUfRKGLfW4qG7RVq61U8uCpRVGg8S1zUmvQwBmA7MZbN7YtrgRYX6vj9v`
- A3: `44YAb94a2dBxE7dGGBkgSG75uS3Em43wP1jc1x7PM57QnHrfmXXxJSZV9ng7yLJsRzhkLi42dno8mnucdrK2ixUy`

### Confirmação de que A2 usou o SDK da Pollar

- A página chamou `sendPayment` de `@pollar/react` 0.12.0 e recebeu `{ status: 'success', hash }` com a assinatura A2. O código está em `app/src/pollar-check/PollarCheck.tsx`.
- A transação não foi montada nem enviada por nós: é versão 0, tem as instruções que a Pollar gera (`createIdempotent` + `transferChecked`) e o pagador da taxa é uma carteira da Pollar.
- As transações A1 e A3, que nós montamos, são `legacy` e têm o titular como pagador da taxa. A diferença é visível on-chain.

### O que a transação A2 mostra (lida por `getTransaction`, `finalized`)

- Destino informado ao SDK: o endereço do pedido
  `vSKLuC8VNZABpqhaDgfpDdHyWxSHbzcetfHd3D5txw6`, que é uma PDA do programa
  (fora da curva). **A Pollar aceitou um destino pertencente a um programa.**
- Instruções: `createIdempotent` do Associated Token e `transferChecked` do SPL
  Token clássico, mint `4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU`, valor 1 USDC.
- Crédito na conta exata do pedido `JAa2pVTqDEvqsEGnMB1WyLwnnqrGAvEiF7GFtHdcLQwu`
  (dona: a PDA da licença): 0 → 1 USDC. Débito na conta do titular: 20 → 19 USDC.
- Pagador da taxa: `3Ge1hbRke3qr6zo5JhZALwGRUR1mVDUr185QavaFAHmF`, carteira da
  Pollar, não nossa nem do titular. Signatários: essa carteira e o titular.
  O SOL do titular não mudou em A2.

### Estado final (lido por JSON-RPC puro, `finalized`)

| Item | Valor |
|---|---|
| Oferta | `pollar-proof-1`, 1 USDC, conta `EjfFkyaXqX8DKtj5miHpJn15EygbZekz9UocGC1VgY2Z` (termos provisórios de teste) |
| Licença do titular | `vSKLuC8VNZABpqhaDgfpDdHyWxSHbzcetfHd3D5txw6`: **Active**, origem **Paid**, `paid_amount` 1.000.000, ativada no slot 527378795 |
| Conta de USDC do emissor `6wiGk1R5eaWM938MUBfiy9o1cm3H5fwVnasJVz963pSv` | 1 USDC |
| Depósito do pedido | 0 USDC |
| Controle: carteira do emissor `D8xB…kWvA` | sem conta de licença |
| Controle: carteira `3Ge1…AHmF` | sem conta de licença |

### Programa usado

- Instruções novas: `open_order`, `settle`, `recover` (caminho A), `purchase`
  (caminho B, não exercitado na Devnet) e `grant_manual`. Conta `License` em
  `["license", oferta, titular]`.
- `cargo test`: 18 de 18.
- Upgrade na Devnet (mesmo Program ID): assinatura
  `ezk2MhCLTGwQ7pEsKjmE8x4eG8tJsWF2GjfKZWzSeyqv9KKPsyrDQDEJp84oSPpyDFQTMAnA9NLiNpdmnUgSXwb`,
  slot 527368819, 203.784 bytes (compilado com `opt-level = "z"`; sem isso eram
  240.416 bytes). `.so` SHA-256
  `5065d1e1e7449866c588f9d5a65f4dbef9bc82746e642875d8e0b123cad2a018`.
- Registro da oferta de teste: assinatura
  `3WxdcqaXA5R2bniZBspJB44d7FA7S6VXPohiSCZ4ETnwYAeWQh5bUeVVvmfsbWHBmz5mA1JAxCoyDVvT1m6aopJq`.

### Limitações e o que não foi testado

- Pagamento (A2) e liquidação (A3) são duas transações, por desenho.
- A Pollar patrocinou só o pagamento. Abrir o pedido e liquidar são transações
  do nosso programa: o titular pagou taxa e aluguel em SOL (0,1 SOL de teste
  enviado da carteira de desenvolvimento, assinatura
  `5VMEjQN3SjfE66qFcaNivVzni8VKmnBHorgb5bHb7nobnDErvf3BqegLrqkt3eswCTVEh8pPQAGw5yxMY5btPZmn`).
- A Phantom acrescentou instruções de Compute Budget às transações A1 e A3
  (taxa de 80.000 lamports cada, em vez de 5.000). Funcionou.
- Testado com uma carteira (Phantom) e uma origem (`localhost:5173`). A origem
  HTTPS de produção ainda precisa ser liberada no dashboard.
- Não testado na Devnet: recusa na carteira, saldo insuficiente, pagamento
  duplicado, recuperação de depósito (P2 e P3 só em LiteSVM), resultado
  `pending` do SDK, rampa da Pollar, caminho B.
- Na abertura da página houve um `Failed to fetch` no RPC público da Devnet;
  a segunda tentativa funcionou. Relevante para U1.
- Saldo da carteira de desenvolvimento: 1,34 SOL.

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
| G1 | Arquivo exato, variantes e controle quase igual | **Concluído** (28/11 23h34): testes, fixtures e resultado repetido na URL pública, incluindo upload local | Ver seções G1 e Deploy público |
| G2 | Arquivo inválido, pesado e registros concorrentes | Parcial: erros de entrada testados; dois emissores testados em LiteSVM; falta a interface | — |
| L1 | Emissão manual | Parcial: `grant_manual` implantado e testado em LiteSVM; falta Devnet e recibo | — |
| P1 | Pagamento real no caminho escolhido | Concluído em `localhost` (duas compras reais). Origem pública liberada e SDK respondendo; **nenhuma compra feita na origem pública** | Ver seções Pollar e Deploy público |
| P2 | Transação rejeitada ou saldo insuficiente | Parcial: LiteSVM; falta na interface | — |
| P3 | Repetição e concorrência | Parcial: LiteSVM; falta na Devnet | — |
| S1 | Contas trocadas ou não autorizadas | Coberto em LiteSVM (18 testes); nada na Devnet | — |
| U1 | Entrada pública, retorno e falha de rede | Parcial: na URL pública, verificador, upload local e recibo sem carteira em navegador limpo; recusa da carteira, timeout e retomada não exercitados com carteira | Ver seção Deploy público |
| R1 | Release reproduzível | Repo público, lockfiles, README, CI, URL, licença MIT e vídeo publicado (29/11 02h00); falta o João enviar o formulário | Vídeo: https://youtu.be/-iMffDecUfA |

## Bloqueios e riscos conhecidos

- SOL de Devnet só pelo faucet web (ação do João). Restam cerca de 1,84 SOL; cada
  novo deploy do programa maior pode exigir mais.
- Fragilidade do fingerprint v1 em modelos fora da grade (ver limitações do G1).
- Pollar: a origem HTTPS pública precisa ser liberada no dashboard pelo João antes do teste final.
- O titular precisa de SOL de Devnet para abrir o pedido e liquidar; a Pollar só patrocina o pagamento.
- Carteira de navegador com duas contas (designer e gráfica) depende do João.
- RPC público da Devnet limita por IP (`429` observado em rajada); o app tenta de novo e, se falhar, mostra erro com nova tentativa.
- Jurado sem extensão de carteira Solana não consegue comprar (login por e-mail/Google não dá carteira própria).
- Requisitos do prêmio da Pollar não lidos (dashboard com login); conferir antes de enviar.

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
| 28/11 18h20 | SDK Pollar 0.12.0 instalado; `getAppConfig()` | Chave aceita, Test mode; `chains: []` |
| 28/11 18h53 | Upgrade do programa na Devnet | `ezk2MhCL…SXwb`, 203.784 bytes |
| 28/11 18h56 | Oferta `pollar-proof-1` registrada | `EjfFkyaX…VgY2Z`, 1 USDC |
| 28/11 19h25 | Login SIWS pela Phantom em `localhost:5173` | Sessão verificada, carteira externa `AnSs…ep5i` |
| 28/11 19h32–19h34 | A1 `open_order`, A2 `sendPayment` da Pollar, A3 `settle` | Três transações finalizadas; licença Active/Paid |
| 28/11 19h35 | Leitura independente por RPC | Licença ativa, emissor com 1 USDC, controles sem licença |
| 28/11 19h39 | Commit `4697b54` e push | Auditoria limpa; `main` sincronizado |
| 28/11 19h40 | Oferta `mp01-bracket-v1` registrada | `43foaFjb…BbvCDi`, 2 USDC, termos reais |
| 28/11 19h40–19h51 | MVP rodada 1: verificador, compra, comprovante, build | Capturas em `docs/screenshots/`; compra na interface final ainda não exercitada com carteira |
| 28/11 19h51 | Commit `1e66c1f` e push | Auditoria limpa (4 commits, 91 arquivos); `main` sincronizado |
| 28/11 ~20h01 | Compra manual do João pela interface do MVP (oferta `mp01-bracket-v1`) | Três transações finalizadas; licença `7yzA62…mzPJj` Active/Paid |
| 28/11 20h09–20h35 | Polish de UI/UX (frontend) | Testes, typecheck e build passam; compra na interface nova aguarda validação manual |
| 28/11 20h34 | Commit `07267b4` e push | Auditoria limpa; `main` sincronizado |
| 28/11 22h03–22h20 | Polish final para a demo (frontend) | Testes, typecheck, build e `cargo test` passam; aprovado pelo João sem nova compra manual (risco residual aceito) |
| 28/11 22h33 | Commit `a64d82b` e push | Auditoria limpa (7 commits, 135 blobs, 0 ocorrências de chave); `main` sincronizado |
| 28/11 22h35 | Commit `6485567` (workflow do Pages) e push | Execução `46211874798`: build verde, deploy pulado (sem secret) |
| 28/11 22h39 | Revisão para o hackathon | Estado on-chain e links do README conferidos; README ampliado; pendências listadas acima |
| 28/11 23h24 | Deploy no GitHub Pages (execução `46215612848`, disparada pelo João) | `build` e `deploy` com sucesso; URL pública no ar |
| 28/11 23h30–23h34 | Validação da URL pública e da origem na Pollar | Exemplos, upload local, licença existente, comprovante e diálogo da Pollar OK; sem compra; um `429` do RPC em rajada |
| 28/11 23h34 | README com URL pública e links de teste; licença MIT | — |
| 28/11 23h35 | Commit `5605533` e push | Auditoria limpa (10 commits, 144 blobs); execução `46216514873`: `build` e `deploy` com sucesso; home e comprovante revalidados na URL pública |
| 29/11 02h00 | Vídeo publicado pelo João; link no README | https://youtu.be/-iMffDecUfA responde no oEmbed do YouTube; página informa 86 s, não listado, não privado |
