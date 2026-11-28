# MeshProof + Licensing
## Especificação de produto e execução para o Codex

**Decisão de 28/11/2026.** Projeto solo para o Dev3pack. Alvos financeiros: Best App Overall on Solana e Best Solana App powered by Pollar. Entrega final em 29/11 às 04h00 de Brasília (07h00 UTC). Meta interna de envio às 03h00. Tudo abaixo é especificação. As três validações começam pendentes.

### 1. Produto e experiência

Uma gráfica recebe um STL fora da plataforma do designer. Ela quer saber se aquele arquivo corresponde à versão registrada e se sua carteira recebeu permissão para vender impressões físicas. O designer publica uma oferta com termos e preço fixos. A gráfica identifica o arquivo, compra a permissão e pode compartilhar um comprovante verificável por terceiros.

**Frase de apresentação:** “Drop a 3D print file. Match it to a registered design and verify who can sell physical prints.”

Três participantes: designer com uma carteira, gráfica com outra e visitante sem carteira. O visitante verifica imediatamente na URL pública. O designer precisa assinar o registro e a gráfica precisa controlar a carteira usada no pedido. A consulta pública de um endereço apenas informa a situação daquele endereço. A ligação entre um nome civil e uma carteira fica fora da evidência apresentada.

| Jornada obrigatória | Resultado observável |
|---|---|
| Registrar | O designer carrega um STL, vê o preview, confirma os termos e assina. Uma versão imutável da oferta aparece na Devnet. |
| Identificar | A gráfica carrega um arquivo ou usa um exemplo rotulado. Vê o resultado exato, geométrico, ambíguo ou sem correspondência. Pode conferir a carteira do emissor. |
| Adquirir | Vê preço em USDC de teste, escopo, emissor e carteira beneficiária antes de pagar. Pode sair e retomar a mesma compra depois. |
| Verificar | Qualquer visitante abre um link, confirma o modelo, os termos e a carteira licenciada por leitura do programa. Um segundo endereço pode dar resultado diferente. |
| Conceder manualmente | O designer pode assinar uma concessão sem cobrança. O comprovante identifica explicitamente essa origem. É o fluxo de MeshProof Verify. |

**Termos de demonstração.** Usar um modelo original do projeto e texto curto em inglês, disponível integralmente. Exemplo de escopo: permissão não exclusiva para o titular produzir e vender impressões físicas daquela versão. A redistribuição do arquivo digital fica fora da permissão. Fixar versão e hash dos termos no registro. O app mostra quem declarou a origem, quem emitiu a permissão e qual carteira a recebeu. Similaridade geométrica e anterioridade de registro, sozinhas, não demonstram titularidade intelectual. Não prometer fiscalização de vendas, contagem de impressões, DRM ou validação jurídica universal.

### 2. Primeira hora e decisões

Os limites abaixo são metas de gestão do tempo. Um comando que compila ou um modal que abre ainda não comprova o fluxo. Iniciar o faucet e o build logo no começo. Enquanto se aguarda a rede, rodar a prova geométrica e configurar a Pollar.

