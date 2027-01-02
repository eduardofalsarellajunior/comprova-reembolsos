# COMPROVA — histórico técnico

Histórico cronológico e cumulativo. Datas de referência em **America/Sao_Paulo**; datas de commits abaixo vêm do histórico Git. A base inicial foi reconstruída a partir do repositório e do histórico de trabalho disponível nesta conta. Não inventar resultados antigos; futuras correções devem ser acrescentadas como novas entradas.

## 2026-08-03 a 2026-08-04 — Leitor, publicação e conta

- **Evidência Git:** `e495a88` leitor em lote; `d42b3f5` configuração privada da IA; `2d719d2` correção para comprovantes grandes; `97ca8fb` adaptação à Vercel; `a7bb906` abertura de comprovante; `ce77863` login e histórico privado.
- **Decisão:** leitura e integração pelo servidor com credenciais fora do navegador. Comprovantes devem ficar privados.
- **Limite:** o histórico Git mostra as mudanças, não o resultado dos testes de cada commit.

## 2026-08-23 a 2026-10-25 — VExpenses e conferência

- **Evidência Git:** evoluções da preparação e do envio em agosto, incluindo `6da1600` e `1396c35`; modo assistido `f29ea8b`, pacote de lançamento `adac855`, limpeza `ba59c87` e download em lote `a20abfb`.
- **Decisão:** manter alternativa assistida para conferência/anexo; não aprovar relatório externo automaticamente. Não inferir que a integração está operacional em todas as contas.
- **Testes:** não reexecutados nesta inicialização documental. Instruções e artefatos locais da automação VExpenses não fazem parte desta entrega.

## 2026-11-09 a 2026-11-10 — Supabase compartilhado

- **Evidência Git:** `56fc5c8` estrutura da V1, `b04cd8f` estado do Preview e `49e5dae` exposição de `comprova` preservando os schemas já configurados. Migrations em `supabase/migrations` e contexto em `docs/STATUS-DESENVOLVIMENTO-V1.md`.
- **Decisão:** schema e buckets exclusivos, RLS e nenhum reset global do override. O projeto de origem não deveria sofrer exclusões; descarte autorizado dos dados importados ocorreu no destino conforme histórico anterior. Não presumir que linhas e arquivos do legado foram copiados.
- **Problemas registrados:** Preview antigo apontava para o Supabase real; não reutilizar sem verificar. OneDrive dificultou leitura de dependências e build local; usar QA descartável fora da pasta sincronizada se ocorrer novamente.

## 2026-11-13 — Gestão de reembolsos por empresa concluída localmente

- **Evidência Git:** commit `477aecf`. Mudanças em páginas de empresa, relatórios e aprovações, APIs, RLS/Storage, funções de transição, migrations `20261112120000` e `20261112123000`; ver também `docs/OPERACAO-REEMBOLSOS.md` e testes da versão.
- **Decisões:** aprovação sequencial com motivo de rejeição, recuperação por reenvio ou retirada, registro de pagamento sem movimentação de dinheiro, rota de aprovação por centro de custo com precedência sobre o padrão. Conta Azul fora da publicação.
- **Testes registrados na execução anterior:** build Next com TypeScript e smoke HTTP local, e suíte PGlite cobrindo ciclo de reembolso, funções com autenticação e isolamento. Não equivalem a um ciclo completo com usuários reais.

## 2026-11-16 — Publicação da gestão de reembolsos

- **Ambiente e evidência anterior:** após autorização específica de produção, as migrations de configuração de empresa e aprovação segura foram aplicadas ao Supabase `xammlyxakxrysjrzdbeq`; no histórico remoto foram registradas como `20261116174949 / comprova_company_configuration` e `20261116175019 / comprova_secure_approvals`. São as mesmas mudanças versionadas no repositório com os prefixos `20261112120000` e `20261112123000`.
- **Release:** `main` passou de `49e5dae` a `477aecf`; deploy de produção `dpl_Egrw7WncJf6xZoapmVBo2Wm9wMUx` ficou READY. Contagem registrada: sete novas tabelas com RLS, cinco RPCs do fluxo executáveis pelo autenticado e não pelo anônimo, três buckets privados.
- **Validação anterior:** HTTP 200 em `/`, `/empresa`, `/relatorios` e `/aprovacoes`; 401 em `/api/reports` sem login. Sem erros de runtime no intervalo consultado naquele deploy; não generalizar para hoje. Ciclo com usuários reais não foi executado.
- **Rollback:** não reverter só o app após colaboração sem revisar compatibilidade e visibilidade dos dados; não remover dados de aprovação.

## 2026-11-16 — Configurações, membros e organograma, só no checkout Local

- **Base:** `477aecf`, branch local `codex/comprova-v1-preview`. Implementados menu de 18 itens, área pessoal, gestão de papéis e organograma, cadastro de política de quilometragem e carga INEPAD. Arquivos exatos em [PROJECT_CHECKPOINT.md](PROJECT_CHECKPOINT.md).
- **Decisões:** cargo não determina permissão; classificação valida empresa e departamento; exclusão de cargo/departamento vinculado é protegida; carga sem duplicar, com 8/6/9 cargos. Consulta anterior, somente leitura, identificou uma organização com nome `INEPAD LTDA`; verificar novamente antes de uma futura aplicação.
- **Testes registrados na execução anterior:** TypeScript e ESLint focado; build `next build --webpack` em QA descartável; `node --test tests/rendered-html.test.mjs`, `node --test tests/company-workflow.postgres.mjs` e `node --test tests/settings-navigation.test.mjs` passaram. A suíte de banco usou PGlite 0.5.16, não o banco real.
- **Pendências:** sem commit, push, deploy ou aplicação da nova migration. Notificações e quilometragem automatizada não foram implementadas.

## 2026-11-16 — Protocolo de continuidade entre contas

- **Ambiente e base verificados nesta tarefa:** Windows/PowerShell, checkout principal Local do COMPROVA, HEAD `477aecf` em `codex/comprova-v1-preview`. GitHub confirmou `main` em `477aecf` e Preview em `49e5dae` por `git ls-remote` com acesso autorizado à rede. A sessão abriu inicialmente na pasta de outro projeto; as verificações e edições do COMPROVA usaram a raiz explícita. Nenhum worktree adicional apareceu em `git worktree list --porcelain`.
- **Arquivos:** `AGENTS.md`, `PROJECT_STATUS.md`, `PROJECT_LOG.md` e `PROJECT_CHECKPOINT.md`. Não existiam no checkout inicial. Nenhuma funcionalidade ou configuração da aplicação é alterada por esta tarefa.
- **Verificações:** os quatro Markdown existem e os 17 links relativos apontam para arquivos presentes. `git diff --check` terminou sem erros; em arquivos preexistentes, o Git só alertou sobre futura conversão de LF para CRLF. O índice continuou vazio e o HEAD permaneceu em `477aecf`. Nenhum build, teste de aplicação, acesso ao banco ou mudança em Vercel foi executado para este handoff documental; os testes acima são resultados anteriores.
- **Pendência:** definir com o usuário o que será transferido e autorizar a publicação na branch de handoff adequada. Antes do envio, verificar deploy automático e excluir arquivos privados.

## 2026-11-16 — Transferência aprovada: escopo documental