| Prova | Como executar | Passa quando | Se falhar |
|---|---|---|---|
| Rust/Devnet | Verificar Rust, Solana/Agave CLI, Anchor e versões compatíveis. Obter SOL de Devnet, compilar e implantar a primeira instrução própria de registro. Executar e ler a conta por outro cliente RPC. | Há Program ID executável, assinatura confirmada e conta com o emissor e o digest esperados. Registrar links de Explorer com cluster devnet. | Diagnosticar saldo, custo por tamanho, versão e cluster. Playground é alternativa de deploy se compatível com o programa. O bloqueio é comum às três opções. |
| STL | Criar uma peça original assimétrica com detalhe funcional, por exemplo um suporte com dois furos diferentes. Gerar variantes determinísticas, incluindo uma peça quase idêntica com um furo deslocado, preservando a caixa envolvente. Rodar o algoritmo no navegador. | Os arquivos positivos modificados têm SHA-256 bruto distinto e impressão geométrica igual. A peça quase igual diverge. O visitante consegue trocar entre exemplos e reproduzir os resultados. | Dedicar cerca de 30–45 min e uma correção dirigida. Se a distinção mínima continuar falhando, registrar o erro e seguir com StudioSplit se o pagamento for viável. |
| Pollar/compra | Criar app em Test mode, habilitar Solana e USDC, liberar a origem local e a HTTPS. Entrar com carteira externa compatível via SIWS. Financiar com SOL e USDC de teste. Usar a API pública documentada da versão instalada. | Para o caminho A abaixo, um pagamento pelo SDK chega ao ATA esperado do pedido e o programa liquida e ativa a licença. Para o B, a entrada via SDK abastece a mesma carteira e a compra atômica dessa carteira ativa a licença. Exigir assinaturas e leitura pública dos resultados. | Nos primeiros 45–60 min buscar a prova de transporte e assinatura. Limitar a investigação do endereço de destino a cerca de 20 min. Tentar B se aplicável. Se só houver login, saldo pré-existente ou uma transação comum independente do SDK, lançar Verify para Overall. |

**Decisão combinada.** Geometria e Devnet funcionando mantêm MeshProof. Pollar decide a modalidade de compra. Se a geometria falhar e Pollar funcionar, StudioSplit reutiliza o deploy, o cliente e a experiência de pagamento; seu programa próprio exige dois criadores aprovarem as parcelas antes do repasse. Se ambos os testes de produto falharem, apresentar os dois bloqueios e o tempo efetivamente disponível antes de comprometer uma nova ideia. Não introduzir uma quarta proposta. O critério para reduzir escopo é o resultado observado. Aguardar confirmação de uma transação em andamento não implica fazer uma segunda cobrança.

### 3. Identificação geométrica

Usar STL ASCII e binário, Three.js/STLLoader para leitura e visualização, Web Crypto para SHA-256 e Web Worker para o cálculo. Executar no dispositivo. Meta inicial de entrada: até 8 MiB e 50 mil triângulos; validar quantidade e tamanho antes de alocar estruturas grandes. Para o binário usar comprimento e contagem de faces, inclusive quando o cabeçalho começa com “solid”. No ASCII limitar comprimento e contagem durante a leitura. Recusar entrada truncada, não finita, vazia ou sem extensão espacial. Usar limites coerentes no seletor, parser e exemplos.

1. Calcular SHA-256 dos bytes originais. Para o descritor v1, usar posições dos três vértices por triângulo. Ignorar normais fornecidas, cabeçalhos e atributos de cor.
2. Fixar precisamente uma convenção para centralizar pela caixa envolvente e dividir pela maior extensão **uniformemente**. Quantizar em grade inteira fixa documentada, por exemplo escala 100.000, com arredondamento definido. A versão inclui essas convenções.
3. Ordenar numericamente os três vértices dentro de cada triângulo e ordenar lexicograficamente as faces. Preservar multiplicidades. Serializar prefixo de versão, contagem e inteiros com endian definido. Calcular o segundo SHA-256. Manter fixtures e vetores de referência no Git.
4. Entre as ofertas do catálogo, tentar hash exato primeiro e impressão geométrica depois. Conferir contas retornadas do programa e respectivas versões. Vários emissores ou ofertas para o mesmo arquivo exigem lista e escolha explícita. Nunca atribuir automaticamente autoria ao primeiro registro.
5. Cobertura do v1: reordenação de faces/vértices, mudança de cabeçalho, translação e escala uniforme positiva nos casos testados. Mudanças de escala perdem informação de dimensão física: mostrar dimensões no preview em unidades do arquivo. STL não determina por si só a unidade. Rotações arbitrárias, remalhamento e nova triangulação podem produzir resultados diferentes. Quantização pode fundir diferenças muito pequenas ou separar valores na fronteira da grade. Exibir “compatible geometry v1” e identificar a oferta antes de consultar a licença.

Testar original, binário/ASCII equivalentes, variante transformada, ordem invertida, peça quase igual, escala não uniforme de peça assimétrica, arquivo inválido e entrada acima do limite. Para remalhamento, documentar o resultado observado. Registrar pelo menos uma medição no M3 ou indicar o aparelho realmente usado. Alvo de UX: exemplo padrão pronto em até 2 s após os bytes estarem locais. Se falhar, medir, reduzir o exemplo ou ajustar o limite público. Não publicar o alvo como benchmark medido.

### 4. Arquitetura e limites de confiança

**Frontend** em React + TypeScript + Vite ou starter equivalente que já funcione. Uma biblioteca de carteira compatível com a versão do cliente Anchor/Solana escolhida. Pollar Core/React para o fluxo testado; Three.js, Worker e Web Crypto para o arquivo. **Autoridade** em programa Rust/Anchor na Devnet. **Hospedagem** estática por HTTPS. **Persistência** de ofertas e licenças nas contas do programa. Fixtures e termos versionados junto ao app. Em escala de hackathon, consultar contas por tipo e filtro ou usar uma pequena lista para descoberta e validar cada registro pelo RPC. Novos registros criados pela jornada pública devem ficar consultáveis por endereço/link mesmo sem indexador. QR, indexador, Supabase, autenticação própria e LLM são opcionais e dispensáveis ao caminho principal.

| Conta | Derivação proposta | Conteúdo e regras |
|---|---|---|
| Offer | PDA de prefixo fixo, emissor e identificador de oferta com tamanho limitado | Imutável. Emissor signatário, SHA bruto, digest geométrico e versão, hash/versão de termos, preço inteiro positivo, mint e beneficiário financeiro fixos. Para o MVP o beneficiário é o emissor. Nova versão cria nova oferta. |
| License | PDA de prefixo fixo, Offer e titular | Uma permissão por titular e oferta. Estados ausente, pendente ou ativa. Guardar origem paga/manual e slot de ativação. Em A, a própria PDA é a autoridade da conta de tokens do pedido. |
| ATA do pedido, apenas A | ATA canônico da License PDA para o mint oficial de USDC Devnet | Saldo isolado por oferta e titular. O programa confere PDA, mint, autoridade e SPL Token Program clássico. A carteira do usuário jamais recebe poder de assinar como PDA. |

**Instruções comuns.** Registrar oferta com assinatura do designer; conceder manualmente com assinatura do emissor da oferta, apenas para o titular previsto; ler oferta e licença via RPC. Uma concessão manual jamais sobrescreve uma licença paga. Se um pedido já está financiado, impedir conversão manual que esconda o depósito; a recuperação dos fundos deve continuar disponível. Endereço do programa único em fontes Rust, configuração, cliente, README e formulário.

**Compra A, preferida para a Pollar.** A gráfica assina a abertura do pedido imutável e cria seu ATA canônico. O SDK da Pollar envia USDC Devnet para o destino do pedido. A documentação garante envios de SPL; a aceitação de um proprietário fora da curva e o formato de destino exigem prova. Se o SDK espera um endereço de carteira e deriva o ATA, informar a PDA proprietária, nunca substituir às cegas pelo ATA. Conferir na transação o crédito ao ATA exato, o mint e o valor. Dado saldo suficiente, qualquer usuário pode acionar a liquidação; Rust transfere exatamente o preço ao ATA canônico do emissor por CPI e ativa a licença **na mesma transação**. O titular e o destinatário são fixos. A gráfica pode acionar essa etapa após atualizar a página. Criar os ATAs necessários de forma idempotente antes da liquidação ou na própria instrução.