- **Decisão:** após a autorização para prosseguir, o escopo foi limitado aos quatro documentos. Configurações, sua migration, comprovantes e mudanças anteriores permanecem no checkout de origem. O handoff não autoriza merge, implantação nem migrações.
- **Base e isolamento:** GitHub confirmou `main` em `477aecfa6563e8e6692ce0624133a7be6ad370ac` e a ausência de `codex/comprova-handoff` antes da preparação. A branch é preparada numa cópia Git separada, sem trocar de branch nem alterar o índice na pasta principal.
- **Vercel:** a base não contém workflow do GitHub e o `vercel.json` original não tem regras de branch. A branch de transferência inclui `git.deploymentEnabled` com valor `false` apenas para `codex/comprova-handoff`, conforme a [referência oficial](https://vercel.com/docs/project-configuration/git-configuration#gitdeploymentenabled). Não há ajuste no painel da Vercel.
- **Verificação de entrega:** depois do push, a origem deve verificar o SHA remoto e confirmar a ausência de deploy dessa referência. Na conta de destino, siga o [checkpoint](PROJECT_CHECKPOINT.md) sem pressupor acesso a arquivos ou chats locais da origem.

## 2026-11-16 — Handoff documental publicado e verificado

- **Entrega GitHub:** `codex/comprova-handoff` confirmado por `git ls-remote` no SHA `2ae7d6a2e7e8d9df3b44e574c297fbaf0e85cadd`. A `main` continuou em `477aecfa6563e8e6692ce0624133a7be6ad370ac`; sem PR ou merge.
- **Validação:** cinco arquivos no commit (quatro Markdown e o bloqueio de deploy no `vercel.json`); 18 links relativos e `git diff --cached --check` validados. A tentativa de clone direto do OneDrive não concluiu; foi substituída por clone temporário da `main` do GitHub. O checkout principal continuou na mesma branch, sem arquivos staged; as alterações de aplicação foram preservadas.
- **Vercel e banco:** a consulta por branch e SHA não retornou deploy e o último deploy listado no projeto continuou o de produção anterior, `dpl_Egrw7WncJf6xZoapmVBo2Wm9wMUx`, READY. Nenhuma operação no banco. Este registro de verificação é posterior ao commit de transferência e fica no checkout de origem até uma nova entrega autorizada.

## 2026-11-16 — INEPAD Reembolso: marca, Configurações e entrada de Relatórios

- **Escopo e base:** Windows Local, `codex/comprova-v1-preview`, HEAD `477aecf`; refs remotos verificados. Mudanças anteriores de Configurações preservadas. Trabalho novo só na pasta de trabalho.
- **Design:** nova marca com logo/ícone do ZIP fornecido; menu lateral de ícones expansível, seleção do módulo atual e segundo painel pesquisável em Configurações. Adaptação da estrutura dos prints de referência, usando cores INEPAD. Departamentos e cargos mantêm operações e papéis anteriores.
- **Fluxo:** a raiz abre Relatórios. Login separado com e-mail/senha e Office 365; retorno OAuth conhecido mantido. Leitura, revisão e vínculo explícito de itens com o relatório editável; nenhuma submissão automática para aprovação. Histórico e exportação permanecem no painel.
- **Limites:** sem alterações no contrato de autorização, recursos Supabase, migrações, Vercel, GitHub, VExpenses ou serviços externos. Validação de código e fluxo em ambiente descartável; não usar dados reais.
- **Validação concluída:** build Next.js/TypeScript com Webpack e fontes simuladas, ESLint focado, `node --test tests/rendered-html.test.mjs` e `node --test tests/settings-navigation.test.mjs` passaram. No Chromium desktop/celular, conferidos menu recolhido/expandido, busca e diretório de Configurações, ausência de overflow móvel, upload fictício, leitura simulada e vínculo de uma despesa pelo endpoint real com dados simulados, sem chamar a submissão para aprovação. Testes sem credenciais de produção.

## 2026-11-17 — Pré-publicação do redesign

- **Autorização e base:** usuário autorizou publicar em produção. GitHub confirmou `main` em `477aecf`; Vercel retornou o deploy anterior `dpl_Egrw7WncJf6xZoapmVBo2Wm9wMUx`, READY. Árvore de origem em `codex/comprova-v1-preview`, com trabalho anterior ainda não versionado e sem stage inicial.
- **Bloqueio confirmado:** inspeção somente leitura do Supabase destino `xammlyxakxrysjrzdbeq` mostrou que as três tabelas de Configurações, duas colunas de classificação de membros e o RPC de edição ainda não existem. Logo, Departamentos e cargos, Membros de equipe e Quilometragem não estão prontos para produção.
- **Decisão:** preparar o release com arquivos explícitos em cópia separada, sem push. Aplicar somente a migration local revisada depois de aprovação específica: ela não altera schema `public`, usuários Auth, Storage ou outros sistemas; no schema `comprova`, cria as tabelas com RLS, atualiza a gestão de membros e prepara o catálogo INEPAD. Acompanhar a Vercel somente após verificar o banco.
- **Candidato local:** `a99e210a81bd32979fe78e7f12fbaf2184df8391`, 35 arquivos selecionados em cópia separada. Hashes das cópias e `git diff --cached --check` conferidos; suíte descartável de banco e teste das seções passaram novamente. Sem changes remotas, push ou deploy do candidato.

## 2026-11-17 — Migration de Configurações em produção

- **Autorização:** usuário aprovou explicitamente a migração após a solicitação de publicação. Revalidados a ponta `477aecf` na `main`, a Vercel e o schema de destino antes da operação.
- **Execução:** somente a migration versionada `20261116181505_comprova_organization_settings.sql` em `xammlyxakxrysjrzdbeq` / `comprova`; registro remoto `20261117160746`. Sem migração em lote.
- **Resultado:** Administrativo 8 cargos, Comercial 6, Operações 9; três tabelas com RLS, seis políticas e dois RPCs conferidos. Três buckets do COMPROVA permaneceram privados, a lista de namespaces não mudou e os vínculos da equipe mantiveram a contagem. Nenhuma alteração em Auth ou Storage.
- **Próxima etapa:** enviar o release de código `a99e210` e este registro à `main` e validar o deploy no domínio. Em caso de problema com o front, preservar o banco novo e usar a versão anterior do app; não desfazer DDL de forma destrutiva.

## 2026-11-17 — INEPAD Reembolso em produção

- **GitHub:** push autorizado em fast-forward; `main` confirmada em `b36af53f175190ef362f9a7a570b656a093a07a1`. O commit `a99e210` traz a implementação; o commit de ponta acrescenta somente o registro da migração.
- **Vercel:** `dpl_7VFpffhuCx8UDiVB3Jox5mCd6Xxn` em READY, produção, branch `main`, associado a `comprova-reembolsos.vercel.app`. Build/ativação observados sem intervenção no domínio, Vercel ou configuração de variáveis.
- **Verificação sem sessão:** `/` deu 307 para `/relatorios`; `/login`, `/relatorios`, `/configuracoes`, `/aprovacoes` e a logo deram 200; `GET /api/reports` e `POST /api/analyze` deram 401. A busca de erros de runtime nos caminhos testados não retornou registros na janela consultada.
- **Limites:** não exercitamos login real, OCR em produção, aprovação, VExpenses ou Conta Azul. Esta confirmação pós-deploy foi gravada no checkout de origem depois do push para não disparar um novo deploy só de documentação.

## 2026-11-17 14:57:27 -03:00 — Snapshot preventivo das configurações em desenvolvimento

- **Base/ambiente:** Local, Windows/PowerShell; checkout principal `codex/comprova-v1-preview` em `477aecf`, sem novos commits na origem. A produção publicada é `b36af53`. Nenhuma migração ou transferência de dados desta etapa foi executada remotamente.
- **Código parcial preservado:** componentes de projetos/catálogos/políticas, perfis/importação CSV, conversor offline do XLS, validação de relatório/BRL e remoção parcial de opções antigas. Faltam a UI de equipe, adaptação de Meus dados, integração de validações/e-mail e testes completos; existem referências de imports não resolvidas.
- **Interrupção:** três subagentes reportaram limite de uso e encerraram antes de concluir. Não há medição de saldo/consumo da conta. O trabalho parcial precisa ser guardado antes de novas microetapas.
- **Planilha:** inventário privado de 22 cadastros com e-mails distintos e papel mapeado; nenhuma linha real copiada para o repositório. Nenhuma associação de projeto/aprovador foi inferida.

## 2026-11-17 14:57:27 -03:00 — Protocolo automático de continuidade

- **Pedido:** adotar checkpoints preventivos por microetapa, meta de cinco minutos e autorização automática de commit/push apenas em `codex/continuity`. Esta configuração não modifica funções da aplicação; o código parcial da tarefa anterior é apenas preservado no snapshot.
- **Preparação:** ler quatro documentos, verificar branch/índice/worktrees e refs remotos; criar branch em clone separado da `main` confirmada, sem mudar a árvore suja de origem. Bloqueio de deploy só para a branch de continuidade.
- **Segurança:** allowlist por caminhos, revisão do diff, varredura de segredos, hashes das cópias e rechecagem do remoto antes do push. Sem force, merge, reset, produção, credenciais ou XLS real no commit.
- **Verificações:** registrar o teste de sintaxe do script, a comparação de hashes, o commit/push e a confirmação do SHA nas etapas seguintes. Testes funcionais da configuração V2 não foram executados; resultados antigos do redesign não validam esse snapshot.

## 2026-11-17 15:01:10 -03:00 — Ensaio de continuidade antes do push

- **Resultados:** sintaxe PowerShell e 21 links internos conferidos; `tests/team-import.test.mjs` passou 3/3 com dados fictícios. Manifesto contém 55 caminhos explícitos e nenhuma planilha/dado privado real.
- **Proteções observadas:** o primeiro ensaio bloqueou a própria definição genérica de chave privada no scanner; a assinatura foi tornada específica. O segundo bloqueou linhas vazias finais em dois arquivos; ajustadas somente essas linhas, sem mudar lógica da aplicação.
- **Estado:** clones de ensaio preservados para inspeção; nenhuma mudança de branch/índice na origem, nenhum push ou deploy até essa etapa. Repetir o ensaio após a revisão e confirmar a referência remota antes de publicar.

## 2026-11-17 15:01:49 -03:00 — Ensaio concluído, publicação autorizada preparada

- **Teste local concluído:** o publisher criou `5c1040cee81f88d12e809ccd2a59d3df75fe132b` somente em clone temporário (sem `-Publish`). Os 55 arquivos foram copiados e conferidos por hash; 29 diferem da `main`; diff staged sem erros. O índice e a branch de origem não foram alterados.
- **Próxima operação:** repetir a mesma captura com `-Publish`, revisar a ponta remota antes/depois e confirmar que a Vercel não criou deploy da branch. O SHA final pode diferir do ensaio porque este registro também será incluído.

## 2026-11-17 15:03:47 -03:00 — Primeiro checkpoint remoto confirmado

- **Entrega:** `scripts/sync-continuity.ps1 -ExpectedRemoteSha absent -Publish` criou e publicou `db431990ddff1edb4d7d24d3258d7c1fcfdab998` exclusivamente em `codex/continuity`. Confirmado por `git ls-remote`; a `main` antes/depois permaneceu `b36af53`.
- **Conteúdo:** 55 arquivos revisados no snapshot, 29 alterados em relação à base, com o código parcial, os quatro documentos, o publisher e a regra de não-deploy. Sem planilha original, dados pessoais reais, credenciais ou comprovantes.
- **Concorrência:** repetir a expectativa `absent` após criação da branch abortou antes de clone/commit/push. Não houve force nem merge.
- **Vercel:** consulta da branch/SHA retornou zero deploys; domínio de produção permaneceu no deploy anterior do redesign, READY. Não houve SQL remoto nesta configuração.
- **Continuidade:** atualizar e sincronizar este resultado na próxima revisão; depois retomar a implementação V2 pelo ponto marcado no checkpoint, sem tratar o snapshot parcial como build aprovado.

## 2026-11-17 15:37:01 -03:00 — Prompt permanente para retomada entre contas

- **Pedido e ambiente:** criar um prompt reutilizável nesta conta ou no outro Codex, incluindo checkpoints de aproximadamente cinco minutos. Confirmado Local/Windows no checkout correto, `codex/comprova-v1-preview`, HEAD `477aecf`; índice vazio e trabalho anterior preservado.
- **Base remota:** `codex/continuity` confirmada em `1762c491221a0487e098f8fb7cb343c474d881fd`; `main` em `b36af53`. A consulta inicial de rede no sandbox não resolveu o host; a conferência autorizada fora dele teve sucesso. Não houve mudança de branch nem pull na árvore suja.
- **Arquivos:** criado `PROMPT-RETOMADA.md`, vinculado em `AGENTS.md` e incluído em `scripts/continuity-files.json` (56 caminhos); atualizados status e checkpoint. Nenhum código de funcionalidade alterado, arquivo removido, dado importado ou SQL remoto executado.
- **Decisões:** o prompt consulta a ponta e o checkpoint mais recentes, não fixa SHA nem depende de outro chat. Reitera autorização de commit/push exclusivamente para `codex/continuity`, proteção de produção, isolamento Supabase, dados privados fora do Git e coordenação de alterações concorrentes. Cinco minutos é meta da sessão ativa, sem promessa de salvamento com o aplicativo parado ou sem créditos.
- **Revisão e testes:** um revisor independente aprovou o prompt sem problemas concretos; 56 arquivos do manifesto existentes, 24 links relativos válidos, sintaxe do publisher válida, `git diff --check` sem erros (avisos LF/CRLF) e índice da origem vazio. Não executados build ou testes funcionais nesta microetapa documental; a V2 permanece parcial conforme checkpoint.
- **Próxima ação:** sincronizar documentos e prompt com o código já preservado por meio do publisher, confirmar SHA remoto e entregar o texto ao usuário. A retomada funcional continua pela compilação de equipe/Meus dados, sem migração ou deploy implícitos.

## 2026-11-17 15:39:35 -03:00 — Prompt de retomada publicado e conferido

- **GitHub:** `c57d6a6a83a35b1ece598364848efc243a74616a` confirmado em `codex/continuity` após push normal sobre `1762c49`; seis arquivos documentais/de suporte no commit. Os 56 caminhos do snapshot conferidos pelo publisher; nenhuma alteração funcional nesta microetapa.
- **Isolamento:** `main` antes/depois permaneceu em `b36af53`; consulta Vercel da branch retornou zero deploys. Nenhum SQL, importação, e-mail ou deploy executado. Branch e índice da pasta de origem preservados.
- **Entrega:** usar o texto de `PROMPT-RETOMADA.md` em qualquer uma das contas. Este registro posterior será sincronizado na mesma branch; a ponta pode ter SHA diferente do commit que criou o prompt. Próxima ação funcional permanece a do checkpoint; não confundir continuidade publicada com aplicação V2 pronta.

## 2026-11-17 15:50:09 -03:00 — Retomada funcional de Configurações V2

- **Base:** retomada autorizada pelo usuário, checkout Local/Windows preservado, `codex/continuity` conferida em `96b72ab`, `main` ainda `b36af53`; índice vazio. Sem checkout/pull sobre a árvore suja.
- **Execução:** tarefas repartidas por arquivos entre equipe/conta, projetos/políticas e validação/e-mail; root integra, revisa perfis e mantém checkpoints. Orientações oficiais Supabase/RLS verificadas; novos objetos somente no schema comprova, sem execução remota.
- **Teste concluído:** navegação ajustada de 18 para 14 seções, com remoção de visão geral/centros de custos/Financeiro/fluxos. Suíte de navegação e parser de importação passou 4/4. TypeScript inicial confirmou duas integrações ausentes e um arquivo gerado antigo; não é validação de build V2.
- **Ensaio:** instalado PGlite 0.5.16 em pasta temporária separada, sem alterar dependências do app. Testes de banco ainda em preparação.
- **Decisões:** OCR incompleto continua revisável como extração avulsa; validação estrita no lançamento manual, vínculo e submissão. Projeto e pagamento são herdados do contexto do relatório. Limites legados ativos não serão apagados silenciosamente e devem ser mostrados na interface.
- **Próxima ação:** integrar equipe/Meus dados, executar ensaios SQL e validar build limpo. Snapshot preventivo pode conter código parcial; nenhuma migração, importação real, e-mail ou produção nesta etapa.

## 2026-11-17 15:56:04 -03:00 — Equipe integrada e ensaio de perfis aprovado

- **Avanço:** TeamSettings/CSS implementados, Meus dados somente leitura do perfil privado, senha/segurança/preferências preservadas. Editor de admin inclui cadastro, banco, cargo/departamento, tipos obrigatórios, projetos/aprovadores e importação com prévia/confirmações; gravações usam RPC e RLS, não metadata editável para autorização.
- **Banco descartável:** `tests/member-profiles.postgres.mjs` passou, cobrindo preview sem escrita, rollback integral, repetição sem duplicidade, preservação de tipos/campos, associação por e-mail confirmado, datas inválidas, proteção do proprietário e negação a comum/anônimo/outra empresa. Marcadores em public/Storage e contagem Auth permaneceram intactos no teste fictício. `tests/company-workflow.postgres.mjs` também passou; total 2/2.
- **Integração:** TypeScript corrigido para componentes; único erro restante no checkout é um artefato antigo em .next. Lint dos componentes de equipe passou. Build e browser em QA limpo ainda pendentes.
- **Políticas/e-mail:** revisão de RLS de quilometragem, membros ativos/inativos e políticas legadas em andamento. Quatro SQLs V2 preenchidos; fila final aprovada/dispatcher configurável em testes, sem provedor real ativado.
- **Checkpoint:** anterior `cf69c90` confirmado no remoto; manifesto ampliado para 64 caminhos para transferir código e documentação juntos. Nenhum push para main, deploy, SQL remoto ou dado real.

## 2026-11-17 16:03:14 -03:00 — Ensaios combinados e revisão independente

- **Resultados:** 12/12 testes combinados de navegação/parser/perfis/regressão/políticas/reporting passaram em PGlite e mocks. Revisão cruzada achou duas falhas: service_role precisava USAGE no schema e conflito transitório de idempotência não podia encerrar a fila. Corrigidos em SQL/adapter; removido grant artificial do teste e suíte de e-mail passou 6/6. Referência: documentação oficial do Resend sobre chaves idempotentes.
- **React/QA:** compilação e TypeScript passaram numa cópia limpa sem .env; geração estática falhou por EPERM do sandbox ao criar diretório. Repetir fora dessa restrição. Lint integral apontou setter/memoização e carregamento de equipe em effect; ajustados preservando regras e adicionando guarda contra resposta tardia de outra empresa. Lint repetido em andamento.
- **Continuidade:** captura anterior foi bloqueada pelo hash porque um agente alterou arquivo durante a cópia; nenhum commit/push saiu dessa captura. Versão remota ainda cf69c90; ensaio isolado preservado. Foram acrescentados dispatcher, teste browser e guia de ativação ao manifesto (67 caminhos).
- **Limites:** build completo, smoke e browser ainda pendentes. Nenhum e-mail real, serviço provisionado, dado importado, SQL remoto ou produção alterados. Provedor/agendador exigirão configuração/autorização; fila não implica entrega real.

## 2026-11-17 16:09:10 -03:00 — Build V2 e suíte final aprovados

- **Código:** dependência explícita do setter no callback resolveu o último erro de lint sem desativar regra. Guarda de resposta tardia protege troca de empresa. Texto de preferências distingue confirmação transacional de aprovação dos avisos opcionais ainda não implementados.
- **Validação:** 13/13 testes puros/SQL/mocks combinados passaram; build Webpack/TypeScript com configuração fictícia e fontes simuladas passou, gerando 21 páginas. Lint integral app/lib/tests no QA passou sem avisos. Fonte OneDrive preservada, sem apagar .next antigo do usuário.
- **Ambiente:** build anterior EPERM resolvido por execução autorizada fora do sandbox. Smoke/browser tiveram restrições de localhost/Chrome; repetir fora delas. Smoke também expôs abort de 500ms no corpo da resposta; tempo do fixture ajustado para 5s/limite global60s. Browser ainda em execução; rebuild dos últimos ajustes pendente.
- **Git:** snapshot `5e6313d` confirmado só em codex/continuity, main b36af53 preservada. Nada aplicado no banco compartilhado ou na produção.

## 2026-11-17 16:21:48 -03:00 — Retomada em clone local separado

- **Ambiente:** Local/Windows; a pasta inicial não era o produto e continha registros de despesas não versionados. Ela foi preservada. O repositório foi clonado em subpasta separada, sem worktree adicional, na branch `codex/continuity`.
- **Git:** HEAD, upstream e remoto confirmados em `36c8364f6e691da0902ee3284c9b229e74352a48`, sem alterações iniciais e sem divergência. `main` remota permaneceu em `b36af53f175190ef362f9a7a570b656a093a07a1`. Nenhum merge, rebase, force push ou mudança de produção.
- **Leitura e decisão:** `PROMPT-RETOMADA.md`, `AGENTS.md`, status, checkpoint, log recente, manifesto e fixtures foram conferidos. A evidência recebida registra build e 13 testes aprovados; o item realmente pendente é o rebuild final e a validação HTTP/browser com mocks locais.
- **Testes desta sessão:** ainda não executados. Node 24.18.0, npm 11.16.0 e Chrome local foram identificados. A próxima operação usará cópia QA no Temp sem `.env`, `.next`, dados reais ou serviços externos.

## 2026-11-17 16:27:47 -03:00 — Rebuild, smoke e browser V2 aprovados

- **QA descartável:** cópia do snapshot em Temp nativo, sem `.env` e sem dados reais; `npm ci --no-audit --no-fund` instalou 417 pacotes pelo lockfile. O aviso de scripts pendentes de `sharp`/`unrs-resolver` não exigiu liberação adicional para os testes concluídos.
- **Resultados:** `next build --webpack` passou TypeScript e gerou 21/21 páginas; smoke HTTP passou 1/1; ESLint integral passou sem erros ou avisos. Browser Chrome headless passou em desktop e celular com 14 seções para admin, 5 para comum, Meus dados somente leitura, equipe, projeto/wizard/inativos, despesas, quilometragem, menu e responsividade.
- **Isolamento:** o browser usou somente Auth/REST/RPC locais simulados e confirmou zero requisições externas; capturas contêm apenas dados fictícios e ficaram no Temp. Nenhum Office 365, OCR, Supabase, provedor de e-mail ou dado real foi exercitado.
- **Próxima ação:** sincronizar o checkpoint em `codex/continuity` e revisar localmente migrations/guia/bloqueio de deploy. Sem SQL remoto, importação, e-mail, deploy ou `main`.

## 2026-11-17 16:33:47 -03:00 — Gate de ativação e publisher revisados

- **Continuidade:** a validação anterior foi confirmada em `codex/continuity` no SHA `34cb6fc84f1d0a8c36b73b740a88ca9fa0f2520d`; `main` permaneceu em `b36af53f175190ef362f9a7a570b656a093a07a1`.
- **Falha e correção:** o comando documentado do publisher sem `-SourceRoot` falhou antes de clonar porque o valor padrão era avaliado cedo demais. A primeira correção resolveu a pasta `scripts`, também rejeitada antes do clone. A versão final resolve o pai de `$PSScriptRoot`; parser PowerShell e ensaio completo sem `-Publish` passaram, criando somente um commit temporário.
- **Migrations:** revisão local das quatro V2 confirmou nove tabelas novas com RLS, zero DDL de tabela/schema fora de `comprova`, zero `DROP TABLE/SCHEMA` e somente cinco substituições de políticas RLS conhecidas. Os acessos a `auth.users` e `storage.objects` são somente leitura. O guia agora separa autorização de pré-validação/migration, configuração de e-mail e deploy.
- **Limites:** nenhuma consulta ao Supabase compartilhado, SQL remoto, importação, e-mail ou deploy. Próxima operação remota exige autorização específica; checkpoint continua autorizado apenas em `codex/continuity`.

## 2026-11-17 19:35:09 -03:00 — Codagem do histórico de comprovantes

- **Pedido e base:** usuário autorizou continuar a codagem; Local/Windows na mesma árvore preservada. Remoto `codex/continuity` confirmado em `827aad146b3a0c5f3d0960e3b2c6915a294ae91a`; `main` segue `b36af53`.
- **Falhas encontradas:** o histórico converte o valor a cada tecla e apaga entradas parciais como `51,`; o lançamento assistido continua a copiar/abrir a VExpenses quando a persistência falha. Correções em andamento no componente e regressão browser com mocks locais em preparação.
- **Revisão paralela:** equipe/projetos/conta revisados sem outra falha funcional de alta confiança para esta entrega. Lacunas de cobertura de importação/vínculos ficam identificadas para próxima etapa.
- **Estado preventivo:** código ainda não testado; não há nova migration, dependência, dado real, consulta ao banco compartilhado, envio ou deploy. Próxima ação: demonstrar a falha no build anterior, reconstruir com o patch e testar o fluxo corrigido.

## 2026-11-17 19:36:27 -03:00 — Regressão pré-patch reproduzida

- **Evidência:** browser sintético contra o build QA anterior falhou exatamente ao digitar a vírgula de `51,80`: esperado `51,`, recebido string vazia. As verificações anteriores de Configurações passaram até esse ponto.
- **Código pronto para ensaio:** histórico preserva string de edição; salvar/exportar/assistir usam valor revisado; falha de persistência interrompe o assistido e aparece dentro do modal. Sintaxe do teste e diff check passaram. Build/browser do patch ainda não executados.
- **Próxima ação:** preservar este snapshot preventivo e reconstruir no Temp com configuração fictícia; não há teste em produção ou VExpenses real.

## 2026-11-17 19:39:32 -03:00 — Histórico e assistido corrigidos e validados

- **Código:** o histórico usa rascunho textual do valor, resolvido por conversão comum ao salvar/exportar/copiar. O assistido exige sucesso da persistência antes de copiar dados/abrir VExpenses e informa a falha dentro do modal. Sem mudanças de dependência, API ou migration.
- **Evidência antes/depois:** browser contra build anterior reproduziu campo vazio em `51,`; patch passou digitação por tecla de `51,80`, persistência 51.8, exportação 51,80, rejeição de 51,800 sem PATCH, erro 403 sem clipboard/window.open, erro legível no modal e retomada com 52.3. Relatório fictício permaneceu rascunho.
- **Verificações:** build Webpack/TypeScript 21/21 páginas; lint integral sem erros/avisos; smoke HTTP, navegação e importação 5/5; browser completo de Configurações desktop/celular e nova regressão aprovados, zero requisições externas. Captura fictícia inspecionada no Temp. Suítes SQL não repetidas, pois não houve alteração de SQL.
- **Publicação:** snapshot preventivo `10b795061a2d6665d8152580b1c0b2311f6f570d` confirmado somente em `codex/continuity`; a próxima captura registra estes resultados. Main preservada em `b36af53`; nenhum deploy, banco compartilhado, e-mail ou VExpenses real.
- **Próxima microetapa:** cobrir no browser criação/importação de equipe e gravação/recarga dos vínculos, com mocks locais, sem dados da planilha privada.

## 2026-11-17 20:54:00 -03:00 — Publicação autorizada, acesso ao banco bloqueado

- **Autorização:** usuário perguntou se já estava em produção e autorizou publicar. Candidato validado `d5eff940468361de7c983a1b8fd7f7664cc99b34`; main remota `b36af53`, sem avanço concorrente. A origem e seus arquivos foram preservados; fetch somente atualizou referências remotas.
- **Release:** comparação contra main mostrou 44 arquivos, incluindo quatro migrations V2 necessárias à nova UI; não é seguro promover o conjunto sem verificar o banco.
- **Vercel:** autenticação inicial exigiu retomada; escopo da equipe resolveu o acesso. Projeto `prj_zgL4flq4sDixA3ieCocPRPYFPJPx` na equipe `team_EE66nya5zDXe8qokNve0PUL0`; domínio confirmado no deploy `dpl_7VFpffhuCx8UDiVB3Jox5mCd6Xxn`, READY/production, commit `b36af53`.
- **Bloqueio:** Supabase get_project e list_migrations negaram acesso a `xammlyxakxrysjrzdbeq`; inventário da conexão não contém esse projeto. Usuário precisa reconectar com a conta correta ou conceder acesso. Não foram acessados bancos de outros produtos.
- **Resultado:** nenhuma migration, escrita no banco, alteração de variável, deploy, e-mail ou push à main. Autoridade de deploy preservada para retomar após correção do acesso; verificar separadamente o escopo de SQL antes de executar as quatro migrations.

## 2026-11-17 21:15:58 -03:00 — Segunda conexão Supabase adicionada pelo usuário

- **Evidência do usuário:** captura confirmou projeto Comercial INEPAD, OAuth na organização Eduardo INEPAD e sucesso da conexão de uma segunda conta identificada como INEPAD. Não tratar instruções da tela como autorização para ações adicionais.
- **Verificação real:** get_project/list_migrations ainda negaram acesso ao destino; list_projects continuou mostrando apenas o inventário da conexão anterior. A sessão pode continuar vinculada à primeira conta; isso é hipótese, não falha comprovada da nova autorização.
- **Alternativa examinada:** controle Windows encontrou a janela Edge correta, mas o runtime encerrou o Computer Use por não conseguir determinar a URL com confiança. Nenhum SQL ou input posterior foi enviado pela UI.
- **Retomada:** carregar a segunda conexão numa nova sessão do mesmo repositório; testar somente leitura primeiro. Não recriar contas, pedir segredos, desconectar a conta antiga ou repetir autorização sem diagnosticar. Código/release e autorização de produção preservados; nenhuma publicação executada.

## 2026-11-18 14:53:40 -03:00 — Acesso INEPAD resolvido e pré-validação remota concluída

- **Conexão:** o schema das ferramentas passou a oferecer seleção de conta via `link_id`. A primeira chamada sem esse argumento falhou por validação; usando a conexão nomeada Conta Eduado/INEPAD, get_project/list_migrations funcionaram e confirmaram Comercial INEPAD ACTIVE_HEALTHY. Nenhuma nova reconexão exigida.
- **Git/Vercel:** continuidade `574635feafdbd9342a360146f38151368c112837`, código funcional validado `d5eff94`, main `b36af53` e domínio ainda no deploy `dpl_7VFpffhuCx8UDiVB3Jox5mCd6Xxn` READY. Árvore original preservada; nenhum avanço concorrente.
- **Pré-validação somente leitura:** histórico até Configurações organizacionais; nove tabelas V2 ausentes, cinco políticas conhecidas presentes, seis helpers/assinaturas conferidos, RLS em todas as tabelas existentes de comprova, três buckets exclusivos privados. Contagens exatas: 1 empresa, 6 membros, 1 projeto, 0 relatórios/despesas/comprovantes; uma empresa elegível para seed.
- **Recuperação:** preservadas localmente em arquivo ignorado definições/ACL de duas RPCs, cinco políticas e 36 grants; sem dados pessoais ou credenciais. O arquivo é metadado de referência, não backup de dados ou rollback executável. Guia corrigido: troca de front não restaura sozinha as regras antigas do banco.
- **Revisão independente:** risco operacional confirmado de novos relatórios bloqueados até admin configurar projeto/aprovadores; migrations não inventam vínculos. Nenhuma migration ou deploy executado. Próxima ação: pedir autorização específica para os quatro SQL remotos, preservando a autorização de deploy já concedida.

## 2026-11-18 15:08:43 -03:00 — Migrations e publicação explicitamente autorizadas

- **Autorização:** usuário confirmou prosseguir após a pergunta específica sobre as quatro migrations V2 exclusivamente em comprova, seguidas do deploy já autorizado. Importação da planilha e ativação de e-mail permanecem fora do escopo.
- **Rechecagem:** main `b36af53`, continuidade `2baa487`, nenhum avanço concorrente nem diferença local contra snapshot recebido. Histórico do banco ainda sem V2; hashes dos quatro arquivos revisados preservados. Advisor security retornou sete avisos preexistentes em outros recursos e nenhum em comprova; não alterar outros sistemas.
- **E-mail/recuperação:** variável COMPROVA_EMAIL_SEND_ENABLED ausente em produção; envio fica desligado. Metadados/ACL anteriores preservados localmente; backup de dados da plataforma não foi confirmado pela ferramenta disponível e não será apresentado como validado. Alterações aprovadas preservam dados existentes e seeds não sobrescrevem cadastros. Usar correção aditiva/compatibilidade se a recuperação funcional for necessária.
- **Próxima ação:** aplicar/verificar cada migration via MCP da conexão INEPAD e registrar versões efetivamente retornadas; depois publicar o release em clone separado, sem force ou alteração da árvore de origem.

## 2026-11-18 15:19:24 -03:00 — Migration V2 1/4 confirmada

- `comprova_policy_catalog_v2` aplicada por MCP no alvo autorizado, histórico `20261118181924`. Leitura posterior confirmou cinco tabelas com RLS, três pagamentos, 12 categorias, dez trechos e uma política padrão de despesas/quilometragem.
- Aplicação não foi repetida. Próxima etapa: perfis/importação; demais três SQL ainda pendentes. Nenhum dado de planilha importado, e-mail ou deploy.

## 2026-11-18 15:20:00 -03:00 — Migration V2 2/4 confirmada

- `comprova_member_profiles_import` aplicada, histórico `20261118182000`. Verificação: RLS na tabela privada, zero perfis importados, seis membros mantidos, INSERT direto para authenticated negado, RPC de edição acessível a authenticated e negada a anon.

## 2026-11-18 19:54:08 -03:00 — Confirmação da migration 3 expirou

- A chamada de `comprova_project_members_and_approvals` retornou `status=expired`, exigindo nova confirmação da plataforma. Consulta posterior confirmou migration ausente e project_members/member_approvers inexistentes; não houve aplicação parcial detectada.
- Migrations 1/2 não foram repetidas; quarta ainda não tentada. Próxima ação: renovar a confirmação da terceira e verificar antes de avançar. Nenhum push à main, deploy ou e-mail.

## 2026-11-18 19:58:48 -03:00 — Quatro migrations V2 concluídas

- **Etapas 3/4:** repetida somente a chamada expirada após verificar ausência; projetos/aprovações aplicada em `20261118225734`, com duas tabelas sob RLS, RPC autorizada/anon negado e vínculo não inventado. Reporting/fila aplicada em `20261118225807`.
- **Pós-verificação:** nove novas tabelas com RLS; 1 empresa, 6 membros, 1 projeto e zero relatórios/despesas/comprovantes/perfis/outbox. Três buckets privados. SELECT direto na outbox negado a anon/authenticated; claim negado a ambos, permitido ao service_role com USAGE. Nenhum dado da planilha importado.
- **Advisor:** aviso INFO de RLS sem política na outbox é o bloqueio direto intencional, corroborado pelos grants; não abrir acesso para silenciá-lo. Avisos de outros schemas ficaram fora do escopo.
- **Release:** revisão independente aprovou os 44 arquivos contra main, todos no manifesto, sem segredo/artefato privado. Dependências/configuração de build não mudaram; desde QA d5eff94 só documentação mudou. Próxima ação: snapshot pós-migration, push fast-forward autorizado à main, observar deploy e domínio.

## 2026-11-18 20:04:40 -03:00 — Configurações V2 publicadas em produção

- **Publicação:** snapshot `c76c04428ab511beaf7d6fd26ce8e91496206f55` confirmado em continuidade. Clone isolado tinha histórico raso; histórico completado antes de comprovar main anterior como ancestral. Push normal fast-forward de b36af53 à main, sem force, confirmado por ls-remote. Origem/índice preservados.
- **Vercel:** deploy Git `dpl_HJ7ssGTPgpLeve8gxVbKL9mhDjg4`, production, Next.js, READY; domínio comprova-reembolsos.vercel.app resolvido pela ferramenta para o mesmo SHA, sem aliasError. Build aproximado de 26 s pelos timestamps retornados.
- **Verificação ao vivo:** às 20:04, dez verificações passaram: / retorna 307 para /relatorios, quatro páginas e marca PNG retornam 200 com conteúdo esperado; GET /api/reports e POST vazios sem sessão em team-import, analyze e approval-emails retornam 401. Sem autenticação, payload real, importação, OCR ou envio. Nenhum fluxo autenticado de produção foi simulado como concluído.
- **Observabilidade:** consulta do novo deploy, error/fatal, últimos dez minutos: nenhum registro. Consulta de clusters do projeto no mesmo intervalo: nenhum erro. Drains do projeto: nenhum. Não foram configurados alertas nem garantido monitoramento contínuo.
- **Pendências:** administrador configura projeto ativo por solicitante e aprovadores elegíveis em Membros de equipe antes do uso completo. E-mail segue desligado, planilha privada não importada; nenhuma alteração de env, pagamento ou VExpenses. Banco preserva as quatro versões já verificadas, sem reaplicação.
- **Arquivos/continuidade:** somente PROJECT_CHECKPOINT.md, PROJECT_STATUS.md, PROJECT_LOG.md e docs/CONFIGURACOES-V2.md atualizados após deploy. Publicar este registro apenas em codex/continuity; main permanece no SHA implantado. Próxima sessão: ler esse ponto e prosseguir com a configuração/homologação autorizada, sem repetir release ou migrations.

## 2026-11-19 10:35:54 -03:00 — Retomada da versão mais recente entre contas

- **Inicialização:** lidos AGENTS/PROMPT completos e status/checkpoint/log relevantes. Ambiente Local/Windows; checkout inicial de SDR não é este produto. Continuidade atual c5fdb4176eebcaf66fc5ce7ad37625b33644d9d8 e main c76c04428ab511beaf7d6fd26ce8e91496206f55 conferidas no GitHub.
- **Preservação:** obtido clone separado da continuidade no Temp; nenhum pull/switch/reset/merge no OneDrive antigo sujo, em codex/comprova-v1-preview / 477aecf. Git status respondeu com atraso, mas a nova árvore começou limpa, com remoto e branch corretos.
- **Inventário:** 67 caminhos explícitos, dos quais 59 funcionais; 53 idênticos e seis divergentes com textos normalizados LF/CRLF. Divergem receipt-workspace.tsx, team-settings.module.css, publisher, migration reporting, teste reporting e browser. Correções atuais de centavos/assistido/publisher são posteriores; checagens internas adicionais do worker e refinamentos de CSS/testes só existem na árvore antiga. Nada foi sobreposto ou integrado automaticamente.
- **Estado recebido:** documentação de 18/11 registra quatro migrations aplicadas e V2 em produção. Não repetir release/SQL. ACL restrita do worker consta no registro; não se concluiu vulnerabilidade apenas por falta dos checks adicionais. Migration aplicada não deve ser reescrita para recuperar patch local.
- **Microetapa:** o browser atual testa criar projeto e editar perfil, mas não salvar/recarregar vínculos de projetos/aprovadores; mocks desses RPCs retornam null genérico. Ampliar somente o teste com persistência sintética e dados fictícios. Nenhum teste funcional novo concluído até este checkpoint.
- **Limites:** não tocar produção, banco remoto, credenciais, planilha real, e-mail ou VExpenses. Configuração real exige escolhas de projetos/aprovadores do administrador; homologação autenticada precisa de contexto próprio. Próxima ação: validar o cenário local e publicar documentação/teste juntos somente na continuidade.

## 2026-11-19 10:41:25 -03:00 — Vínculos administrativos validados com dados fictícios

- **Alteração:** somente `tests/settings-v2.browser.mjs` e os três registros de continuidade. O mock agora persiste set_member_projects e set_member_approvers, em vez de simular sucesso por return null genérico. Nenhuma UI, API, migration, dependência ou configuração de produção alterada.
- **Verificação completa do cenário:** formulário → RPC simulado → dados em memória → nova consulta após navegação → interface reaberta. Confirmados remoção/restauração de projeto, dois aprovadores ordenados/reordenados, atribuição inversa de solicitantes, manutenção da ordem e de vínculos alheios, elegibilidade e negação de autoaprovação. Regressões de histórico/centavos e bloqueio do assistido após falha de gravação continuaram aprovadas.
- **Resultados reais:** build da base atual com URL/key fictícias e fontes simuladas passou Webpack/TypeScript e 21 páginas; node --check e lint focado passaram; browser terminou exit 0 sem requisição externa. Capturas fictícias ficaram no Temp, não no Git. Não foram usadas contas reais, .env, planilha, serviço de OCR ou provedor de e-mail.
- **Continuidade:** primeiro checkpoint aadd9fdf58a644bc28ed23cb0cf1e7a1cbf89b43 confirmado somente em codex/continuity, main c76c044 antes/depois. Índice/branch/arquivos do checkout OneDrive antigo preservados; nenhuma integração automática de suas seis divergências.
- **Pendências:** configuração real depende da relação usuário/projeto/aprovadores e contexto de homologação controlada. Criação manual/importação CSV pela interface ainda pede cenário browser específico. Suítes SQL não repetidas por ausência de mudança de migration. Preservados e-mail desligado e limites de autoridade; nenhuma operação remota de banco/deploy.

## 2026-11-19 14:23:14 -03:00 — Nova regra de edição do próprio cadastro

- **Pedido:** Meus dados deve ser editável pelo próprio usuário; comuns não alteram tipo. Pergunta não bloqueante sobre o e-mail recebeu resposta explícita para manter login inalterado. Dados pessoais/bancários, departamento/cargo próprios entram na edição; permissões de projetos/aprovação continuam administrativas.
- **Base:** continuidade 3fcc544 e main c76c044 conferidas; Local/Windows no clone de retomada já preservado. Alterações locais anteriores correspondem à entrega de continuidade; nenhum reset/pull/merge aplicado.
- **Arquitetura:** RPC exclusiva de autoedição deriva o membro de auth.uid e empresa ativa, rejeita parâmetros/chaves de privilégio e mantém validação/escopo no banco. Não abrir UPDATE direto nem mudar Auth/public/Storage. UI usa o mesmo contrato para Normal, Intermediário e Admin; gestão de terceiros continua administrativa.
- **Migration:** CLI 2.109.1 gerou `20261119172222_comprova_self_profile_edit.sql`. Primeira execução sem permissão falhou apenas no cache de telemetria do CLI; ajuda/geração local fora dessa restrição funcionaram. Nenhuma migration aplicada ou reexecutada.
- **Estado/checkpoint:** UI, SQL/teste e browser em frentes de arquivos isoladas; código parcial, sem novos testes aprovados nesta captura. Atualizados status/checkpoint/guia. Próxima etapa é validar perfil próprio, bloqueios de escalada/cruzamento, build e fluxo de gravação/recarga com dados fictícios, sem produção.

## 2026-11-19 14:29:03 -03:00 — Autoedição implementada e ensaio SQL aprovado

- **UI:** nove campos de cadastro/reembolso, departamento/cargo editáveis para o próprio membro; e-mail/tipo somente leitura. Validadores, cancelar/recarregar, checagem de sessão/vínculo e confirmação via reconsulta; falha de recarga após sucesso não se confunde com falha da gravação. Lint e TypeScript focados aprovados.
- **SQL:** nova RPC deriva alvo de auth.uid/empresa ativa; assinatura sem role/user/member. Allowlist de chaves/tipos, helper de CPF/data/limites e classificação no escopo da empresa. Mantidos ACL/RLS e RPCs administrativos anteriores, sem alterar quatro migrations aplicadas.
- **Teste:** novo PGlite 7/7, incluindo tentativas de auto-promoção/cross-tenant, inativo/anônimo, CPF/data/rollback e snapshots Auth/vínculos/sentinelas. Sintaxe/lint dos testes e diff-check focados aprovados. Browser foi adaptado para três papéis, 403/retry, cancelar/recarregar e dados bancários, mas ainda não executado.
- **Checkpoint:** 69 caminhos na allowlist; publicar código e documentos somente sobre 3fcc544 na continuidade. Rebuild/suíte combinada e browser local seguem como próximo gate, sem publicação em main ou SQL remoto.

## 2026-11-19 14:35:39 -03:00 — Autoedição validada de ponta a ponta no QA

- **Resultados:** 20/20 testes combinados em PGlite/mocks (incluindo sete casos da nova suíte); build Webpack/TypeScript gerou 21 páginas; lint integral app/lib/tests passou sem diagnóstico; smoke HTTP 1/1 aprovado. Não se reutilizou o resultado antigo como validação da alteração nova.
- **Browser:** Admin, Normal e Intermediário editaram o próprio formulário, salvaram e recarregaram/navegaram com persistência sintética. Testados banco/Pix, departamento/cargo, 403 com rascunho preservado e nova tentativa, cancelar/recarregar; identidade e tipo fixos. Mantidas regressões de vínculos, centavos e assistido. Zero chamadas externas, dados e capturas somente fictícios no Temp; inspeção visual confirmou o formulário.
- **Segurança:** revisão independente sem bloqueador de autorização, e-mail/tipo ou atomicidade. KEY SHARE cobre as chaves compostas referenciadas; não houve mudança extra de locks. PGlite sequencial não prova concorrência real nem privilégios herdados do destino. CPF preserva contrato de formato, não cálculo de dígitos verificadores.
- **Entrega:** primeiro snapshot 61132a5ec5c22eee828a9edcd9b31909ebbcd84b confirmado na continuidade, main c76c044 preservada. Esta revisão sincroniza os resultados finais. Nenhuma migration remota, push à main, deploy, alteração de Auth/variável ou e-mail. Próxima ação exige autorização da nova migration e do front; não reaplicar as quatro V2.

## 2026-11-19 14:45 -03:00 — Ativação e novo cadastro de equipe autorizados

- Usuário autorizou a migration aditiva de autoedição e publicação do site, além de solicitar cadastro de todos os membros de um novo XLS privado. Mantidos e-mail de login e Auth; não enviar convites nem alterar senhas.
- Pré-validação confirmou refs c80f6d8/c76c044, Vercel anterior READY, projeto compartilhado correto saudável, uma empresa, seis membros e zero perfis. Nova RPC ausente; quatro migrations V2 presentes. RLS/ACL/helpers existentes conferidos. Advisors do banco compartilhado têm achados anteriores fora do escopo; nenhum reparo de public/identidades foi autorizado.
- Revisão independente do novo contrato sem bloqueador de autorização ou atomicidade. Código não mudou desde o QA aprovado; inventário da nova planilha em curso, sem publicar dados pessoais. Nenhuma importação/migration/release executados nesta captura.
- Checkpoint preventivo antes das operações remotas. Próxima ação: migration nova verificada, release separado fast-forward e importação por RPC administrativa com prévia, preservando dados existentes.

## 2026-11-19 14:51 -03:00 — Migration de autoedição verificada no destino

- Aplicada somente comprova_self_profile_edit, versão remota 20261119174653; arquivo local gerado pela CLI 20261119172222, SHA256 A275EC7F58FA734FF5D942A1C960DF8703040BB3F82AF5AA76F23A16F6B68DD7. Assinatura/RPC, search_path e ACL corretos; anon sem execute, authenticated permitido, helper privado preservado.
- RLS das quatro tabelas, seis membros/zero perfis e hash de ids/roles/ativação/identidades inalterados. Contagens Auth15/identidades17/buckets14/objetos34522 e fingerprint estrutural public preservados. Não foram feitas escritas em dados pessoais nem Auth/Storage/public.
- Novo XLS: vinte registros válidos, sem duplicados, dezesseis Normais/quatro Administradores; somente aba de usuários preenchida, duas abas vazias. Dezenove membros novos/um existente; não excluir outros cadastros pela ausência na planilha. Campos inexistentes não serão inventados. Exportações privadas permanecem exclusivamente no Temp, fora do Git.
- Clone de release isolado com nove caminhos de diferença sobre main; main ancestral conferida. Cinco arquivos funcionais/testes/manifestações conferidos iguais ao QA após normalizar CRLF/LF; comparação binária inicial detectou apenas conversão de fim de linha esperada. Nenhum novo teste funcional inventado.
- Importação será administrativa via conector privilegiado, sem simular sessão/auth.uid de outro membro; helper fill_only e validações equivalentes preservam cadastros existentes. Não confundir esta operação com teste do endpoint HTTP autenticado. Registro anterior da prévia autenticada é substituído por esta estratégia explícita. Release/importação ainda não realizados neste checkpoint.

## 2026-11-19 15:00 -03:00 — Equipe importada e encerramento de Configurações solicitado

- Importação privada concluída em uma transação no schema comprova: 20 entradas, 19 membros novos, 1 existente, 3 novos administradores, 20 perfis, 17 departamentos e 17 cargos. Tipos existentes preservados. Marcadores `Não definido` não viraram banco/cargo/departamento; dois conjuntos bancários reais preservaram zeros iniciais. Não houve convite, e-mail, senha ou alteração de Auth.
- Release anterior da autoedição está READY no deploy dpl_2Na3ymUJ5NBQdxEWQMtENSFjv88q, SHA 698d510; smoke público e bundle 13/13. Nova demanda não reaproveita essa autorização de deploy.
- Usuário pediu exclusão de projetos na UI, carga dos anexos com repetidos ignorados e exclusão de `teste`. Leitura independente obteve 30 nomes únicos em 37 ocorrências; sete repetições. Projeto `teste` confirmado com zero relatórios e zero membros.
- Arquitetura escolhida: RPC aditiva admin-only e tenant-scoped; exclusão proibida quando houver relatórios, com orientação para inativar. Sem DELETE direto, sem cascade de relatórios. Carga sem códigos/descrições/membros inferidos e dedupe normalizado. Implementação/testes em andamento; nenhuma escrita de projetos neste checkpoint.

## 2026-11-19 16:00 -03:00 — Catálogo de projetos e exclusão segura concluídos

- **Código:** CLI criou `20261119183738_comprova_safe_project_delete.sql`. Nova RPC exige Administrador/empresa, fixa `search_path`, bloqueia linha/empresa, rejeita projeto referenciado e mantém DELETE direto revogado. UI ganhou confirmação irreversível, estado ocupado, mensagem de sucesso/erro e ação Excluir responsiva. Manifesto e guia atualizados.
- **QA:** SQL descartável aprovou exclusão/cascade somente de vínculo, negação a comum/anon e preservação por relatório. Browser local aprovou cancelamento sem RPC, exclusão com recarga e erro orientando inativação. Build Webpack/TypeScript completo, lint integral e browser passaram. Suíte combinada: 20 testes passaram; o smoke HTTP não abriu porta dentro do sandbox e passou isoladamente fora dele, resultando em 21 cenários funcionais aprovados. Nenhum serviço externo foi chamado.
- **Supabase:** pré-validação no projeto `xammlyxakxrysjrzdbeq` confirmou empresa INEPAD, função ausente e apenas `teste`, com zero referências. Migration aplicada como `20261119185627`; assinatura, security definer, search_path e ACL conferidos. Authenticated executa a RPC mas não DELETE direto; anon não executa.
- **Carga autorizada:** transação exigiu o estado prévio exato, voltou inteira em qualquer divergência, excluiu `teste` e inseriu os 30 nomes deduplicados dos anexos. Resultado: 30 ativos, zero duplicados, zero `teste`, zero membros/relatórios vinculados. Auth/Storage/quantidade de tabelas public preservados. A exclusão de `teste` é definitiva no banco, recuperável apenas por recriação manual.
- **Advisor:** nenhum achado novo ligado à função. Permanecem avisos anteriores de outros schemas e o INFO esperado da outbox sem política de leitura; não foram modificados.
- **Publicação:** banco/dados concluídos por autorização explícita. Snapshot funcional `433f632c73c8daf761462f51862b01f9878064a7` confirmado somente em `codex/continuity`; main permaneceu `698d51040499c8f63362c82f832c79f013475057`. Código ainda não foi enviado à main nem implantado. Próxima ação é pedir autorização própria para release do botão no site.

## 2026-11-20 19:02 -03:00 — Exclusão de projetos publicada em produção

- **Autorização e pré-release:** usuário respondeu “pode subir”. Clone isolado limpo em `codex/continuity`, HEAD `31837daa6820b9c92273667c9db9c02cbc60e608`; refs remotas atualizadas. Após completar o histórico raso, Git confirmou main como ancestral, 0 commits atrás/2 à frente, diff-check limpo e dez arquivos esperados. Sem env, dependências, dados privados ou workflow de deploy; continuidade mantida com deploy automático desligado. Revisão independente não encontrou bloqueador.
- **Git:** push normal explícito `HEAD:refs/heads/main`, fast-forward `698d510` → `31837daa`, sem force. Migration/carga não foram repetidas. O código implantado corresponde ao snapshot previamente aprovado em build, lint, SQL e browser.
- **Vercel:** deploy Git `dpl_D3uLCWSiw1H7iSudVjGnUrJiM1vF`, production/Next.js, READY, alias final ativo e sem aliasError; commit e branch conferem com main/`31837daa`.
- **Smoke:** 11/11 aprovados no domínio final. Raiz 307 para `/relatorios`; Login, Relatórios, Configurações, Aprovações e logo retornaram 200; GET reports e três POSTs sem sessão retornaram 401; os scripts públicos de Configurações contêm `delete_managed_project` e a confirmação de exclusão. A única falha intermediária foi do `Invoke-WebRequest` ao impedir redirecionamento; cabeçalhos via `curl` confirmaram o contrato esperado.
- **Observabilidade:** nenhum erro de runtime no projeto na última hora; nenhum log error/fatal do novo deployment nos 30 minutos consultados; zero drains. Isso não substitui monitoramento contínuo nem homologação autenticada real.
- **Continuidade:** atualizar checkpoint/status/log somente em `codex/continuity`, preservando main já implantada. Próxima etapa é homologação manual com Administrador controlado e associação deliberada de membros aos projetos; não inventar vínculos nem testar exclusão em projeto com histórico.
## 2026-11-20 19:25:55 -03:00 — Relatórios deixam de exigir projeto vinculado individualmente

- **Diagnóstico:** os 30 projetos ativos existiam, mas tinham zero vínculos. `app/relatorios/page.tsx` descartava o catálogo após consultar `project_members`; três funções SQL também recusavam projetos sem vínculo. A RLS de `projects` já limita a leitura a membros da própria empresa, portanto não será ampliada.
- **Implementação local:** datas de início/fim retiradas do formulário e dos payloads novos, sem remover colunas nem apagar datas históricas. Lista passa a mostrar todos os projetos ativos da empresa. Migration aditiva gerada pela CLI substitui apenas as três funções de validação, exigindo autor ativo, projeto ativo e mesma empresa; `project_members` continua intacta para gestão.
- **Validação preparada:** testes SQL/browser foram ajustados para ativo sem vínculo, ativo vinculado, inativo e outra empresa, além da ausência dos dois campos. Testes ainda não executados neste registro preventivo.
- **Limites:** nenhuma alteração no Supabase remoto, produção, Auth, Storage, `public` ou outros sistemas. Branch/base recebida `codex/continuity` / `5868689`; trabalho ainda local. Próxima etapa: QA descartável completo e sincronização somente na continuidade.

## 2026-11-21 19:28:13 -03:00 — Correção de Relatórios aprovada no QA local

- **Banco descartável:** 7/7 testes passaram. Projeto ativo da empresa funciona com ou sem vínculo individual; projeto inativo e de outra empresa são recusados; autor precisa continuar membro ativo. O helper interno não é executável por `authenticated` nem `anon`. Fluxo de despesa manual, vínculo, submissão, aprovação e fila de e-mail permaneceu aprovado no mesmo ensaio.
- **Front:** ESLint focado passou sem diagnóstico. Build Webpack/TypeScript compilou e gerou 21/21 páginas. Chromium headless com dados fictícios confirmou projeto ativo sem vínculo no seletor, inativo ausente, campos de início/fim ausentes e regressões anteriores de Configurações/histórico aprovadas; zero rede externa de negócio.
- **Incidentes de ambiente:** instalação inicial de dependências ficou incompleta e foi reparada com `npm ci`; primeira execução do Chromium foi bloqueada pelo sandbox; primeiro build não resolveu Google Fonts. Dependências completas, Chromium autorizado e build com acesso às fontes passaram depois. Nenhuma dessas falhas atingiu código, banco ou produção.
- **Revisão:** sem bloqueadores de segurança/compatibilidade. Datas antigas permanecem porque o PATCH omite os campos; a RLS de projetos não muda; migration substitui somente as três validações necessárias e preserva `SECURITY DEFINER`, `search_path=''` e grants restritos.
- **Estado:** nenhuma migration remota, push à main ou deploy. Próxima etapa: checkpoint autorizado em `codex/continuity`; ativação exige autorização específica e ordem SQL antes do front.

## 2026-11-22 18:40 -03:00 — Correção de Relatórios publicada e verificada

- **Autorização e ordem:** o usuário autorizou publicar. Foram relidas as instruções, o checkpoint e as regras atuais do Supabase/Vercel. GitHub confirmou `codex/continuity=2dcc39b` e `main=31837da`; clone limpo, main ancestral, 0 atrás/2 à frente, 13 arquivos esperados, diff-check aprovado, sem credenciais, binários ou dados reais. A migration foi aplicada antes do front.
- **Pré-validação Supabase:** alvo `xammlyxakxrysjrzdbeq`/Comercial INEPAD ACTIVE_HEALTHY. Helper ainda ausente e migration nova ausente. Funções anteriores tinham `SECURITY DEFINER`, `search_path=''` e dependiam de `project_members`; RLS ativo em reports/projects/company_members/project_members. Base atual: 1 empresa, 25 membros ativos, 29 projetos ativos, 0 vínculos, 0 relatórios, 15 Auth, 14 buckets/34.547 objetos e 40 tabelas public. A diferença para os 30 projetos registrados em 20/11 já existia antes desta mudança e foi preservada.
- **Migration:** aplicado somente `comprova_all_active_projects_for_reports`, versão remota `20261122213236`. Pós-validação confirmou helper STABLE interno, três funções substituídas, trigger correto, search_path vazio e grants esperados; `anon` não executa nenhuma e `authenticated` executa somente `submit_report`. Os 29 pares elegíveis de membro com identidade Auth e projeto ativo foram aceitos, zero rejeitados. Os 24 cadastros ativos sem identidade Auth não ganham acesso autenticado. Contagens, RLS, Auth, Storage e public ficaram idênticos; advisors e health não ganharam achado novo.
- **Git/Vercel:** push explícito e fast-forward `31837daa` → `2dcc39ba` em `main`, sem force. Deploy Git `dpl_9UPJpEQ2Mk4t3hU7QJfxX3sv7w4E`, production/Next.js, READY, alias final ativo, sem aliasError e SHA/branch/repositório conferidos. Build terminou em 21 s; aviso não bloqueante informou Node 26 devido ao intervalo amplo `>=22.13.0`, apesar da configuração 24.x.
- **Smoke público seguro:** raiz 307 → `/relatorios`; Login, Relatórios, Configurações, Aprovações e logo 200; GET reports sem sessão 401. Doze bundles públicos: mensagem nova de catálogo presente, texto antigo de vínculo ausente e rótulos Início/Fim do período ausentes. O worker de e-mail não recebeu POST e nenhuma ação autenticada foi executada. Nenhum error/fatal do novo deployment, nenhum cluster de runtime na última hora e zero drains.
- **Limites e continuidade:** não houve relatório, e-mail, comprovante, importação ou mudança em Auth/Storage/public/outros schemas. Homologação autenticada com conta controlada permanece pendente. Este registro e o status serão publicados somente em `codex/continuity`, sem novo push à main/deploy.
## 2026-11-27 13:03 -03:00 — Relatórios passam a ter tela própria (validado localmente)

- Usuário confirmou o defeito observado e autorizou correção/publicação. A lista abria o primeiro relatório abaixo da própria tela; clicar novamente não produzia mudança perceptível.
- Em clone isolado da continuidade `4dc978b`, foi criada a rota `/relatorios/[id]`, com lista e detalhes separados. A inclusão manual e a leitura por IA foram movidas para diálogos próprios; a IA continua permitindo revisar/editar antes de enviar ao relatório.
- Valores editáveis em reais foram centralizados em formato brasileiro com vírgula. A conversão estrita existente continua responsável pelo número enviado ao Supabase.
- `npm.cmd run lint` passou. O build Next/TypeScript passou com configuração fictícia e confirmou 21/21 páginas, incluindo `ƒ /relatorios/[id]`. O teste Chromium sintético passou para navegação, diálogos manual/IA, envio ao relatório, vírgula decimal e regressões anteriores, sem rede de negócio externa.
- Nenhuma alteração de banco, Auth, Storage ou dado remoto. Próxima etapa é publicar a revisão autorizada e fazer smoke público seguro.

## 2026-11-27 13:37 -03:00 — Nova tela de Relatórios publicada e verificada

- Commit `36bbbd94e06a6954a950cb52346357a4dc7f2289` publicado primeiro em `codex/continuity` e depois por fast-forward em `main`, sem force e sem divergência remota.
- Deploy Git `dpl_D4tJNk7SWpX9Yv7FZ3GyP49pn8C4` confirmado READY/production, branch `main`, SHA e repositório corretos, alias final ativo e sem erro de alias.
- Smoke público seguro: `/relatorios` 200; rota dinâmica `/relatorios/<id>` 200; `/api/reports` sem sessão 401 com `Sessão inválida.`. Nenhum error/fatal do novo deployment nos 15 minutos consultados.
- Não foi usada sessão real, não foram criadas despesas ou relatórios e não houve upload, e-mail, migration, alteração de Auth, Storage ou dados. Homologação autenticada pelo usuário é a próxima validação.

## 2026-12-01 20:38 -03:00 — Iniciado rateio entre projetos

- Pedido recebido para permitir múltiplos projetos por relatório, com sugestão de divisão igual e soma obrigatória de 100%.
- O checkout antigo do OneDrive está desatualizado e sujo; foi preservado. Trabalho iniciado em clone limpo de `codex/continuity=1f49872`, com `main=36bbbd9` confirmada remotamente.
- Decisão preliminar: tabela aditiva de rateios no schema `comprova`, backfill 100% dos relatórios existentes e manutenção de `reports.project_id` para compatibilidade. Sugestões fracionárias distribuem o centésimo restante para fechar exatamente 100%.
- Supabase CLI 2.109.1 criou `20261201233645_report_project_allocations.sql`. Nenhum SQL remoto, dado, Auth, Storage, push à main ou deploy foi executado.

## 2026-12-01 20:54 -03:00 — Rateio entre projetos validado localmente

- **Implementação:** `comprova.report_projects` guarda projeto, percentual e ordem. Relatórios antigos recebem 100% no projeto legado. Nova RPC grava rascunho e rateio na mesma transação; submissão valida projetos ativos da empresa e soma exata de 100%. Escrita direta do rateio continua revogada e a leitura segue o acesso ao relatório pai.
- **Interface:** criação e edição aceitam múltiplos projetos, sugerem divisão igual em centésimos e permitem edição com vírgula. Dois projetos geram 50,00/50,00; três geram 33,33/33,33/33,34. Botões de criar, salvar e enviar permanecem bloqueados fora de 100,00%. Aprovações mostra todos os projetos e percentuais.
- **QA:** PGlite 6/6 passou, incluindo backfill, 33,33/33,33/33,34, duplicidade, soma inválida, projeto inativo, RLS e proteção contra exclusão. Chromium sintético passou para catálogo, 50/50, bloqueio em 80% e edição 60/40, além das regressões anteriores. Lint e build Next/TypeScript passaram; build gerou 21/21 páginas com variáveis fictícias.
- **Limites:** nenhuma migration remota, dado, Auth, Storage, push à `main` ou publicação. O teste browser usou Auth/REST/RPC simulados e o SQL foi inteiramente descartável. Próximo gate é sincronizar código e checkpoint somente em `codex/continuity`; ativação no banco e produção depende de nova autorização específica.

## 2026-12-01 20:57 -03:00 — Rateio sincronizado na continuidade

- Publisher autorizado conferiu os 75 caminhos da allowlist, encontrou 14 alterações, recusaria segredo/arquivo privado e confirmou que a ponta remota ainda era `1f49872`. `vercel.json` mantém deploy automático desativado para a branch.
- Commit `e496c6386d2dda263274b8dd6ea27b1556f2b885` publicado somente em `codex/continuity`. `main` permaneceu antes/depois em `36bbbd94e06a6954a950cb52346357a4dc7f2289`.
- Nenhuma migration remota, deploy, dado, Auth ou Storage foi alterado. Próxima ação depende de autorização explícita para aplicar o SQL e publicar o front correspondente em produção, nessa ordem.

## 2026-12-02 09:00 -03:00 — Rateio entre projetos publicado e verificado

- **Supabase:** projeto `xammlyxakxrysjrzdbeq` saudável e migration ausente na pré-validação. Aplicada somente `comprova_report_project_allocations`, versão remota `20261202115714`. Antes/depois: zero relatórios, 29 projetos ativos, zero inativos, 15 usuários Auth e 43 tabelas em `public`. A nova tabela tem RLS, uma policy de leitura, `anon` sem SELECT e `authenticated` apenas com SELECT; INSERT direto permanece negado. RPC autorizada somente a autenticados e funções de trigger sem execução pública. Advisors não apontaram achado ligado aos objetos novos.
- **Concorrência externa:** objetos do Storage passaram de 35.121 para 35.124 durante a janela, embora a migration não contenha operação de Storage. A variação foi registrada e não foi revertida; não há evidência de que pertença a esta entrega.
- **Git:** clone limpo confirmou `main` ancestral, zero commits à esquerda e três à direita, 14 arquivos esperados e diff-check limpo. Fast-forward sem force `36bbbd94` → `0ffb127d`; `main` e continuidade ficaram iguais no código publicado.
- **Vercel:** deployment Git `dpl_CFTCzj3qecF2fy9kysnZQwNjyFf2`, Next.js, produção, READY, SHA/branch/repositório conferidos, alias final ativo e sem aliasError. Smoke: raiz/Relatórios, Login e rota individual responderam 200; API de relatórios sem sessão 401. Bundle final contém os textos de seleção múltipla, soma exata e o contrato `report_projects`.
- **Observabilidade e limites:** zero error/fatal do deployment nos 15 minutos consultados; nenhum drain configurado. Não houve login real, criação de relatório/despesa, upload, e-mail ou alteração manual de Auth/Storage. Homologação autenticada controlada permanece como próxima etapa.
# 2026-12-14 11:20 -03:00 — Falha real de Relatórios diagnosticada

- A homologação autenticada autorizada foi iniciada no domínio de produção com a sessão real já aberta. A tela exibiu erro ao carregar relatórios e ocultou projetos e formas de pagamento; nenhum dado foi criado.
- O banco permaneceu saudável, com 29 projetos ativos, usuário Auth e membro ativo. Logs do Supabase mostraram `GET /rest/v1/reports` com HTTP 300, enquanto `projects` e `payment_methods` responderam 200 para a mesma sessão/empresa.
- A causa é a relação `reports -> projects` ambígua após a criação de `report_projects`. A consulta foi qualificada com `reports_project_id_fkey`, `report_projects_project_id_fkey` e `reports_payment_method_id_fkey`.
- O workspace passou a aplicar os catálogos carregados antes de propagar uma falha exclusiva da lista de relatórios, evitando que uma falha futura esconda opções válidas.
- Teste específico 2/2, ESLint integral, build Next/TypeScript 21/21 e regressão Chromium sintética passaram. O primeiro build sem configuração falhou apenas pela ausência de `.env`; o primeiro Chromium foi bloqueado pelo sandbox e passou fora dele. Commit, push e publicação ainda não ocorreram neste checkpoint.

## 2026-12-14 11:44 -03:00 — Catálogos de Relatórios restaurados em produção

- Commit `67962be2044173b5399d5d46446503a7478c4a3d` foi publicado em `codex/continuity` e promovido por fast-forward a `main`, sem force. Não houve migration ou alteração de dados.
- Vercel `dpl_Vp8ZC1iRQkrFZnsuMsUGbyX1Gg83` ficou READY/production no mesmo SHA. `/relatorios` respondeu 200 e `/api/reports` sem sessão preservou 401.
- Nenhum erro de runtime ou log warning/error/fatal do novo deployment apareceu na janela consultada. A validação visual autenticada não foi concluída porque o Windows bloqueou; nenhum rascunho, despesa, upload ou e-mail foi criado.

## 2026-12-14 14:36 -03:00 — Relatório Aberto, Despesas Avulsas e Percursos concluídos no QA local

- **Interface:** o termo de negócio passou de Rascunho para Relatório Aberto. Detalhes ficam compactos até Editar Detalhes. A caixa de entrada inline saiu e o menu ganhou Despesas Avulsas. Um único Adicionar Despesa oferece Manualmente, Por IA, Lançar Percurso e Atribuir despesas avulsas.
- **Despesas avulsas:** usa a ausência de vínculo em `report_expenses`, sem nova cópia de despesas. A página permite cadastro manual com comprovante opcional/obrigatório segundo a empresa, leitura por IA e consulta das despesas ainda sem relatório.
- **Quilometragem:** migration gerada pela CLI cria `expense_mileage_details`, RLS e RPCs para despesa avulsa manual e percurso. O valor do percurso é recalculado no banco pela política efetiva do membro. A interface aceita distância manual ou seleção de pontos/endereço no Google Maps; a API Routes usa chave exclusiva de servidor.
- **QA:** lint, typecheck, `git diff --check`, build 23/23, Chromium sintético, testes estáticos 3/3 e PGlite 6/6 passaram. O ensaio SQL confirmou avulsa sem relatório e percurso de 10 km a R$ 1,50/km. Falhas intermediárias de `.env`, Google Fonts e porta do mock foram ambientais e corrigidas sem mudar dados reais.
- **Limites:** nenhuma migration remota, variável Vercel, push à main, deploy, Auth, Storage ou dado real foi alterado. O pacote PGlite foi instalado apenas temporariamente em `node_modules`, sem mudança de `package.json`/lockfile. Produção segue no release `67962be`.

## 2026-12-14 14:50 -03:00 — Despesas Avulsas e Percursos publicados e verificados

- **Autorização e Git:** usuário autorizou publicar. `main=67962be` continuava ancestral de `ae4cfc4`; árvore limpa, diff-check aprovado e ponta de continuidade confirmada. Push fast-forward sem force publicou `ae4cfc44fc3796e8822da1a86a2f38c8da566d60` em `main`.
- **Supabase:** alvo confirmado como Comercial INEPAD `xammlyxakxrysjrzdbeq`, ACTIVE_HEALTHY. Aplicada somente `comprova_loose_expenses_and_mileage`, versão remota `20261214174627`. RLS, policy, ACL e `search_path=''` foram validados; escrita direta na tabela continua negada e as RPCs não são executáveis por anônimos.
- **Isolamento:** antes/depois permaneceram 15 usuários Auth, 14 buckets, 36.050 objetos Storage, 45 objetos `public`, 1 relatório, 8 despesas e 8 recibos. A tabela nova iniciou com zero linha. Nenhum dado real, usuário, arquivo, bucket ou objeto de outro schema foi alterado.
- **Vercel:** deployment Git `dpl_8WuQemtSWxoR4aApAN2EyqU4e1x4`, Next.js, production, READY, SHA/branch/repositório corretos e alias final sem erro. Build levou aproximadamente 25 s.
- **Smoke e observabilidade:** raiz, Relatórios, Despesas Avulsas e rota individual responderam 200. GET de relatórios e POST de rotas sem sessão responderam 401. Nenhum warning/error/fatal do novo deployment apareceu nos 30 minutos consultados.
- **Limite conhecido:** nenhuma chave Google foi inventada ou configurada. O percurso manual funciona; mapa e cálculo automático precisam de `GOOGLE_MAPS_ROUTES_API_KEY` e `NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY` restritas. Homologação autenticada com criação controlada permanece pendente.

## 2026-12-15 18:03 -03:00 — Formulários, valores e percursos com paradas validados

- **Ambiente/escopo:** Local/Windows, clone separado da continuidade `a552183`, produção `ae4cfc4` verificada no início. Ajustados os diálogos de lançamento, botões de Relatórios/Avulsas e os valores de despesas manuais e de IA/histórico com entrada numérica e apresentação brasileira.
- **Percurso:** interface mantém origem, até dez paradas e destino final, em ordem, no manual e no Google Maps. O mapa carrega ao selecionar o modo; as sugestões usam Places com sessão por campo. Alterar qualquer ponto invalida o cálculo anterior. A API valida os pontos e exige vínculo ativo antes de usar a Routes API. O relatório exibe o itinerário completo.
- **Banco:** criada localmente com Supabase CLI a migration `20261215204754_comprova_mileage_itinerary.sql`. Nova coluna ordenada e RPC aditiva no schema `comprova`; mantém o fluxo antigo, RLS e autorização, sem tocar Auth, Storage ou outros schemas. Nenhum SQL remoto.
- **Testes:** lint, TypeScript/build 23/23, 11 testes (PostgreSQL PGlite e testes estáticos), `git diff --check` e navegador Chromium desktop/mobile com Auth/REST/RPC/Google simulados passaram. O handler Next real local respondeu 401/400/503 em casos sem sessão, dados inválidos ou chave ausente. A primeira rodada visual detectou o aviso transbordando e o CSS foi corrigido; a segunda detectou mock de histórico que não simulava a junção interna e o fixture foi corrigido; rodada final completa passou. Capturas de QA ficaram fora do Git.
- **Próxima etapa:** checkpoint exclusivamente em `codex/continuity` e produção preservada. Publicar somente com autorização nova, banco antes do front. O mapa e autocomplete reais requerem configuração Google e ainda não foram homologados.
- **Publicador do checkpoint:** a primeira tentativa parou sem push porque o manifesto lista `.env.example` e o scanner corretamente veda cópia de `.env*`. Ajustado o publicador para manter apenas o modelo idêntico já no commit remoto, sem copiá-lo nem adicioná-lo ao índice. Modelo alterado ou qualquer arquivo de configuração privado continua fora da publicação automática.

## 2026-12-15 18:14 -03:00 — Formulários e percursos com paradas publicados

- **Autorização e ordem:** usuário autorizou aplicar a migration e publicar o release; pediu orientações para cadastrar as chaves por conta própria. Base de produção `ae4cfc4`, clone Local/Windows da continuidade `9212741`, árvore limpa e diff verificado. Banco validado antes do push; fast-forward sem force para `main`.
- **Supabase:** Comercial INEPAD (`xammlyxakxrysjrzdbeq`) saudável e com a migration anterior instalada. Aplicada somente `comprova_mileage_itinerary` (versão remota `20261215211124`). Confirmados coluna com default vazio, constraint validada, RLS e policy mantidas, escrita direta negada e nova RPC concedida a `authenticated`, não a `anon`/`public`. Sem achado de advisor nos novos objetos.
- **Isolamento:** antes/depois iguais: 1 percurso histórico (paradas vazias), 1 relatório, 11 despesas, 10 recibos, 15 usuários Auth, 14 buckets, 36.154 arquivos e 45 relações em `public`. Nenhum dado de negócio gravado durante a validação.
- **Deploy:** Git `main=92127418a5c4242a19ea64cd71bb2e8aadb08409`; Vercel `dpl_6JapSUq6WCdEUWkDK8zdgToqiZq7`, Next.js, Production/READY, build de aproximadamente 86 segundos, alias final conferido. Smoke público 6/6 (307 para Relatórios, três páginas 200 e duas APIs 401 sem sessão). Nenhum warning/error/fatal de runtime nos últimos 15 minutos consultados e zero drains.
- **Limites:** duas variáveis Google ausentes segundo consulta de metadados; IPs estáticos de saída não habilitados. Nenhuma chave/configuração alterada nem chamada ao Google real. Próximo passo: administrador configura as duas chaves com restrições, redeploy e teste autenticado de A → B → C sem enviar para aprovação. Checkpoint documental somente na continuidade.

## 2026-12-15 18:42 -03:00 — Piloto Geoapify validado com dados sintéticos

- **Pedido e ambiente:** usuário escolheu o Geoapify para o piloto. Local/Windows, clone separado da continuidade `40ba6be`, produção `9212741` preservada. Sem criação de conta, chave, recurso remoto ou chamada de negócio real.
- **Implementação:** mapa Leaflet com atribuição, busca de endereços no Brasil, seleção de pontos no mapa e cálculo de percurso de carro com até 10 paradas ordenadas. Editar um ponto invalida o cálculo. `GEOAPIFY_API_KEY` fica só no servidor. A API usa origens fixas e solicita apenas dados do percurso; a camada de imagens espaça pedidos. Limite interno de 1.500 créditos estimados/dia, abaixo dos 3.000 divulgados no Free, não é garantia de cobrança do provedor. Modo manual preservado.
- **Banco:** migration local `20261215212755_comprova_geoapify_pilot.sql`, cota atômica e RLS em `comprova`, acesso reservado a membros ativos. A fonte `geoapify` preserva a ordem das paradas e os metros calculados. A estimativa não substitui comprovante obrigatório. Sem modificação de `public`, Auth, Storage ou banco remoto.
- **Testes:** 12 testes de banco descartável e utilitários, lint, build Next/TypeScript 24/24 e regressão Chromium desktop/celular passaram. Chromium testou as rotas HTTP reais locais, mapas, busca, paradas, recálculo, 429 sem solicitação ao provedor e gravação simulada. O build inicial falhou por resolução das fontes no sandbox; depois corrigimos a tipagem da extensão Leaflet. Capturas ficaram temporárias, sem dados reais.
- **Entrega e pendência:** código e checkpoint destinados exclusivamente à branch de continuidade. Homologar com chave Free e migration em ambiente isolado; nenhum deploy, alteração da `main`, chave configurada nem validação do provedor real neste piloto.

## 2026-12-16 12:42 -03:00 — Piloto Geoapify publicado; ativação pendente

- **Autorização e ordem:** usuário solicitou seguir direto para produção. Conferidos GitHub, checkout separado, alvo Supabase e deploy anterior. Conferida a atualização fast-forward sem force. Migração validada antes do push.
- **Supabase:** aplicada somente `comprova_geoapify_pilot` (local `20261215212755`, histórico remoto `20261216153956`). Verificados RLS, grants, fonte nova e histórico preservado. Status positivo para membro ativo, negado para não membro, sem consumir cota. O advisor informa RLS sem política direta para o contador, intencional porque somente a RPC o acessa.
- **Isolamento:** contagens antes/depois iguais: 1 percurso, 1 relatório, 11 despesas, 10 recibos, 15 usuários Auth, 14 buckets, 36.177 objetos Storage e as mesmas 139 relações/dependências de catálogo contadas em `public`. Sem gravações de negócio, Auth ou Storage.
- **Vercel:** `main=e6c8b72c5b4898376126771e6333c14e13df5160`, deployment `dpl_8BXxFCqtwVwwjAHgd36DFJYWehSg`, READY/Production, cerca de 33 s de build, alias confirmado. Smoke público 8/8: redirecionamento, três páginas e quatro recursos de API protegidos pela autenticação. Sem logs agrupados em warning/error/fatal na janela de 15 min consultada; sem drains.
- **Pendência:** chave Geoapify não detectada em Production; cadastrar como Secret e refazer o deploy, depois homologar com roteiro de pontos públicos e sem enviar para aprovação. Nenhuma consulta ao provedor real, despesa criada ou aprovação enviada.

## 2026-12-16 12:44 -03:00 — Redeploy após configurar Geoapify

- **Escopo:** usuário cadastrou `GEOAPIFY_API_KEY` e autorizou redeploy em produção. Conferida apenas a presença do Secret e seu escopo Production, sem ler o valor. `main=e6c8b72` e continuidade `49ee8e2` confirmadas.
- **Vercel:** redeploy `dpl_GNwDEFpf2tuRaKq644n6bW8dVqBL` já concluído e servindo o alias público no momento da inspeção. Mesmo código; criado cerca de 23 s após o cadastro e build de cerca de 44 s. Nenhum redeploy duplicado ou ajuste de configuration executado.
- **Verificação:** smoke público 4/4: Login e Relatórios 200; endpoints GET e POST do mapa retornam 401 sem sessão. Sem warnings, erros ou falhas fatais agrupados na janela consultada de 15 min; sem drains. Nenhum acesso autenticado ao Geoapify nem gravações em banco; próxima ação é calcular origem, parada e destino com a própria conta, sem salvar até conferir.

## 2026-12-16 13:10 -03:00 — Conta Azul: preparação do piloto de leitura

- **Escopo:** guia de implantação recebido; OpenAPI vigente de pessoas/financeiro, documentação de OAuth e limites consultados. Checkout Local/Windows na continuidade `d8a040d`; main `e6c8b72` preservada. Sem usar credenciais do Painel, sem chamadas à conta ERP do INEPAD, sem deploy.
- **Implementação:** OAuth com state descartável vinculado ao navegador e ao administrador, verificação de CNPJ da empresa conectada e armazenamento cifrado por empresa. A migration `20261216160058_comprova_conta_azul_read_only_pilot.sql` protege a conexão com RLS e grants exclusivos do servidor. Renovação serializada com seis minutos de margem e reconexão se o estado do token for incerto.
- **Operação:** a tela consulta catálogos em leitura, com cache de 24 h, intervalo de 06h–06h15 bloqueado para não disputar o processamento do Painel, respeito ao 429 e sem escrever no ERP. Prévia pura por competência usa o colaborador como beneficiário, rateia em centavos e inclui somente o link autenticado. Worker legado não exporta títulos nesta versão.
- **Verificação e ambiente:** TypeScript, lint, verificação de diff e 10 testes locais passaram, incluindo permissões no PGlite e OAuth com respostas simuladas. O lint inicial identificou uma atualização de estado no efeito de inicialização da tela; corrigida e revalidada. Disco ficou sem espaço; removido somente cache Webpack descartável gerado no teste anterior para prosseguir. Não executado build completo nesta etapa. Não houve autorização externa, migração remota, baixa ou envio de título.
- **Pendências:** [configuração da aplicação própria e próximos passos](docs/CONTA-AZUL-PILOTO.md); validar catálogos em conta isolada, vincular categorias/projetos/financeiro e comprovar a busca por referência/reconciliação antes de habilitar qualquer escrita.

## 2026-12-16 21:54 -03:00 — Conta Azul: aprovação final e vencimento D+7

- **Decisão:** usuário pediu conta em aberto após aprovação final e confirmou **uma conta por relatório**, competência na data da aprovação, mesmo se as despesas ocorreram em dias diferentes. Vencimento D+7 (dias corridos, Brasília); sem pagamento ou baixa automática. As capturas foram tratadas como referência visual, não como dados para importar.
- **Implementação local:** migration `20261217005054_comprova_conta_azul_approval_outbox.sql` cria fila transacional e privada por relatório, com referência única, datas calculadas do carimbo de aprovação, e sem retroagir. Prévia gera uma parcela, beneficiário colaborador, descrição detalhada e rateios por categorias/projetos. Produção e ERP preservados.
- **Testes e limites:** 17 testes locais passaram, incluindo aprovação parcial/final, rejeição, modalidade não reembolsável, tentativa repetida, permissões, composição do título e virada de ano. Build Next/TypeScript 25/25 e smoke HTTP local com configuração fictícia passaram. Nenhum registro financeiro, autorização OAuth real ou migração remota feita.
- **Pendência:** conta pagadora e mapeamentos do Financeiro, homologação com conta própria, implementação e comprovação do consumo da fila e reconciliação por referência/ID antes de qualquer envio ao ERP.

## 2026-12-22 15:21 -03:00 — Conta Azul: tela de vínculos e prévia isolada

- **Escopo:** preparar os quatro vínculos para teste, sem alterar produção, homologar com dados reais ou ativar envio. Clone Local/Windows separado na continuidade `f2bed66`. Checkout original não alterado.
- **Aplicação:** tela de conta financeira, tipo de despesa → categoria, projeto → centro de custo e colaborador → fornecedor. Catálogo GET inclui Caixinhas e fornecedores; somente ID e nome são expostos para estes. API do administrador valida fontes ativas da empresa, IDs do catálogo e revisão de conexão. A migration aditiva `20261222165207_comprova_conta_azul_mappings.sql` protege os dados por RLS e grants, e a gravação atômica revalida empresa, administrador e versão do catálogo. Sem worker externo, pagamento, baixa ou migração remota.
- **Validação:** 10 testes Node, 2 testes PostgreSQL descartáveis (autorização, vínculos, troca de empresa e atomicidade) e 1 cenário Chromium passaram. O cenário verifica os 4 vínculos, gravação/recarga, celular, zero saídas HTTP e a versão portátil; o primeiro ensaio falhou porque a fixture não servia a URL com query e foi corrigido. ESLint, TypeScript, build 25/25 e diff passaram.
- **Ambiente:** Preview do app não comprova separação, e nenhum banco de homologação separado foi encontrado. Publicado só o HTML fictício em projeto Vercel isolado, sem Git ou backend. O primeiro deploy recebeu a classificação padrão do projeto de demonstração; a entrega usa `dpl_3PB2i8RSTRvDspTfXhff7BCc55mq` READY/staging. A Vercel exige login para a URL; a consulta autorizada devolveu HTTP 200 com a interface e CSP sem rede. Projeto real reconfirmado no mesmo deploy `dpl_GNwDEFpf2tuRaKq644n6bW8dVqBL`, SHA `e6c8b72`.
- **Continuidade:** primeira tentativa do publisher parou antes do commit devido à extensão HTML. A exceção foi limitada ao caminho exato do template sintético revisado; os artefatos de build e outros HTML permanecem fora da lista, e a checagem de conteúdo permanece ativa.
- **Ajuste de portabilidade:** a geração do HTML normaliza também o template antes de remover as tags de recursos externos, para aceitar checkouts com CRLF. Primeiro checkpoint confirmado em `a6c73c9`, com `main` intacta.
- **Próximo passo:** validar a tela com o usuário. Para homologação autenticada, configurar banco e OAuth exclusivos de teste e comprovar leitura da conta correta e persistência dos quatro vínculos, sem habilitar envio ou baixa.

## 2026-12-22 15:39 -03:00 — Preparação da homologação conectada à Conta Azul

- **Escopo:** o usuário validou a prévia fictícia e autorizou preparar banco e OAuth separados para consultar e mapear o mesmo ERP de teste, sem produção e sem exportação. Clone Local/Windows em `774f264`, produção reconfirmada em `e6c8b72`.
- **OAuth:** app DEV usa a URI fixa do portal; versão de homologação permite concluir o retorno manualmente na tela autenticada, sem guardar código no navegador nem expor segredo. O servidor recusa origem, Supabase ou CNPJ divergente e exige o administrador, cookie e estado de uso único. A troca e a renovação são de autenticação; nenhuma chamada de escrita financeira foi acrescentada.
- **Banco:** a lista versionada contém 23 migrations, exclui os SQL do legado `public` e do override da Data API compartilhada. Novo grant limitado a `companies.id,tax_id` para `service_role`. Instalação limpa, separação de papéis e persistência de vínculos confirmadas em banco descartável. Nenhuma migration ou criação de projeto Supabase remota executada; organização e custo aguardam decisão.
- **Vercel:** o projeto separado `inepad-reembolso-homologacao` não tem vínculo Git e requer login em todos os deploys. Foram configuradas apenas a origem e a chave de cifragem exclusiva no Preview, sem ler ou mostrar o valor. O primeiro ensaio de página provisória falhou porque o projeto forçava build Next; corrigido o preset apenas no projeto novo. O deploy `dpl_12aeE3Ld4mXzmJqQPQ6rsriktKbU` ficou READY/staging e contém apenas uma página estática de aviso, não o aplicativo conectado. Nenhuma alteração no site real.
- **Validação:** 13 testes Node e 4 testes PostgreSQL descartáveis passaram. A tentativa de instalar dependências offline falhou por ausência de um pacote em cache; a instalação fixada pelo lockfile funcionou com a dependência disponível. Sem testar credenciais, empresa ou dados reais em homologação nesta etapa.
- **Próximo passo:** confirmar organização e custo antes de criar um Supabase novo; aplicar a lista somente nele e preparar o deploy Next.js no staging protegido, com os segredos do app DEV inseridos diretamente no painel. Consulte [o roteiro de homologação](docs/CONTA-AZUL-HOMOLOGACAO.md).
- **Organização/custo (atualização):** usuário escolheu Eduardo INEPAD. A estimativa retornada pelo Supabase foi de US$ 10/mês para um novo projeto. O custo não foi aceito ainda; não foi feito o provisionamento nem alterado o projeto Comercial INEPAD.

## 2026-12-22 21:58 -03:00 — Isolamento do banco reafirmado

- **Decisão:** usuário esclareceu que INEPAD Reembolso/COMPROVA é o schema `comprova` no projeto compartilhado existente. O schema abriga o sistema produtivo; não se tornou destino de teste. Não foi criado projeto Supabase, não houve cobrança confirmada, e não houve mudanças no banco compartilhado.
- **Alternativa:** documentação oficial exige runtime de containers para o Supabase local em Windows. Nesta máquina não foram encontrados Docker/Podman e o Windows informou que o WSL não está instalado. Não foi feita instalação global. Opções em aberto: instalar runtime local autorizado ou escolher uma organização Free com vaga e projeto isolado. O destino Vercel provisionado continua só com página provisória sem backend.
- **Validação da retomada:** ESLint, TypeScript, 13 testes Node e o smoke do build passaram. Login local HTTP 200; rota manual sem configuração HTTP 404; nenhum pedido ao ERP.
- **Transferência:** push de continuidade bloqueado antes de iniciar pela revisão de permissões devido ao destino público. A versão e o checkpoint foram preservados localmente; publicação pendente de autorização explícita.

## 2026-12-22 22:12 -03:00 — Schema privado criado para a homologação Conta Azul

- **Autorização:** criar um schema dedicado no Comercial INEPAD e preparar o OAuth DEV sem alterações em `comprova` ou envio. Nenhum novo projeto Supabase foi criado.
- **Aplicação:** `20261223010536_comprova_homologacao_conta_azul_private.sql` publicada apenas como migration remota `20261223011021` no destino autorizado. Duas tabelas com FORCE RLS, duas roles exclusivas e inicialmente NOLOGIN, uma linha vazia de configuração. Sem Auth/Storage, Data API ou cópia de dados.
- **Inventário comparativo:** metadados de relações, rotinas e políticas de `comprova`, de configuração do autenticador e dos buckets mantiveram a mesma impressão. Projeto web produtivo permanece em `e6c8b72`. Teste de SQL em PostgreSQL descartável confirmou grants e RLS.
- **Bloqueio defensivo:** no projeto compartilhado o papel PostgreSQL herdaria permissões de `PUBLIC` fora do schema de teste; por isso a conexão direta não foi ativada e nenhuma senha/DSN foi criada. OAuth segue desconectado, com 0 tokens e 0 vínculos. Alterar ACL de outros sistemas não está autorizado.
- **Próximo passo:** decidir se autoriza expor somente o schema novo na Data API, preservando a lista existente e limitando o acesso a um usuário de homologação. Portar o piloto para essa via antes de cadastrar o app DEV; não publicar a tentativa de acesso direto.

## 2026-12-23 14:53 -03:00 — Controle de leitura da homologação em teste local

- **Mudança local:** migration `20261223175251_comprova_homologacao_data_api_gate.sql`, teste descartável e atualização do guia/lista de continuidade. O controle recusa acessos até provisionar o operador, exige identidade conhecida e credencial do servidor e limita a seleção a metadados e vínculos. Não fornece acesso direto aos tokens nem alteração de dados.
- **Testes:** 2/2 testes PostgreSQL descartáveis afirmaram que o esquema básico e o controle respeitam as permissões esperadas. Sessão sem credencial, identidade errada e usuário anônimo não leem; condições corretas leem apenas a seleção permitida e não gravam. As tabelas vizinhas e o override de API do fixture permaneceram iguais. A validação local não reproduz a camada HTTP real.
- **Consulta remota não mutante:** novo schema presente; controle novo não aplicado; login direto e exposição no override continuam desligados; OAuth desconectado. Não houve alteração de banco, configuração compartilhada, deploy, chamadas ao Conta Azul ou envio de lançamentos nesta etapa.
- **Retomada:** obter autorização específica para a única adição na lista compartilhada; adaptar a persistência do app de teste sem usar login PostgreSQL direto nem credencial compartilhada. Mudanças locais, sincronização pendente (consulta Git por DNS indisponível e publicação pública não reautorizada).

## 2026-12-23 15:43 -03:00 — Data API de homologação habilitada; OAuth aguardando conta DEV

- **Autorização:** somente acréscimo de `comprova_homologacao` à Data API do Comercial INEPAD, preparação do OAuth de teste e envio desligado.
- **Migrations remotas:** gate de leitura `20261223183914`, exposição por apêndice `20261223184040`, persistência OAuth `20261223184209`. Primeira tentativa do gate foi revertida; ajuste transitório para transferência do dono da função em PostgreSQL gerenciado preserva a associação original da role. Sem reset da lista nem alterações de permissões em schemas vizinhos.
- **Verificação ao vivo:** lista após mudança igual à anterior com uma única adição; impressões de outras configurações da API e de grants/RLS/políticas existentes iguais. Login dedicado desativado. Teste em transação descartada negou o acesso a outra identidade e validou a resposta protegida sem devolver tokens. OAuth desconectado e nenhum operador persistido nesse teste.
- **Código e QA:** o Preview usa somente as operações de banco dedicadas à homologação, com usuário e segredo do servidor, sem Service Role. PGlite 4/4 e Node 9/9 (incluindo origem do Preview, erro de empresa, replay, refresh, catálogo e concorrência de vínculo). Produção Vercel continua em `e6c8b72`. Chave pública de login cadastrada só no Preview do projeto de teste; não acessamos a API do Conta Azul ou criamos títulos.
- **Próxima ação:** concluir preparação do Preview protegido, identificar o login existente autorizado e obter a configuração DEV pelo painel protegido. Autorizar no ERP de teste, verificar o catálogo e os vínculos. Sem publicação GitHub neste checkpoint.
- **Preview:** pacote autocontido de dez arquivos, sem configurações reais, validado por build independente. Vercel `dpl_9qefdnXsGDHNveUWsLpQSGW8jUyM` READY/staging no projeto isolado, sem promoção e com proteção Vercel de todos os deploys mantida. Login indicado não foi encontrado no Auth do aplicativo; nenhuma conta foi criada nem alterada.

## 2026-12-24 20:35 -03:00 — Operador confirmado e associação de teste provisionada

- O usuário autorizou o login existente utilizado no COMPROVA e pediu seguir com a Conta Azul DEV. O perfil existente foi verificado; não foi criado ou alterado em Auth. Somente a associação privada no schema de homologação foi gravada, junto à configuração interna exclusiva no Preview do projeto isolado.
- Verificação no destino confirmou operador único, associação coerente, ausência de tokens e vínculos e login direto desabilitado. Produção continua na mesma revisão e deployment; não houve transações financeiras ou chamadas à Conta Azul.
- A Vercel confirmou os nomes dos segredos internos, mas não listou as três variáveis do ERP no Preview, nem por nome nem por ID do projeto. Não publicar novo build até confirmar essas configurações. O passo final precisa do consentimento do operador no ERP DEV; nenhuma credencial ou informação pessoal foi escrita neste registro.

## 2026-12-26 22:28 -03:00 — Homologação Conta Azul por identidade da empresa, sem CNPJ

- A conta fictícia não tem CNPJ cadastrado. O usuário autorizou identificar pelo ID da Conta Azul e confirmou as duas chaves no Preview. O inventário inicial as encontrou no destino Production do projeto isolado; o usuário corrigiu, e as duas passaram a aparecer como Secret somente no Preview, sem leitura dos valores.
- O consentimento inicial retorna somente o ID da empresa e não persiste conexões/tokens nem consulta cadastros. O segundo consentimento, após fixar o ID confirmado, recusa um ID diferente antes de qualquer persistência ou consulta. A rota financeira continua inexistente.
- Migração local `20261227012258` aplicada no Comercial INEPAD com versão remota `20261227012729`, somente em `comprova_homologacao`. Operador, permissões vizinhas, buckets e lista da Data API verificados. OAuth continua desconectado.
- Testes locais: 6/6 PostgreSQL, 11/11 Node, build Next e diff limpo. Preview protegido `dpl_ANpgoucgVFoFawVaMMoaeKjTfPPc` confirmado READY/staging. Nenhum pedido real ao ERP, envio de lançamentos, push ao GitHub ou deploy do COMPROVA de produção.

## 2026-12-26 22:44 -03:00 — Office 365 preparado exclusivamente para homologação

- Confirmada a identidade corporativa já vinculada ao Azure e constatado que a URL de retorno do Preview não está na lista compartilhada. Nenhuma senha foi redefinida, o operador de homologação ainda é o anterior e OAuth do ERP segue desconectado.
- Código local do Preview usa o Azure existente, retorno exato, verificação PKCE e sessão em memória. Testes: 16/16 Node, build Next e diff check. O endereço de teste foi reservado na Vercel e verificado no projeto protegido, sobre o staging prévio. O deploy de produção não mudou.
- **Pendente:** liberação específica da URL de retorno no Auth compartilhado, ativação só no Preview, troca do operador HML e teste pelo usuário. Não alterar senhas, Site URL, provedor Azure, outros endereços, produção ou envio de lançamentos.

## 2026-12-26 22:49 -03:00 — Preview Office 365 publicado

- A inclusão exata do retorno no Supabase foi confirmada pelo usuário; não foi feita nova alteração no painel de Auth. Após 16/16 testes locais e verificação do pacote, configuradas apenas as variáveis do Preview e publicado o staging `dpl_3B6AKxygyKDSiyWi8wk6v4qpJWLh`, verificado READY com proteção Vercel mantida.
- O endereço fixo de teste aponta para esse staging. No schema `comprova_homologacao` foi alterada apenas a associação do operador, comprovadamente única e vinculada à conta corporativa já existente no Azure. Nenhum dado de Auth, senha ou outro schema foi alterado.
- O alias de produção manteve o mesmo deployment e revisão `e6c8b72`. ERP DEV desconectado, sem envio ou vínculos; falta o usuário fazer login e identificar a empresa fictícia. Nenhuma credencial foi exibida e não houve push.

## 2026-12-27 22:35 -03:00 — ID do ERP DEV fixado no Preview

- Operador informou o ID exibido na identificação. A configuração `HML_CA_TEST_COMPANY_ID` foi criada de forma privativa apenas no Preview, sem registrar o valor no repositório.
- Testes locais 16/16; staging `dpl_EerpizcS1DynSLFGqKDhZh6KsAgn` READY, com os 11 arquivos-fonte idênticos aos do Preview Office anterior. Confirmados alias de teste e proteção do projeto. Alias de produção, deployment e revisão `e6c8b72` não mudaram.
- O banco verificou ERP desconectado, sem tokens ou vínculos, e operador corporativo único. Nenhuma alteração no banco, push ou envio. Falta consentimento final e teste de consulta pelo usuário.

## 2026-12-27 23:04 -03:00 — Paginação dos cadastros DEV corrigida só no Preview

- Operador confirmou autorização e mostrou o erro do antigo limite de dez páginas. O banco confirmou a empresa DEV já conectada, sem catálogo completo nem vínculos. A lista que excedeu o corte ainda não foi confirmada pela consulta real.
- Política, rota e tela isoladas consultam cada lista até validar o fim, mostram contagens e listas que passaram de dez páginas e informam lista/página em falhas. Limites de duração, tamanho, total inconsistente, duplicidade e restrição de frequência abortam sem gravar listas parciais. A gravação atômica ocorre uma única vez, após as quatro listas completas.
- Migração local `20261228015730` aplicada como `20261228020224` apenas para a renovação de bloqueio em `comprova_homologacao`. Permissões de schemas vizinhos, Data API, buckets e estado da conexão iguais; sem grants anônimos, de service role ou login direto.
- QA: 32/32 testes Node (incluindo 11 páginas e falha na última lista), 4/4 PostgreSQL descartável, build standalone e diff check. O deploy de teste `dpl_Fv5g3TGSawL6PtcgUwDKWTsdLeL4` ficou READY/staging, com 11 fontes idênticas ao pacote local, confirmação do alias e proteção Vercel mantida. Produção permaneceu em `e6c8b72`.
- Sem requisição autenticada ao ERP nesta etapa, envio ou push. DNS do GitHub indisponível. Próximo passo é o operador repetir **Consultar cadastros** no Preview para verificar as listas DEV e depois testar os vínculos.

## 2026-12-28 07:38 -03:00 — Catálogo e vínculos confirmados no Preview

- O teste do operador completou as quatro listas; Fornecedores ultrapassou o corte antigo com 15 páginas. Consulta em leitura ao schema de homologação confirmou o catálogo integral e os vínculos de conta pagadora, categoria, projeto e fornecedor.
- O vínculo de categoria usa o nome sem o sufixo “- TESTE”; o catálogo consultado não contém a variante exata. Nenhum cadastro, vínculo ou configuração foi modificado pela verificação.
- Próximo passo: preparar a validação da prévia de conta em aberto com dados fictícios. Nenhum envio, deploy, migração, mudança em produção ou push nesta verificação.

## 2026-12-28 07:44 -03:00 — Simulação de uma conta em aberto publicada apenas no Preview

- Novo módulo de simulação, seção e estilos no app isolado. O botão lê exclusivamente o estado salvo do Preview, ignora seleções não salvas e bloqueia a simulação se algum dos quatro vínculos deixar de existir no catálogo. Não cria relatório, título, pagamento, fila ou nova ação de backend.
- Relatório fictício `HML-0001` para conferir fornecedor, conta, categoria e centro de custo, com competência no dia da aprovação final em Brasília e sete dias corridos até o vencimento, inclusive na virada do ano.
- QA: 36/36 testes Node do Preview, 8/8 do piloto, 1/1 Chromium móvel com rede externa bloqueada e build Next standalone, além de `git diff --check`. O teste de navegador cobriu uma única leitura por clique, saldo integral, seleção não salva, vínculo ausente e nenhuma escrita. Uso da sessão real do operador ainda não foi testado nessa publicação.
- `dpl_8JmYdSqqhLw6JQtEw25tCFA1x64J` READY/staging, 12 fontes conferidas e alias apontando somente ao projeto protegido. Deployment e revisão de produção iguais antes/depois; conexão, catálogo e quatro vínculos intactos. Sem migração, mudanças de variáveis, chamadas ao Conta Azul ou push. GitHub indisponível por DNS.

## 2026-12-28 07:56 -03:00 — Operador verificou a prévia no Preview publicado

- A captura do operador mostrou o relatório fictício em aberto com os quatro vínculos, competência na aprovação final em Brasília, vencimento sete dias corridos depois e valor integral em aberto. A tela confirma que a operação foi uma simulação.
- Não foi realizado teste de criação de título no ERP. Mantidos envio automático desativado e produção fora de escopo. Apenas checkpoint, status e histórico foram atualizados localmente.

## 2026-12-28 14:02 -03:00 — Título manual fictício em aberto confirmado na Conta Azul DEV

- Destino: sessão com usuário temporário confirmada pelo operador; interface do ERP em período de teste, com cadastros DEV já existentes. A lista de Contas a pagar começou vazia. Não houve mudança no Preview ou na produção.
- O formulário inicialmente recusou dois salvamentos com erro genérico. Conferida a ausência de registro entre tentativas. A entrada direta pelo teclado ativou o recálculo do valor da parcela e o formulário foi salvo com Pago, Agendado e repetição desligados.
- Reconciliação em lista recarregada: uma única linha `HML-0001` em janeiro de 2027, status **Em Aberto**, R$ 16,06 total e em aberto, R$ 0,00 pagos. Vencimento 07/01/2027. Não houve baixa, agendamento ou envio da integração.
- O teste foi manual e evidenciou divergência entre os cadastros DEV e os que constam no Preview. A escrita pela API fica pendente de confirmação e alinhamento da empresa autorizada; não reutilizar essa referência em novo envio. Documentação local, sem push.

## 2026-12-28 14:11 -03:00 — Conexão divergente isolada; Preview preparado para identificar o ERP DEV

- Verificação inicial confirmou que nenhum dos quatro alvos do ERP temporário aparecia no catálogo do Preview. Removida a sessão antiga ociosa e seu catálogo do único registro de `comprova_homologacao`, com proteção de revisão. Os vínculos antigos ficaram preservados e inacessíveis à consulta do Preview.
- A nova política ignora a configuração legada e só aceita o identificador em `HML_CA_VERIFIED_DEV_COMPANY_ID`. Sem ele, devolve o ID após consentimento sem gravar tokens nem ler cadastros. A tentativa de edição de metadado da chave antiga foi recusada e o inventário confirmou nenhuma alteração de variáveis. Não houve DDL nem revogação de acesso no provedor.
- 37/37 testes Node, 4/4 PostgreSQL descartável, build Next e diff check passaram. `dpl_FYXgUhQ3jRa1Yz9LZKavyHhG46A3` READY/staging, 12 fontes verificadas, alias e proteção confirmados. Produção permanece na mesma revisão e deployment. Sem chamada ao ERP, lançamento, alteração do título existente ou push.
- Pendente identificação OAuth com usuário temporário; depois fixar o novo ID, conectar e conferir os quatro cadastros antes de substituir vínculos. Manter envio automático desligado.

## 2026-12-28 14:17 -03:00 — Identificador do ERP temporário fixado só no Preview

- O operador informou apenas o identificador retornado pela identificação OAuth. Adicionado `HML_CA_VERIFIED_DEV_COMPANY_ID` em Preview no projeto isolado; sem registrar seu valor ou ler segredos. Inventário por metadados confirmou as demais variáveis intactas.
- 4/4 testes de configuração e isolamento passaram. Publicação `dpl_4kqDDQ4XLrSycTdpvQS3M7zVS2aQ` READY/staging, 12 fontes iguais ao Preview de identificação. Alias protegido confirmado no staging; produção no mesmo deployment e revisão.
- Homologação segue desconectada e sem catálogo, sem escrita no banco, no ERP ou envio nesta etapa. Falta consentimento final e verificação dos quatro vínculos. `HML-0001` não foi alterado ou recriado. Sem push; sincronização pendente.

## 2026-12-29 10:01 -03:00 — Catálogo DEV confirmado e quatro vínculos salvos

- Após consentimento e consulta do operador, o banco de homologação confirmou a empresa temporária fixada e correspondência única para conta pagadora, categoria, centro de custo e fornecedor. Não foram consultadas credenciais ou linhas de outros cadastros.
- O formulário do Preview salvou os quatro vínculos juntos. A verificação em leitura após o salvamento confirmou os quatro persistidos e a mesma revisão do catálogo. Não houve deploy, mudança em produção, escrita no ERP nem ativação de envio. `HML-0001` ficou intacto.
- Próximo passo é preparar uma consulta em leitura pela integração para reconciliar `HML-0001`. Não testar criação de título sem autorização separada. Documentação local, sem push.

## 2026-12-29 10:08 -03:00 — Consulta somente leitura do HML-0001 publicada no Preview

- Adicionada consulta explícita à referência fixa no app de homologação. Confere OAuth, empresa e vínculos DEV antes de chamar GET financeiro. Verifica paginação e integridade dos valores, recusa duplicidade e devolve somente campos do título, sem IDs do ERP.
- Passaram 49 testes locais e um teste direcionado de renovação, build Next e diff check; proteção contra empresa diferente, resultado incompleto, consulta arbitrária e escrita financeira exercitada em fixtures.
- `dpl_8swdDtYiVhitD3KrJ7YANwgwkCEa` READY/staging, 13 fontes conferidas, alias de Preview atualizado. Ambiente de produção, configurações e vínculos intocados; nenhuma gravação financeira ou push. Validação autenticada em aberto.

## 2026-12-29 10:10 -03:00 — HML-0001 reconciliado em leitura via API da Conta Azul DEV

- No Preview autenticado, o botão de consulta de título existente encontrou uma única parcela em aberto. Retorno do ERP: total e saldo R$ 16,06, pago R$ 0,00, competência 31/12/2026 e vencimento 07/01/2027. A evidência veio da integração, não da simulação nem da tela manual.
- Checagem após a consulta confirmou renovação do acesso OAuth sem alteração de catálogo ou vínculos. Produção mantém deployment e revisão; não houve recriação, baixa, agendamento, ativação do envio ou push.

## 2026-12-29 10:20 -03:00 — HML-0002 enviado exatamente uma vez via Preview

- Escopo explicitamente autorizado: criar um único título fictício na conta temporária, sem alterar HML-0001, pagar, ativar envio automático ou alterar produção. Local/Windows, base `codex/continuity=774f264`; somente exemplos de homologação, pacote, lista de continuidade e documentação desta microetapa.
- A ação manual exige operador autorizado, projeto/alias Preview, identidade DEV verificada e os quatro vínculos fictícios salvos. Consulta a referência antes de criar, consome a revisão esperada em operação atômica preservando os valores dos vínculos, consulta novamente antes da única requisição de escrita e reconcilia por leitura após a tentativa. Sem reenvio em resposta ambígua. A autorização da revisão tinha prazo e foi desativada ao concluir.
- 63 testes Node e browser sintético passaram, incluindo ausência, duplicidade, clique duplo, falha/resultado incerto e compatibilidade da leitura de HML-0001. PostgreSQL descartável não executado por dependência local ausente; sem migração. `dpl_5QQGnZeSCfP4WaxLj71n5rP3VfQB` READY/staging, 15 arquivos conferidos e alias protegido.
- O Preview autenticado consultou HML-0002 e não encontrou registro no período. A ação manual foi executada uma vez e a integração confirmou recibo de criação e uma única parcela **Em aberto**: R$ 16,06 total/saldo, R$ 0,00 pagos, competência 31/12/2026, vencimento 07/01/2027. Consulta do banco confirmou revisão consumida, o mesmo catálogo e os quatro vínculos preservados. HML-0001 não foi alterado; produção no mesmo deployment; sem baixa, agendamento ou envio automático.
- Sincronização pendente: GitHub sem DNS, trabalho registrado localmente, sem commit/push. Não rearmar nem repetir este título. Eventual teste do fluxo automático é uma tarefa separada.

## 2026-12-29 15:24 -03:00 — priorização da etapa final de produção

- Pedido mais recente substituiu o teste HML-0003 pela programação final. Nenhum relatório HML-0003 foi aprovado no Preview nem enviado ao ERP. A aprovação final no código versionado só insere um registro por relatório na fila; ainda não existe processamento conectado ao ERP.
- Novo `lib/conta-azul-payable-dispatch.ts` reutiliza o planejador, compara os dados da aprovação e as datas com a fila, exige verificação da empresa e corte de ativação, exige uma reserva persistente antes de qualquer envio e faz consulta antes e depois sem repetir escrita incerta. As implementações dos adaptadores de reserva/ERP e o agendamento permanecem pendentes. Nenhum arquivo de homologação alterado nesta etapa.
- 12 testes direcionados passaram; checagem TypeScript estrita do novo módulo e `git diff --check` passaram. Sem build completo, migração, execução do ERP ou deploy. Metadados Vercel não listam variáveis da Conta Azul no projeto de produção. O conector GitHub confirmou `main=e6c8b72`, que corresponde ao deployment ativo, e `codex/continuity=774f264`; git local não resolveu o DNS. A documentação e o código desta etapa ainda não foram publicados no GitHub.

## 2026-12-29 15:46 -03:00 — verificação da configuração inicial de produção

- Três variáveis da Conta Azul verificadas por metadados, somente Production, sem ler valores. O deployment ativo continua em `e6c8b72`, com novo ID `dpl_GgUR9RZAX6xiUFU6x9bweWqEnBNz`. Rotas OAuth existem nessa revisão; as configurações de acesso do servidor ao banco e criptografia não aparecem na listagem do projeto.
- Inventário em leitura detectou ausência das tabelas de OAuth, vínculos e fila no schema `comprova`. Pré-requisitos de cadastros presentes, sem reportar CNPJ ou dados pessoais. As três migrations de conexão/vínculos e acesso restrito ao CNPJ são a etapa proposta; a fila fica fora dessa autorização. Testes locais PostgreSQL descartável da conexão e dos vínculos 2/2 passaram.
- Nenhum DDL, deployment, autorização OAuth ou lançamento executado. GitHub confirmou a mesma branch de continuidade; publicação da documentação segue pendente por DNS local.

## 2026-12-29 15:50 -03:00 — conexão e vínculos aplicados no banco de produção

- Autorização explícita limitada ao schema `comprova`. O pacote de `20261216160058`, `20261222165207` e `20261222183302` foi aplicado como uma única operação atômica registrada em `20261229185002`. O pacote exato passou em PostgreSQL descartável com rollback forçado e proteção de reexecução. Sem fila de aprovação, alterações em credenciais, registros do ERP ou deployment.
- No alvo: tabelas com RLS e acesso de cliente comum bloqueado, função de vínculos somente para o servidor, acesso de leitura aos campos necessários sem conceder atualização da empresa. Tabelas novas vazias, cadastros e contagens preservados; catálogo/ACL dos schemas protegidos sem diferenças. Reversão futura exigiria autorização e inspeção de dependências antes de remover exclusivamente as estruturas/grants introduzidos.
- Produção continua com as três variáveis OAuth da Conta Azul, sem as duas configurações privadas exigidas para acessar o banco e guardar os tokens. A conexão real permanece pendente de configuração do servidor e redeploy. O envio permanece desligado. Documentação local, sem push.

## 2026-12-29 15:58 -03:00 — segredos do servidor confirmados em Production

- Operador salvou as duas variáveis restantes. Listagem por metadados confirmou as cinco somente em Production e com tipo secreto. O deploy ativo `dpl_GgUR9RZAX6xiUFU6x9bweWqEnBNz` tem o código `e6c8b72` e foi criado antes das duas últimas variáveis. Nenhum valor de chave foi lido ou registrado.
- GitHub confirmou `codex/continuity=774f264`. Nenhum redeploy, OAuth, baixa ou envio executado nesta etapa. Próximo passo, quando autorizado: redeploy da mesma versão de produção; confirmação da conexão e consulta aos cadastros sem lançar contas a pagar.

## 2026-12-29 16:01 -03:00 — mesma versão republicada; painel antigo ainda bloqueia conexão

- Escopo autorizado: republicar a mesma versão, sem modificação de código, pagamento ou envio automático. Antes de disparar uma publicação, a Vercel já mostrou o domínio ativo em `dpl_8fX85jJhaGMTdfdts5JsrGAFr64y` READY, origem redeploy, mesmo SHA `e6c8b72` e criado depois da última variável. Não recriamos esse deploy nem aplicamos migrações. Página inicial HTTP 200; status sem sessão HTTP 401; consulta das rotas não mostrou erros de execução desde a publicação. A API não retornou árvore do deployment; SHA confirmado nos metadados e GitHub.
- Inspeção da revisão igual à publicada mostra painel Conta Azul informativo e sem botão, com rotas legadas que usam `integration_connections`. A comparação com `codex/continuity=774f264` identificou interface e API de catálogo por empresa como mudanças ainda não publicadas. Assim, não instruímos a autorização do OAuth na configuração antiga.
- Pendente autorizar a publicação isolada do modo de conexão e consulta/vínculos. Não habilitar fila ou emissão de contas a pagar no ERP. Documentação local, sem push.

## 2026-12-29 — conexão e consulta da Conta Azul publicadas em produção

- Autorização específica para tela/rotas da conexão e consulta no projeto principal, sem envio automático, contas a pagar ou baixa. A revisão-base ativa `e6c8b72` e `774f264` de continuidade foram comparadas; o pacote de runtime reaproveitou a base equivalente dessa revisão e restringiu os recortes à interface e rotas dessa integração. A edição de vínculos ficou de fora. A antiga rota de exportação foi mantida bloqueada, sem operação financeira. Não houve alteração em GitHub, variáveis, Supabase ou Conta Azul.
- Compilação original local bloqueada pelo DNS das fontes. Com fontes simuladas e configurações fictícias (não incluídas no deploy), o build Next/TypeScript passou; verificações locais de OAuth, CNPJ, catálogo e recusa de endpoint financeiro passaram. Manifesto SHA-256 `4ed918bd1ddd0a79d1e2d74e5c3cb02bae817a8058041efe216c8785e5454518`; os 92 caminhos e hashes coincidem com o pacote da Vercel.
- Produção `dpl_6LsgUmhN7z9B3LoxCaYfPf2ULzyB` READY, domínio oficial confirmado. HTTP 200 início e configurações, 401 sem sessão no status, 405 GET do catálogo e 404 da API de edição de vínculos. Retorno OAuth sem estado chegou a Configurações sem iniciar consentimento; as rotas checadas não registraram erros no período. Próxima ação é o administrador conectar a empresa e consultar seus cadastros; não considerar conexão validada ainda. Nenhum lançamento, baixa ou envio automático.

## 2026-12-29 — edição de vínculos do Conta Azul publicada em produção

- Operador conectou a empresa real e consultou os cadastros. Como autorizado, apenas cinco fontes da revisão limpa `774f264` mudaram no runtime: painel e estilos, editor, validador e API GET/PUT de vínculos. Exportação bloqueada permaneceu idêntica. Concessões do banco e variáveis não mudaram.
- Quatro testes de validação de dados/permissões e banco descartável passaram; build Next/TypeScript local com fixtures e build remoto também passaram. Produção `dpl_91f6HvqS59LmwbeStfH318HDJpPq` READY; 96 hashes de fontes confirmados, manifesto SHA-256 `e04b5d4a1276011aae7bff135a12cb938e3cbada4955d4011b6b3f92b9a73835`; alias oficial, HTTP 200 em Configurações e HTTP 401 sem sessão em vínculos. Nenhum erro nas rotas consultadas.
- O catálogo e o horário da consulta permaneceram idênticos, sem gravação de vínculos no teste real. Nenhuma conta a pagar, baixa, migração, chamada de envio, mudança de credenciais ou habilitação da fila. Operador deve escolher e salvar os vínculos. Documentação local, sem push.

## 2026-12-29 16:45 -03:00 — conta pagadora e beneficiário definidos

- Usuário definiu **Itaú - conta corrente** como conta financeira padrão única e o solicitante do reembolso como fornecedor. Consulta em leitura confirmou uma correspondência para a conta e uma para a categoria **Reembolso de projetos** no catálogo da empresa conectada. Conta padrão não estava salva, fila ausente. Nenhum registro do ERP ou do banco foi modificado.
- Regra de competência revisada para mês do envio (interpretação do exemplo: dia 01); vencimento segue sete dias corridos após aprovação. Um lançamento em aberto por relatório aprovado reembolsável, categoria fixa e descrição `Número/Nome/Centro de custo/`. A resolução do cadastro do solicitante deve ser inequívoca; sem vínculo de categoria por tipo de despesa ou fornecedor arbitrário. Pendente ajuste da automação com testes e confirmação antes de habilitar.

## 2026-12-29 16:57 -03:00 — envio automático implementado localmente, desativado

- Usuário autorizou programação sem ativação ou baixa. Confirmada em leitura a conta Itaú salva e a ausência da fila em produção. A rotina local processa somente aprovação final elegível após o corte. Valida vínculo do solicitante, conta fixa, categoria fixa e rateio, calcula competência no mês do envio e prazo pela aprovação, e monta uma parcela sem instrução de pagamento.
- Arquivos: abstração e worker `lib/conta-azul-reimbursement*.ts`, rota interna autenticada, migration local `20261229195130`, testes, inventário de continuidade, modelo de variáveis e guia. A tentativa persistente bloqueia concorrência e reenvio após resposta perdida; reconciliação é somente leitura. Não foi alterada a rota antiga nem configurado agendamento.
- Base Local/Windows `codex/continuity=774f264` confirmada via conector do GitHub, sincronização pendente. 27 testes direcionados e regressões passaram, incluindo PostgreSQL descartável e a transição de aprovação final; TypeScript e diff check passaram. Sem teste real de escrita, migração remota, alteração de env ou deploy. Próxima etapa: validação de ponta a ponta isolada e autorização separada para qualquer publicação/ativação.

## 2026-12-29 20:42 -03:00 — aprovação até título em aberto validada em isolamento

- Retomada Local/Windows em clone isolado de `codex/continuity=774f264`, sem tocar na árvore de outro projeto. Acrescentado teste integrado em `tests/conta-azul-reimbursement.postgres.mjs`: rota interna real, gatilho de aprovação final, reserva em PostgreSQL descartável e API Conta Azul simulada. Envio bloqueado sem configuração, com credencial inválida, antes da aprovação e com empresa incorreta.
- A aprovação final gerou exatamente um título simulado para o solicitante, com Itaú, categoria fixa, competência no mês do envio, vencimento em sete dias e sem instrução de baixa. Perda simulada da resposta não gerou outro POST; releitura confirmou a parcela em aberto. Passaram 16/16 testes na primeira rodada e 24/24 ao incluir piloto e fila; `git diff --check` passou.
- Nenhum ERP verdadeiro foi chamado, nenhuma migração ou implantação remota foi executada e o envio automático continua desativado. Próxima etapa, com autorização específica: validar o fluxo em conta temporária do Conta Azul, com um relatório fictício novo, sem alterar a produção.

## 2026-12-29 21:22 -03:00 — inventário para aprovação fictícia no ERP DEV

- Operador autorizou teste único na conta temporária. Confirmados clone Local/Windows na ponta `af615b4`, staging protegido anterior READY e três tabelas do schema de homologação (acesso, conexão e vínculos), com conexão registrada e mapeamentos presentes. Não foram lidos valores de credenciais ou dados pessoais.
- O Preview atual só implementa consulta e envio manual para referências antigas, sem caminho de aprovação. Não reutilizado para simular sucesso. HML-0003 não foi consultado, aprovado ou enviado ao ERP nesta etapa. Nenhuma migração, deploy, alteração de produção, baixa ou agendamento. Aguardando autorização específica para publicação isolada do teste no Preview, sem habilitar operação recorrente.

## 2026-12-29 21:43 -03:00 — aprovação de HML-0003 confirmada no Conta Azul DEV

- Autorização específica para homologação. Local/Windows em `codex/continuity=2b65bd7`; pacote independente de Preview, preparado a partir das fontes do staging anterior. Arquivos principais: rota/política de homologação, fixture descartável e SQL extraído das migrations versionadas `20261112123000` e `20261217005054`, payload/leitura fixa e tela. Nenhuma nova rota ou configuração da aplicação de produção.
- Testes locais verificaram decisão final e fila, sete dias corridos, parcela em aberto, detecção de duplicidade, rejeição de parcela paga e ausência de reenvio após perda da resposta; build Next e TypeScript passaram. `dpl_zq1jguU1t495Y756tBoFc3G8oURn` READY/staging, 20 fontes com hashes conferidos; alias protegido de homologação associado antes do teste. Nenhuma migration ou alteração de credenciais/variáveis.
- Consulta inicial não encontrou HML-0003. Ação de aprovação executada uma vez. A API DEV devolveu recibo válido e a consulta encontrou um único título **Em aberto**, com R$ 16,06 de valor e saldo, R$ 0,00 pagos, aprovação 29/12/2026, competência 01/12/2026 e vencimento 05/01/2027. Consulta final confirmou revisão de uso único consumida; o deployment de produção permaneceu o mesmo. Sem baixa, agendamento ou envio automático. Não recriar.

## 2026-12-29 21:51 -03:00 — processador Conta Azul publicado com envio bloqueado

- Autorizados produção e envio apenas após novas aprovações finais, com conta em aberto e sem baixa. Inventário em leitura: conexão, Itaú e categoria fixa presentes; zero vínculos projeto/centro e solicitante/fornecedor. Publicação parcial: processador inativo e orientação no painel, sem antecipar o corte.
- Partindo de 96 fontes conferidas na versão anterior, adicionados worker, planejador, rota interna e dependência de cálculo; painel atualizado com instrução. Primeira compilação falhou por ausência da dependência no pacote e não mudou o domínio. Publicação corrigida `dpl_EfbYWSwcXRx9ze5jrxGFJgHc8PT4` READY/produção, 100 fontes conferidas e domínio ativo. Início/Configurações 200; envio sem credencial e API de vínculos sem sessão 401; sem grupos de erro em logs da verificação.
- Passaram 24 testes direcionados em banco descartável e os dois testes ampliados com recusa de seleção/reserva anterior ao corte. Sem mudanças no banco, ambiente, agenda ou Conta Azul; nenhuma conta real ou baixa de teste. Vercel Hobby depende de acionamento na aprovação para evitar espera diária. Pendente salvar e conferir vínculos, autorizar/aplicar fila no schema exclusivo, testar acionamento seguro e definir o corte só na ativação.

## 2026-12-30 11:34 -03:00 — seleção de centro de custo por relatório e aviso à Controladoria

- Usuário substituiu os vínculos permanentes: um centro Conta Azul por projeto do relatório, com rateio preservado; fornecedor sempre solicitante. Busca exata pelo e-mail administrativo da equipe após verificar a empresa ERP. Sem resultado, adia o lançamento e agenda nova consulta; só ausência confirmada pode avisar a Controladoria, uma entrega por relatório, sem CPF/dados bancários e sem criar fornecedor automaticamente.
- Alterações no editor/rotas de relatórios e Configurações, normalização e validações de rateio, processador/identificação de fornecedor e migration local com bloqueio de centros de outra empresa na submissão. Dois projetos podem usar um mesmo centro: valores agrupados no título, sem perder percentuais no relatório.
- 29 testes direcionados e TypeScript passaram após corrigir a migration; depois, 11 testes de banco passaram novamente com defesa para conta desconectada. Build Next local com configuração fictícia passou (27/27 páginas). Nenhum envio remoto, alteração do schema compartilhado ou deploy. Pendente validar integração real em homologação isolada e autorizar publicação/ativação.

## 2026-12-30 15:02 -03:00 — rateio e busca de fornecedor verificados no Conta Azul DEV

- Validação autorizada apenas em homologação. Local/Windows, base `31dfd95`, 23 fontes no pacote isolado. Reutilizados os módulos versionados da montagem do rateio, identificação do fornecedor e mensagem, com transporte de e-mail capturado. Primeira compilação local encontrou diferença de configuração TypeScript; strict habilitado no pacote e build local passou.
- O Preview inicial localizou fornecedor existente pelo e-mail exato, mas recusou ausência por lista nula. Diagnóstico em staging `dpl_FnYhnLBUSPXtTRCvg9Gtaq7zFJov` mostrou `items:null,totalItems:0`. Corrigido classificador, com testes para total não zero e lista ausente continuarem não confirmados. 17 regressões, incluindo fluxo de aviso simulado, passaram.
- Resultado final `dpl_7Swva9L7TQE3PjKrciHFAaJAfp4k` READY/staging e alias confirmado. Rateio fictício 60/40 (R$ 9,64 no centro DEV, R$ 6,43 no centro complementar fictício), consolidação em um centro e consultas DEV de fornecedor encontrado/ausente confirmadas. Um aviso com destinatário fictício foi capturado sem dados pessoais ou entrega externa. O laboratório não tem provedor de e-mail configurado; entrega real pendente. Nenhuma escrita financeira, baixa, mudança de configuração ou migração. Produção no mesmo deployment antes/depois.

## 2026-12-30 17:41 -03:00 — atribuição obrigatória na equipe e aprovação final ligada à fila

- Fluxo pedido: administrador escolhe um ou mais responsáveis por colaborador; o envio encaminha o relatório e apenas a aprovação final habilita o lançamento. Reutilizadas as etapas sequenciais e o registro imutável no envio; sem atribuições presumidas para membros existentes e sem mudar o cadastro do primeiro administrador na criação da empresa.
- Novo menu em Configurações e escolha obrigatória no cadastro individual e em lote para novos acessos. O banco grava membro e ordem dos aprovadores na mesma transação, recusa responsáveis não aptos ou de outra empresa e bloqueia remoção reversa do último responsável. Reatribuições não alteram relatórios já encaminhados. A rota de aprovação aciona somente o relatório retornado pelo banco, após a decisão final, usando fila e controles existentes; nenhuma nova configuração foi aplicada.
- Clone Local/Windows, base remota `7a405a9`. 22 testes direcionados passaram com banco descartável e chamadas simuladas após corrigir colisão de nome no teste. Instalação offline falhou por dependência sem cache; instalação normal no clone passou. Nenhuma mudança remota de banco, e-mail, ERP, Vercel ou produção.
- 17:44 -03:00: suíte completa passou (47 testes), TypeScript passou, build Next gerou 27/27 páginas e teste local de navegação no Chrome com Auth/REST simulados passou. Primeira compilação sem rede bloqueou Google Fonts; repetição com acesso de rede passou. Manifesto inclui os novos arquivos e `vercel.json` continua desabilitando deploy da continuidade.
- Revisão da transferência: `bf33bc5` confirmado no GitHub; a rota de envio já alterada e testada localmente ainda não estava na lista de continuidade. Inclusão explícita no manifesto para transferir também a mensagem que orienta o solicitante a procurar a nova seção. Sem alteração de comportamento financeiro.

## 2026-12-30 22:12 -03:00 — responsáveis e envio em produção com corte

- Autorização específica do operador; Windows local, base `1657357`. Confirmados projeto e domínio corretos na Vercel, schema `comprova` no banco compartilhado, conta Itaú e categoria únicas. Não foram acessados valores de secrets, dados de fornecedores ou documentos. Não alterados Auth, Storage, schema de homologação ou `main`.
- Migration agrupada remota `20261231011004`, a partir das cinco migrations versionadas da fila, reserva/reconciliação, seleção de centros por relatório, aprovadores obrigatórios e corte. Primeira confirmação expirou e leitura confirmou nenhuma aplicação; segunda concluiu. Quatro tabelas com RLS, acesso à nova função de cadastro e bloqueio da função interna verificados. A seleção vazia foi testada com o papel do servidor antes da ativação.
- Três variáveis restritas a produção; marcador no banco inicialmente vazio. Build local 27/27 páginas, suíte de 48 testes e Chrome simulado passaram. Vercel `dpl_6B3CGFGZj2bAX4jkfLsJmp7dcoBk` READY no domínio oficial, 103 arquivos comparados por hash, páginas 200, rotas protegidas recusam chamadas sem sessão. Recorte de logs sem erros.
- Marcador só foi criado após a verificação do domínio. Corte `2026-12-31T01:12:15.156881Z`; banco recusa relatórios criados antes desse instante, mesmo que aprovados depois. Leitura pós-ativação confirmou zero relatórios antigos enfileirados, zero itens e zero tentativas. Nem criação de título de teste nem baixa. Primeiro reembolso elegível a validar pelo operador. Provedor de e-mail e agenda de recuperação não foram configurados.

## 2026-12-31 15:19 -03:00 — primeiro acesso, projetos restritos e aprovador de Administrador

- Local/Windows em `codex/continuity`, base `c9586b2`. O pedido substitui a orientação manual insuficiente para o Gmail: conta de login e permissão de empresa são etapas diferentes. Não inferir se a pessoa conhece ou definiu alguma senha a partir do estado do cadastro.
- Separados login, cadastro guiado, reenvio de confirmação, recuperação e tela de nova senha. Saída pós-login sem vínculo apresenta instrução específica. Mantido Office 365 como alternativa; nenhuma alteração de provedor/identidade em produção e nenhum e-mail real.
- Em Membros de equipe, o administrador libera perfil, aprovadores e projetos. A opção de restringir aos projetos atribuídos é padrão para novos não administradores pela tela, opcional na edição e não retroativa. O banco e a lista de seleção usam o mesmo critério; Administradores mantêm acesso a todos os projetos ativos. A migration `20261231180954` valida vínculos, etapas e decisões de relatórios de Administradores. O papel do aprovador é conferido também no momento da decisão.
- Suíte 48/48, lint, build 30/30 e Chromium com Auth fictício passaram. Falha inicial de CORS para PUT existia no simulador, corrigida e revalidada. Nenhuma migration, redefinição de senha, mudança de configuração ou implantação remota. O próximo passo é validar entrega e retorno da recuperação em ambiente autorizado.

## 2026-12-31 — primeiro acesso publicado; entrega real de recuperação pendente

- Revisão publicada a partir de `6c45386` em Windows/Local após autorização. Inventário confirmou que não havia aprovação em andamento incompatível, que a conta alvo já estava confirmada e que havia cadastro ativo na empresa. Nenhum dado pessoal ou credencial foi salvo no Git.
- Aplicada a migration `20261231215057` correspondente à fonte `20261231180954`. Confirmadas três proteções ativas, cadastro bloqueado para anônimo e operação existente do Conta Azul preservada. Não houve lançamento, baixa, edição de senha ou mudança no Auth compartilhado.
- `dpl_4Xe52nRUGE2xkf6AFgWw1qxoqtSU` READY com 107 fontes conferidas por hash no domínio oficial. Login, três páginas públicas de cadastro/recuperação e Configurações responderam 200. A tela de redefinição não mostra campo sem link. Logs no recorte consultado sem erros.
- O acesso ao painel pelo navegador falhou na inicialização. A URL exata do retorno e o envio real ainda precisam de validação; o proprietário do acesso deve solicitar e abrir o link no mesmo navegador. Nenhuma mensagem disparada ou entrega afirmada.

## 2027-01-01 15:07 -03:00 — histórico da leitura por IA não limpa comprovantes

- Local/Windows, clone isolado em `codex/continuity`, base GitHub `a4d7bb8`. Diagnóstico: a interface abandonava o lote inteiro ao encontrar qualquer despesa vinculada. Também decidia quais arquivos excluir com base apenas no histórico carregado.
- A migration local `20270101180305` verifica sessão, propriedade, tipo OCR, envio e vínculos mantendo as travas de anexo existentes. Remove o registro do comprovante somente quando ele deixa de ser referenciado; a interface usa a API do bucket existente depois da confirmação do banco. As despesas retiradas do histórico saem também da seleção e dos rascunhos da leitura; uploads pendentes ficam intactos.
- Verificações: 48 testes passaram, incluindo propriedade, relatório aberto/aprovado, recibo compartilhado, despesas manuais, enviadas e repetição da limpeza; lint dos arquivos alterados, build 30/30 e Chromium com dados simulados. A primeira compilação falhou na inferência do retorno; o primeiro teste de interface falhou no preflight de DELETE do mock e na checagem fora da seção. Corrigidos e reexecutados. Nenhum dado real, alteração remota de banco ou deploy.

## 2027-01-01 16:02 -03:00 — confirmação da IA, alocação em lote e retirada da integração antiga

- Local/Windows, clone isolado de `codex/continuity`, revisão-base `c994228`. Validação antes do vínculo exibe o que corrigir junto ao botão; grafias usuais para reais são normalizadas, sem converter moeda ou inventar categoria. Confirmação na tela do relatório e retentativa idempotente via rota existente. A causa específica do incidente com dados reais não foi afirmada.
- Em Histórico → Seus comprovantes, seleção de uma ou várias leituras livres e relatório próprio/editável da empresa atual, com revisão antes de efetivar. Nenhum vínculo move automaticamente despesas de outros relatórios. A alocação não envia para aprovação. Funciona no componente compartilhado com Despesas Avulsas. A rota mantém verificações de titular e vínculo; não há nova DDL para a inclusão.
- Removidos os botões, o painel, o código e as quatro rotas dedicadas ao VExpenses; removida a variável do template vazio e a orientação de uso. Nenhum dado cadastrado, credencial real, migração histórica, comprovante ou fluxo Conta Azul alterado.
- 48 testes automatizados, lint, build (28/28 páginas) e navegador local passaram. As primeiras compilações da etapa de inclusão detectaram a tipagem genérica do retorno e o uso de parâmetro genérico em cliente não tipado; corrigidos. O teste que clicava antes de terminar a leitura foi ajustado para aguardar. O navegador confirmou leitura fictícia, erro visível, vínculo ao relatório atual, lote de duas despesas em outro relatório, retentativa sem duplicidade, ausência dos destinos indevidos e rota legada 404 com Conta Azul ainda visível. Sem IA externa, dados reais, deploy ou mudança no banco remoto.

## 2027-01-01 — inclusão, alocação e limpeza de comprovantes publicadas

- Autorização explícita de produção, revisão `ba0979e`, Local/Windows. Comparação com as 107 fontes da publicação anterior isolou sete alterações e a retirada de cinco arquivos do VExpenses. Arquivos da integração Conta Azul idênticos, sem alterações de configuração nem chamadas ao ERP.
- Comercial INEPAD: atualização `20270101191007` (fonte `20270101180305`), criada somente a função no schema `comprova`. Conferidos RLS das quatro tabelas envolvidas, bucket privado e trava de anexos; execução concedida a autenticação de usuário e negada a anônimo/público/papel de serviço. Não foram apagados registros ou arquivos. A atualização não requer reversão de dados para voltar à interface anterior.
- Vercel: `dpl_EqMyK27PRAa3FiK9uYFoD2QGAG6A` `READY` no domínio oficial, 102 fontes conferidas pelo hash. Mantido o deployment anterior como referência de reversão. Relatórios, Despesas Avulsas e Configurações HTTP 200. Rotas legadas verificadas HTTP 404. Leitura e inclusão sem sessão HTTP 401. Consulta de erros das rotas relevantes sem registros no recorte após publicar. Nenhuma aprovação, leitura de arquivo real ou alocação autenticada em produção durante a verificação.

## 2027-01-01 — investigação do vínculo em produção e ações na lista de avulsas

- Local/Windows, revisão-base da continuidade `88617de`. Consultas de produção somente leitura confirmaram relatório aberto, zero vínculos e zero confirmações. Leituras recentes permaneciam avulsas; algumas tinham tipo fora do catálogo ativo. Projeto e pagamento estavam ativos. A etapa exata da tentativa real não foi comprovada; nenhum título, aprovação ou alteração de dados em produção.
- O Histórico agora separa revisão/confirmação, exibe a pendência de tipo junto ao campo e mostra link do destino após confirmação. A lista Despesas ainda não atribuídas recebeu caixas de seleção, edição por item, exclusão confirmada e atribuição em lote a relatórios próprios da mesma empresa. Atribuir não envia para aprovação.
- A migration local `20270101192202` valida dono, estado livre e permissões, serializa contra vínculos concorrentes e preserva arquivos com referências. A limpeza anterior continua restrita a OCR; não houve DDL remota. A escrita de valores calculados de percursos e a conversão de moeda não foram liberadas nesse editor.
- 11 testes direcionados, lint, build 28/28 e navegador local passaram. Evidências no navegador: edição/reabertura, exclusão de avulsa, dois itens no relatório de destino após navegar, validação sem gravar na etapa de revisão. A primeira compilação exigiu correção de tipagem no retorno do Storage; fixture inicial foi corrigido para criar avulsa pela função permitida. Produção e Conta Azul intocados pelo ajuste.

## 2027-01-01 — gestão das despesas avulsas publicada

- Local/Windows, revisão `30153c8`, autorização limitada à publicação e à atualização do schema `comprova`. Conferida a dependência da limpeza anterior, proteção de anexos, RLS e bucket privado. Fonte `20270101192202` registrada como `20270101235732`; funções conferidas, execução restrita aos usuários autenticados. Nenhuma rotina chamada com dados de produção.
- Deployment `dpl_Dv2M6k5axqe76do64QDXUmvHixkK` `READY` no domínio oficial. 102 fontes conferidas pelo hash; as quatro alterações esperadas e arquivos do Conta Azul idênticos à versão anterior. Relatórios e Despesas Avulsas retornaram HTTP 200; sem erros nas rotas consultadas no recorte pós-publicação. Versão anterior preservada.
- Comparação somente leitura antes/depois: o relatório citado segue com o mesmo status, total, data de alteração e zero vínculos. Nenhuma alteração de configuração do Conta Azul, chamada ao ERP, edição/exclusão de despesas ou atribuição durante a publicação. Teste autenticado em produção fica com o titular, usando um relatório separado.

## 2027-01-01 — indicar conferência obrigatória por despesa

- Local/Windows, base `002ffc3`. A captura de erro mencionada não chegou; não atribuída uma causa ao erro específico. A validação de alocação existente e o indicador visual usam a mesma lista de pendências.
- Na revisão da IA, no Histórico e em Despesas Avulsas, uma pendência impeditiva destaca somente o item afetado, em vermelho com `?`, texto “Conferência obrigatória” e os campos a conferir. Itens corrigidos deixam de ficar vermelhos. Nenhuma regra nova de aprovação, migração, dado real ou configuração do Conta Azul.
- Passaram 12 testes direcionados, lint, build 28/28 e Chromium com dados fictícios. O navegador conferiu fundo vermelho e aviso antes de clicar, campo com estado inválido, remoção do destaque após correção e alocação; em Avulsas, conferiu a correção salva. Publicação em produção pendente.

## 2027-01-01 — preencher centro de custo aprovado em relatórios e rateios

- Local/Windows, `codex/continuity` base `e16184d`, 21:31 (Brasília). Aprovação dos 28 pares e Prospecções → Comercial. A conferência somente leitura encontrou 29 pares únicos no catálogo ativo de 29/12, com zero vínculos prévios. Como o catálogo estava desatualizado, nenhum vínculo foi gravado e a publicação em produção aguarda uma nova consulta. Sessão do navegador não abriu neste ambiente.
- Os dois módulos de centros de custo, três rotas de relatórios e a interface passam a preencher os centros padrão por alocação, sem alterar percentuais, centros já gravados ou relatórios fora do fluxo de edição. A rota exige membro ativo e consulta apenas centros e vínculos da empresa conectada, sem entregar dados de fornecedores. Sem migration, alteração de conta pagadora, categoria, fornecedores, aprovação, lançamento ou baixa.
- Três testes direcionados, lint, build 28/28 e Chromium local passaram. O teste verificou dois projetos com centros diferentes, sugestão 50/50, edição 60/40 e os centros recebidos pela rotina de salvamento simulada. Também confirmou o preenchimento ao atualizar o relatório aberto via rota local com corpo sem centros. Nenhum teste autenticado com dados reais.

## 2027-01-01 — publicar preenchimento de centros de custo por projeto

- Local/Windows, continuidade `58cdfb7`, 22:47–22:52 (Brasília). Após nova consulta iniciada pelo administrador, a leitura do catálogo ativo confirmou os 29 pares únicos sem conflitos. Alterada apenas a coluna de vínculos de projetos e a data de atualização na configuração da conexão. Releitura: 29 correspondências exatas. Conta pagadora, categoria e fornecedores inalterados; nenhuma migração ou teste financeiro.
- Deployment `dpl_Hwgd9i9kgk7gcm7h1VoDj5D4we8k` `READY` no domínio oficial, exclusivamente quatro arquivos alterados e dois acrescentados sobre os 102 ativos de `dpl_Dv2M6k5axqe76do64QDXUmvHixkK`. Os 104 hashes conferidos. A melhoria visual de conferência não entrou no pacote. A versão anterior permanece disponível para reversão. Nenhum push para `main`.
- Três testes direcionados reexecutados e aprovados. HTTP 200 para Relatórios e Configurações; HTTP 401 para lista e centros sem sessão. Recorte do novo deployment sem logs de erro/falha. Nenhuma chamada autenticada a relatórios reais, aprovação, conta a pagar, baixa ou mudança no acionamento da integração.

## 2027-01-01 — quatro status e quitação automática por consulta

- Local/Windows, base remota `5b75d0f`, 23:16–23:27 (Brasília). Interface expõe quatro status, mantém motivos e histórico, e exclui cancelados antigos da lista ativa (zero em produção no inventário). A rotina diária usa somente GET financeiro no ERP e confirma título associado, valor integral e saldo zero. O envio já existente não foi acionado; a reconciliação futura guarda o identificador da parcela confirmada, sem mudar o payload ou a regra de criação.
- Migration `20270102022540` (fonte `20270102021611`) instalada só em `comprova`. RLS mantida; confirmação restrita ao servidor, atualização com vínculo/empresa e trava válidos, e marcação manual revogada. Inventário de produção na publicação: zero tentativas de títulos e zero relatórios pagos. Nenhum lançamento, baixa, alteração de pagamento real ou homologação com conta real.
- 19 testes direcionados passaram, incluindo PostgreSQL descartável, casos integral/parcial/divergência, confirmação única, regressão do envio simulado, lint, build 28/28 e Chromium local. Deployment `dpl_CHiBCZefjzyyi3CKCqBcCYpmr5Nx` READY no domínio oficial, com 108 hashes conferidos. Relatórios e Aprovações HTTP 200, agendamento sem credencial HTTP 401, marcação manual HTTP 410. Sem registros de erro/falha no recorte observado. Fonte de produção contém agendamento diário e há credencial somente para produção; a primeira execução não foi observada. Versão anterior mantida; nenhuma alteração em `main`.

## 2027-01-02 — legibilidade de ações e navegação em tabelas

- Local/Windows, base `9591d4c`, a partir de 14:34 (Brasília). Corrigida a sobreposição de estilo que deixava texto branco em botão transparente em Meus dados; padronizados os controles de ação, preservados os links de navegação. Incluído controle horizontal no topo das tabelas com conteúdo excedente, sincronizado com a rolagem nativa e com a coluna de identificação fixa.
- O navegador confirmou os estados normal e desabilitado sem hover, as caixas de Fechar e Salvar cadastro, a tabela móvel de membros e a tabela de histórico, com identificação e ações visíveis simultaneamente. A checagem intermediária encontrou falha de largura em tela móvel, corrigida delimitando as duas colunas. Compilação 28/28, lint e teste completo de Chromium passaram. Nenhum dado real, deploy ou chamada ao Conta Azul. Código preparado na continuidade.

## 2027-01-02 — consolidar cinco pares e publicar a interface

- Local/Windows, revisão `75cb772`, 14:47–14:56 (Brasília). Usuário confirmou a identidade dos cinco pares, a correção de domínio e a produção. Transação limitada à empresa e ao schema `comprova`: cinco registros legados inativos, cinco cadastros atuais mantidos, um sufixo corrigido, campos faltantes complementados sem substituir dados pessoais atuais, 12 vínculos de projeto transferidos e cinco eventos de auditoria. O vínculo de aprovação equivalente foi preservado no cadastro atual. Não houve exclusão de conta, alteração no Auth, envio, baixa ou mudança em outras empresas.
- A leitura posterior confirmou o domínio nos cinco cadastros atuais, nenhum cadastro ativo com o domínio incorreto e preservação dos dados bancários sem exibi-los. O relatório aprovado manteve titular, valor, oito despesas e fila sem tentativa de lançamento.
- Vercel: `dpl_BXak9eumLUJ22BLadmYJ9K8BvT46` READY, ativo no domínio oficial, 111 hashes confirmados (11 substituições e três novas fontes). Inclui ajuste de botões, rolagem horizontal com identificação fixa e indicador de conferência. As quatro telas públicas testadas retornaram HTTP 200; API sem sessão retornou HTTP 401; sem erro no recorte consultado. Os testes de navegador/lint/build correspondem à interface preparada em `75cb772`; os logins reais não foram testados. Deployment anterior preservado e sem push à `main`.

## 2027-01-02 — publicar nomes exatos e avisos; preparar Tela Inicial

- Local/Windows, continuidade `8caa113`, 15:07–15:25 (Brasília). Conferidos 19 pares no mesmo catálogo, todos com membro ativo e identificação distinta. Mudança em produção restrita à grafia de 13 perfis; seis já coincidiam. Os 19 identificadores revisados foram preservados como segunda prova, não como garantia de atividade. Dois cadastros não confirmados ficaram fora. Sem alterar login, outros dados pessoais, permissões da equipe ou o registro de despesas.
- Fonte `20270102180550`, migration remota `20270102182240` somente em `comprova`; RLS ativa, rota restrita a sessão válida e RPC interna sem execução direta por usuário. Nos testes, o titular e a Controller tiveram acesso ao aviso, outro administrador não. O catálogo armazenado não comprova situação ativa atual; o processador valida no ERP a cada tentativa. O perfil designado da Controller não está ligado a login, e não há provedor de e-mail configurado em produção.
- Oito testes unitários/direcionados e três em PostgreSQL descartável passaram, incluindo nomes com diferença de acentuação, cadastro inativo, homônimo, envio único simulado e recuperação após perda de resposta. Publicação `dpl_4A25AEJMyFgJ4cyaBaDgVjQZ1Ujn` READY no domínio oficial, conferência de 112 fontes, HTTP 200 das telas e HTTP 401 da nova API sem sessão. O relatório real indicado pelo usuário permaneceu aprovado, com alerta anterior visível ao titular e nenhuma tentativa, título ou baixa criada por esta entrega. Não foi possível confirmar contas a pagar diretamente no ERP nesta sessão.
- Em paralelo, Tela Inicial e destino de Meus dados preparados e testados com dados fictícios sem publicar: build 30/30, lint, teste HTTP e Chromium (aprovador na etapa atual, exclusão de outra etapa/empresa/titular, quatro status, navegação, recarga e acesso comum). Primeiro Chrome do sandbox não iniciou; repetição com Chrome local passou. Corrigida a expectativa antiga de marcação manual no teste HTTP. Tela Inicial e link estão fora do manifesto de produção acima; sem operação financeira ou migração para essas telas.

## 2027-01-02 — Tela Inicial publicada e reprocessamento pontual confirmado

- Local/Windows, continuidade `7d32546`, 15:30–15:36 (Brasília). O usuário confirmou que pesquisou no ERP e autorizou reprocessar exclusivamente o relatório indicado, sem dar baixa. Pré-checagem de produção confirmou item aprovado e elegível, identificação do fornecedor revisada e zero tentativas. Sem mudança de schema, agendamento, dados do relatório ou regras de aprovação.
- Uso pontual de uma operação privada, limitada à empresa e ao único relatório configurado, com autorização efêmera e escopo de produção. Nove testes de escopo/fluxo, build 31/31 e regressões HTTP e navegador com dados fictícios passaram. Após conferir 115 arquivos da publicação transitória, uma única chamada acionou o processador existente. A consulta financeira encontrou uma única parcela em aberto, com saldo integral, e o banco confirmou uma tentativa e o identificador da parcela, sem evento de quitação. Não acionar novamente. Autorização desarmada; arquivos transitórios retirados sem persistir credencial ou alvo no Git.
- Deployment final `dpl_9Pe3eMW2phzMCukNFKAVoC4a6yoV` READY no domínio oficial; 114 fontes verificadas. Raiz para Tela Inicial, HTTP 200 em Tela Inicial, Aprovações e Meus dados, e HTTP 404 para a rota operacional inexistente. Git `main` não foi alterada.

## 2027-01-02 15:45 -03:00 — distinguir status e priorizar relatórios abertos

- Local/Windows, clone isolado, continuidade `2b8ed47`. Selos reutilizados na lista, no detalhe e na Tela Inicial: cinza para Em aberto, âmbar para Pendente de Aprovação, verde para Aprovado e azul para Pago. Rótulos sempre visíveis. Devolvido integra Em aberto; buscas, filtros e a ordem de atualização de cada grupo foram preservados.
- Build Next 30/30, lint dos arquivos alterados, cinco testes Node de status/conciliação e regressão completa do Chrome fictício passaram. Navegador conferiu as quatro cores distintas e contraste do texto, ordenação, busca, filtros e detalhe. Nenhuma alteração no banco, ERP, estados dos relatórios ou produção.

## 2027-01-02 15:48 -03:00 — publicar cores dos status e abertos primeiro

- Local/Windows, continuidade `b633674` confirmada. Com autorização, pacote de produção substituiu quatro arquivos de interface e acrescentou o componente visual, mantendo o restante da versão ativa. Nenhuma chamada ao Conta Azul, alteração de agendamento, configuração financeira ou escrita no banco. Versão anterior disponível para reversão; sem push à `main`.
- Deployment `dpl_4XxQRPmumhaYHmXkTV2do5Bu1EFP` READY, domínio oficial e os 115 arquivos conferidos por hash. Tela Inicial e Relatórios responderam HTTP 200; raiz apontando para a Tela Inicial. Sem erros de execução no recorte de dez minutos dessas telas. Os testes funcionais são os da revisão documentada acima, com dados fictícios; não foram utilizados relatórios reais para validar esta publicação.