O pagamento Pollar e a liquidação são **duas transações**. O saldo do pedido, isolado na Devnet, é a evidência on-chain. O browser e uma assinatura colada no formulário não autorizam a licença. Qualquer pessoa que deposite nesse endereço financia a licença do titular específico. O proprietário da carteira titular pode recuperar fundos ainda não liquidados e qualquer excedente, inclusive depósitos tardios após a ativação; o destino da recuperação é sempre o ATA canônico do titular. Manter a conta do pedido disponível no MVP. Um saldo parcial aparece como tal, e o usuário escolhe completar ou recuperar. Concorrência entre recuperação e liquidação deve produzir apenas um resultado compatível com o saldo. Nunca prometer reembolso de um pagamento já liquidado.

**Compra B, alternativa mais simples dentro do mesmo produto.** Se o SDK rejeitar o destino da PDA, usar a rampa oficial em Test mode para colocar USDC na carteira externa da gráfica via Pollar. Confirmar em RPC que é a mesma chave que assina a compra. Uma instrução Rust assinada pela gráfica transfere o preço de sua conta de tokens diretamente para o emissor e ativa sua licença atomicamente. Aqui a Pollar cuida da entrada de saldo e o programa executa a compra. Exibir essa divisão na interface, README e vídeo, com os dois comprovantes. Na rampa, o banco é simulado, o USDC de Devnet chega on-chain. A candidatura Pollar fica defensável pela jornada de onboarding documentada e testada; a decisão final de elegibilidade cabe à banca. Escolher A ou B para o release. O caminho Verify usa a concessão manual e informa a modalidade. Um faucet pode fornecer fundos para testes técnicos; jamais apresentá-lo como rampa da Pollar.

**Controles mínimos.** Validar signatários, sementes e bumps canônicos, proprietários das contas, programa de tokens, mint fixo, beneficiários e estado antes das CPIs. Usar valores inteiros em unidades mínimas, transferências verificadas e operações aritméticas checadas. Fixar e conferir o mint de USDC Devnet na fonte da Circle. Recusar preço zero para oferta paga. Validar também titular diferente do emissor na jornada de compra para evitar que um autoenvio apareça como venda. Atualizar interface a partir de nova leitura confirmada; antes do vídeo guardar as transações finalizadas. Em timeout, consultar o estado e a assinatura conhecida antes de oferecer nova tentativa. Mostrar saldo indisponível separadamente de zero. Chave publicável Pollar no frontend; secrets, seed phrases e arquivos de keypair fora do Git, do navegador distribuído e dos logs. Jamais solicitar uma seed phrase ao usuário. Usar exclusivamente Devnet e recursos de teste gratuitos.

### 5. Design e apresentação pública

Interface em inglês para a banca, legível também em tela estreita. O link de entrada abre diretamente o verificador com uma peça original do projeto pronta para explorar. Layout em duas áreas: viewport grande com iluminação de estúdio, contornos de arestas e controle de órbita; ao lado, arquivo, emissor, preço e estado da licença. Paleta clara ou grafite de alto contraste com uma cor de destaque e estados identificados por texto e ícone. Estados de geometria e licença ficam em campos distintos: “Exact file”, “Matching geometry”, “Multiple registrations”, “No match” e, separadamente, “Active license”, “No license for this wallet”, “Payment pending” ou “Unable to verify”. Acesso por teclado, rótulos acessíveis e resumo textual do 3D. Se WebGL falhar, preservar identificação, consulta e recibo. Sem login obrigatório para consulta e sem pop-up de carteira ao abrir o site.

O upload permanece local. Usar nomes públicos opcionais curtos e escapar texto; o arquivo completo só é disponibilizado se for um exemplo do próprio projeto. O comprovante inclui rede, oferta, emissor, titular, termos, origem e conta da licença; transações de demonstração reais têm links de Explorer com cluster explícito. O verificador aceita uma carteira digitada ou conectada e um modelo identificado. A URL de uma licença pública deve funcionar em janela anônima mesmo se o RPC estiver lento; nesse caso exibir carregamento, erro e nova tentativa, sem inventar estado confirmado.

**Opcionais, depois da publicação funcional:** comparação de dimensões lado a lado, exportação do recibo, QR para verificação e segundo modelo demonstrativo. Deixar de fora do MVP marketplace, revenda, NFT, reconhecimento universal de modelos, royalties, agente de IA, contrato atualizável de termos e pagamentos reais.

### 6. Critérios de aceite e evidência

| ID | Exercício | Evidência que autoriza marcar concluído |
|---|---|---|
| D1 | Programa original implantado e instrução executada | ID do programa executável, assinatura, oferta e valores decodificados por RPC externo ao estado local do app. |
| G1 | Arquivo exato, variantes e controle quase igual | Testes com digests reais, versão do algoritmo, fixtures redistribuíveis e resultado repetível na URL pública. |
| G2 | Arquivo inválido, pesado e registros concorrentes | Erro utilizável sem travar; duas ofertas válidas aparecem com emissores separados. |
| L1 | Emissão manual | Só o emissor correto pode conceder; titular correto aparece ativo, endereço de controle aparece sem licença; abrir o recibo incognito. |
| P1 | Pagamento real no caminho escolhido | Ambiente e domínio configurados, assinatura da operação financeira feita via Pollar ou por sua rampa e assinatura da liquidação; endereço, rede, mint, preço e beneficiário conferidos. |
| P2 | Transação rejeitada ou saldo insuficiente | Sem ativação, sem repasse ao emissor; repetir após reconectar não cobra automaticamente. Em A, depósito parcial permanece recuperável. |
| P3 | Repetição e concorrência | Dois pedidos de liquidação para a mesma licença produzem no máximo um repasse e uma ativação. Em A, excedente/duplicata ou depósito tardio são recuperáveis pelo titular. Em B, repetição falha antes do débito. |
| S1 | Contas trocadas ou não autorizadas | Testes rejeitam mint, destinatário, titular, autoridade e oferta inconsistentes. Nenhuma alteração indevida de saldo ou permissão. |
| U1 | Entrada pública, retorno e falha de rede | Em navegador limpo, verificar sem extensão, carregar STL local e abrir recibo. Na compra, recusa da carteira, timeout e recarga permitem retomar conforme estado real. |
| R1 | Release reproduzível | Repo público, lockfile, instruções de instalação/teste, ID e cluster, URL, vídeo público, origem das fixtures, termos e limitações. README explica exatamente qual etapa usa Pollar. |

Executar unitários de geometria, testes Rust com LiteSVM ou validador local compatível, integração positiva em Devnet e teste manual da URL em sessão limpa. Capturar evidências por item com data, comando/ação e resultado. Dados de amostra devem ser identificados como exemplos. Preencher no README somente assinaturas, IDs e métricas observados. Para Verify, marcar P1–P3 como fora do release e não selecionar Pollar no formulário. Para A ou B, todos os critérios pertinentes passam antes da candidatura.

### 7. Cronograma e vídeo

A partir de cerca de 17h de Brasília em 28/11 havia aproximadamente 11 horas até o prazo. Recalcular ao começar. Referências locais: 17h–18h para os três testes; 18h–20h30 para núcleo Rust, fixtures e testes; 20h30–22h30 para jornadas e checkout integrado; 22h30–00h para publicar e testar do zero; 00h–01h30 para correções e gravação; 01h30–03h para README, reprodução, formulário e envio pelo participante. Reservar 03h–04h para contingência. Se iniciar depois, cortar os opcionais primeiro. Conservar pelo menos 90 minutos finais para vídeo, documentação, links e submissão.

| Tempo do vídeo | Ação real |
|---|---|
| 0–12 s | Mostrar a peça. “A print shop received this STL. Can it sell physical prints of this design?” |
| 12–35 s | Abrir original e variante. Mostrar hash bruto diferente, geometria compatível e emissor escolhido. Trocar brevemente pela peça quase igual e exibir recusa. |
| 35–49 s | Voltar ao match. Exibir carteira da gráfica, termos, preço e ausência da permissão. |
| 49–82 s | Executar o fluxo Pollar escolhido, identificando Test mode. Mostrar a etapa assinada e a confirmação na Devnet. Pode cortar espera e identificar o corte, mantendo as operações autênticas. |
| 82–105 s | Abrir o recibo público em sessão limpa, mostrar titular, emissor, escopo, transação e a consulta de outra carteira. |

Alvo de 1min45, margem até o limite de dois minutos da Pollar. Em Verify, substituir o trecho de compra pela concessão assinada do designer. Preparar antes carteiras de teste com SOL para taxas, exemplos com permissão de uso e abas do Explorer. Reservar uma oferta/titular ainda sem licença para a tomada. Disponibilizar um recibo real independente para jurado consultar sem gastar saldo de teste.

### 8. Instrução pronta para o Codex de implementação

> Leia integralmente esta especificação. Trabalhe no projeto MeshProof + Licensing autorizado pelo usuário. Comece inspecionando o diretório, instruções locais e toolchain. Preserve alterações existentes. Use o menor starter compatível; confira as versões que realmente instalou. Execute D1, G1 e a prova de transporte da Pollar imediatamente. Use o tempo de build para validar as fixtures. Registre comandos, resultados, IDs públicos e o que ainda está pendente. Não exponha chaves. Se uma chave de teste ou aprovação da carteira exigir ação do João, peça apenas essa ação e continue o trabalho independente.
>
> Siga a decisão de produto da seção 2. Se A funcionar, implemente o caminho A. Se A falhar por limitação do destino, use B somente após provar rampa, mesma carteira e compra. Se apenas Pollar falhar, entregue Verify. Se a geometria mínima falhar rapidamente, aplique o plano StudioSplit e informe a mudança. Se houver bloqueio comum na Devnet, diagnostique-o antes de declarar qualquer versão elegível. Não espere nova decisão entre etapas autorizadas do mesmo produto.
>
> Construa e teste primeiro a fatia completa: registrar oferta, identificar arquivo, emitir ou comprar e verificar em janela limpa. Depois finalize o design e o README. Organize o código em programa Rust, aplicação web, módulo geométrico, fixtures e testes. Use configuração de rede centralizada. Faça commits pequenos quando estiver no repositório autorizado. Publique o projeto e a URL conforme autorização do usuário na fase de implementação. Não contrate serviços. Antes de encerrar, execute a matriz, confira cada link, entregue as evidências, o roteiro de vídeo e os campos sugeridos para a submissão. Identifique explicitamente qualquer bloqueio restante. O participante revisa e envia o formulário oficial.
 
### Referências de execução

- [SDK e adaptadores oficiais da Pollar](https://github.com/pollar-xyz/pollar) · [Quickstart](https://docs.pollar.xyz/docs/getting-started/quickstart) · [Suporte por rede](https://docs.pollar.xyz/docs/core-concepts/chain-support) · [Sandbox Solana](https://docs.pollar.xyz/docs/guides/sandbox-anchor#solana-devnet-ramps-pollar-test-mode)
- [Deploy Anchor em Devnet](https://solana.com/docs/intro/quick-start/build-first-program) · [PDAs](https://solana.com/docs/core/pda) · [Contas SPL e ATAs](https://solana.com/docs/tokens/basics/create-token-account) · [Consulta de transação](https://solana.com/docs/rpc/http/gettransaction)
- [Endereços oficiais do USDC](https://developers.circle.com/stablecoins/usdc-contract-addresses) · [Faucet Circle](https://faucet.circle.com/) · [Faucet Solana](https://faucet.solana.com/) · [STLLoader](https://threejs.org/docs/#examples/en/loaders/STLLoader)
- [Evento](https://hack.dev3pack.xyz/) · [Painel de premiações do participante](https://app.dev3pack.xyz/hackathon/member/dashboard/prizes)
