# INEPAD Reembolso — estado do projeto

**Referência:** Configurações publicadas em produção em 20/11/2026, 19:02 -03:00 (America/Sao_Paulo). Em 21/11 foi validada localmente uma correção de Relatórios que ainda não foi aplicada ao Supabase nem implantada. Leia o [checkpoint](PROJECT_CHECKPOINT.md) para retomar.

## Produto e repositório

- **Produto:** INEPAD Reembolso (antigo COMPROVA); relatórios, leitura de comprovantes e fluxo de aprovação por empresa. A nova marca está no ar; repositório, domínio de produção e nomes dos recursos existentes não mudaram.
- **Repositório:** [eduardofalsarellajunior/comprova-reembolsos](https://github.com/eduardofalsarellajunior/comprova-reembolsos).
- **Produção atual:** [comprova-reembolsos.vercel.app](https://comprova-reembolsos.vercel.app/) serve a revisão `31837daa6820b9c92273667c9db9c02cbc60e608`, deploy Vercel `dpl_D3uLCWSiw1H7iSudVjGnUrJiM1vF` READY/production, Next.js, sem erro de alias.
- **Alteração local pronta para ativação:** Relatórios sem os campos de início/fim do período e com todos os projetos ativos da própria empresa disponíveis, sem exigir `project_members`. Migration aditiva, front e testes estão no checkpoint; produção continua com a regra anterior até autorização de SQL e deploy.
- **GitHub:** `main = 31837daa6820b9c92273667c9db9c02cbc60e608`, publicado por fast-forward a partir de `codex/continuity`. O registro pós-deploy segue somente na continuidade para não iniciar novo build. Não confunda o checkout local antigo com a ponta remota.
- **Checkout local atual:** Local/Windows, clone separado no Temp em `inepad-continuity-2283e23b4525454cb8f459b9653cf20c`, branch `codex/continuity`, base recebida `5868689`. O checkout OneDrive antigo em `codex/comprova-v1-preview` / `477aecf` foi preservado; não copiar seus arquivos sobre as correções mais recentes.
- **Transferência entre contas:** usar a ponta remota de `codex/continuity` e o checkpoint mais recente. A antiga [branch codex/comprova-handoff](https://github.com/eduardofalsarellajunior/comprova-reembolsos/tree/codex/comprova-handoff), SHA `2ae7d6a`, contém somente documentação histórica; a produção continua separada em `main`.

## Arquitetura e pontos de entrada

| Camada | Onde está e como funciona |
| --- | --- |
| Web | Next.js App Router 16.2.6, React 19, TypeScript, Tailwind/CSS. `app/page.tsx` redireciona a Relatórios, `app/login` trata o acesso, e `app/empresa` encaminha para `app/configuracoes`. |
| Sessão | Supabase Auth com e-mail/senha e fluxo para Microsoft/Office 365. Sessão e acesso encadeados à identidade e aos vínculos da empresa; quatro perfis: administrador, aprovador, colaborador e financeiro. |
| Banco e arquivos | Supabase compartilhado de destino, project ref `xammlyxakxrysjrzdbeq`, schema exclusivo `comprova` exposto na Data API com RLS. Buckets privados `comprova-documents`, `comprova-uploads` e `comprova-recordings`. Configuração de acesso em `lib/supabase`; migrations em `supabase/migrations`. |
| Negócio | `app/api/analyze` aciona o serviço de leitura no servidor; `app/api/reports`, `approval-flows`, `approvals` e `policies` servem os fluxos. O banco valida papéis, submissão e decisões em etapas. |
| Integrações | `app/api/vexpenses` e `lib/vexpenses.ts` suportam consulta/envio e o fluxo assistido; anexos podem exigir a interface da VExpenses. `app/api/integrations/conta-azul` tem base de OAuth/mapeamento/fila; produção não foi ativada. `vercel.json` está vazio de cron. |
| Deploy | GitHub integrado à Vercel; push a `main` pode disparar produção. Setup e nomes de variáveis em [README.md](README.md); configuração de credenciais é independente por ambiente/conta. |

## Redesign — INEPAD Reembolso

- A raiz `/` redireciona para `/relatorios`; `/login` reúne acesso por e-mail/senha e Office 365. Parâmetros conhecidos do retorno OAuth podem seguir para Relatórios sem aceitar um destino externo.
- Barra principal lateral recolhível e navegação comum a **Relatórios**, **Aprovações** e **Configurações**. Em Configurações há um segundo painel pesquisável e o conteúdo da seção escolhida. Os perfis e permissões de empresa são os mesmos do trabalho anterior.
- A leitura e a revisão de imagens/PDFs estão dentro do relatório em edição. O vínculo exige escolha explícita; não envia para aprovação. Lançamento manual, caixa de entrada e histórico de comprovantes continuam disponíveis.
- Visuais de marca vieram do ZIP enviado pelo usuário. Logo e ícone estão em `public/inepad-reembolso/`. `comprova` continua sendo o nome técnico do schema e dos prefixes de Storage; o pacote para o robô VExpenses mantém seu formato de compatibilidade.
- Validação local: build Next/TypeScript, ESLint, smoke HTTP, teste dos perfis de Configurações e navegação em Chromium desktop/celular passaram. O teste de comprovantes usou dados e OCR simulados; não validou serviços de produção.
- A migration `20261116181505_comprova_organization_settings.sql` foi aplicada após aprovação em 17/11 (histórico Supabase `20261117160746`), antes da liberação da interface. As três tabelas novas têm RLS, e a carga INEPAD tem 3 departamentos/23 cargos. Usuários Auth e arquivos não foram alterados.
- Smoke no domínio de produção: raiz redireciona para `/relatorios`; `/login` exibe a marca; Relatórios, Configurações, Aprovações e a imagem da logo respondem 200; APIs de relatórios e leitura recusam com 401 sem sessão. Não houve teste de Office 365 ou OCR reais.

## Funcionalidade e decisões

- **Na base `477aecf`:** leitura em lote de imagens/PDFs e histórico privado; gestão básica da empresa/equipe; centros de custo, projetos, categorias, formas de pagamento, regras de despesa; relatórios com despesas manuais ou importadas; atribuição de fluxo padrão ou por centro de custo; aprovação sequencial, rejeição motivada, reenvio, retirada e registro financeiro sem transferência de dinheiro.
- **Na atualização de Configurações:** menu pesquisável com 18 itens, seções de conta, integração e políticas; organograma e associação do membro a departamento/cargo separada do perfil; carga INEPAD LTDA com 23 cargos em três departamentos (8 Administrativo, 6 Comercial, 9 Operações); configuração de política de quilometragem sem cálculo automático; preferências de e-mail sem disparos.
- **Regra de projetos preparada em 21/11:** todos os membros ativos podem selecionar qualquer projeto ativo da própria empresa em Relatórios. Vínculos individuais continuam administrativos; projeto inativo, empresa diferente e membro inativo continuam bloqueados no banco. Datas de período deixam a interface sem remover valores históricos.
- **Política de implantação:** uma autorização específica dispensou Preview para o release anterior. Não é autorização geral. O Preview consultado anteriormente apontava ao Supabase de produção; revalidar o isolamento antes de usar. Não religar o projeto Supabase antigo, nem copiar seus comprovantes para teste.
- **Limitações e lacunas:** não se confirmou o fluxo com contas reais de solicitante, aprovador e Financeiro em produção nem o login Office 365 de ponta a ponta nesta revisão. Ainda não há aprovação linha a linha, delegação, envio de convites/notificações por e-mail e quilometragem automatizada. Para Conta Azul, ainda faltam validações de idempotência, concorrência e reconciliação; não ativar cron nem executar lançamentos reais. Cartões, adiantamentos e viagens não fazem parte do fluxo atual.

## Ambiente e testes

- Node **>= 22.13.0**, npm com `package-lock.json`: `npm ci`, `npm run dev`, `npm run lint`, `npm run build`. No PowerShell, use `npm.cmd` se a política bloquear `npm.ps1`. Configure `.env.local` pelo modelo `.env.example` com recursos de teste; não sincronize esse arquivo entre contas.
- `npm test` executa build mais smoke local do servidor Next. Teste de banco: `node --test tests/company-workflow.postgres.mjs`, com PGlite **0.5.16** em ambiente descartável e, se instalado fora do checkout, `COMPROVA_PGLITE_MODULE` apontando para a URL `file:` do módulo. PGlite não é dependência do aplicativo. Teste de menu (só no código local): `node --test tests/settings-navigation.test.mjs` (use Node 24 ou outro com strip de tipos TS ativo).
- OneDrive já impediu o build por arquivos virtuais/reparse points. Na validação anterior, foi usada uma cópia QA fora do OneDrive, com configuração fictícia, fonte simulada e sem credenciais de produção. Não transfira essa cópia nem assuma que o caminho QA existirá no outro computador.
- O teste PGlite usa cadeias explícitas de migrations. Não aplique indiscriminadamente todas as migrations históricas: há um SQL do legado ligado ao `public` e um específico do override no projeto compartilhado.

## Referências e precedência

- [Arquitetura V1](docs/ARQUITETURA-CLONE-VEXPENSES-V1.md) e [status V1 histórico](docs/STATUS-DESENVOLVIMENTO-V1.md) preservam contexto de fases antigas. Seus números de migração, situação de Preview/produção e ações autorizadas não são um estado atual.
- [Roteiro de operação](docs/OPERACAO-REEMBOLSOS.md) explica o fluxo publicado. As notas de publicação mais recentes neste checkout foram acrescentadas após verificação do domínio.
- Para saber o que já foi testado e o próximo passo, consulte [PROJECT_LOG.md](PROJECT_LOG.md) e [PROJECT_CHECKPOINT.md](PROJECT_CHECKPOINT.md). Em caso de dúvida sobre produção, consulte GitHub, Vercel e Supabase separadamente; não presuma que um status vale para os três.

## Configurações V2 — situação atual em 18/11/2026

- Implementação e quatro migrations publicadas e verificadas, exclusivamente no alvo autorizado. Nove tabelas novas com RLS; dados anteriores e buckets privados preservados. Versões remotas e ACL estão no checkpoint; não reaplicar os SQL.
- Smoke ao vivo 10/10: raiz redireciona, quatro páginas e PNG respondem 200, quatro APIs recusam chamadas sem credenciais com 401. Vercel confirmou domínio/SHA/READY; nenhum error/fatal ou cluster encontrado na janela de dez minutos. Não há drains externos configurados. Evidências locais anteriores de build/lint/browser/SQL continuam válidas; não houve homologação com contas ou OCR reais.
- **Pendência operacional:** administrador precisa vincular solicitantes, inclusive ele próprio, a projetos ativos e definir aprovadores ativos elegíveis em Membros de equipe. Sem projeto, novos relatórios/vínculos de despesas ficam bloqueados; sem aprovador, o envio é bloqueado. Migrations não inventam essas atribuições.
- E-mail continua desativado, sem cron ou envios. Planilha privada não importada; seis membros e um projeto existentes preservados. Configuração/importação e homologação autenticada são etapas distintas da publicação concluída.

## Retomada em 19/11/2026

- **Autoedição publicada:** dados pessoais/bancários e departamento/cargo do próprio membro ativo, inclusive Normal/Intermediário. Tipo de usuário continua administrativo e o e-mail de login permanece inalterado. Migration remota `20261119174653`, front READY no SHA `698d510`.
- Nova migration aditiva `20261119172222_comprova_self_profile_edit.sql`, gerada por CLI, implementa RPC self-only sem parâmetros de tipo ou usuário-alvo. Não concede UPDATE direto. Usuários do novo XLS foram importados (20 linhas; 19 novos, 1 existente).
- **Projetos em produção:** migration local `20261119183738_comprova_safe_project_delete.sql`, versão remota `20261119185627`. Catálogo tem 30 nomes únicos ativos; sete repetições dos anexos foram ignoradas e `teste` foi excluído após confirmar zero referências. RPC bloqueia exclusão de projeto com relatório e mantém DELETE direto revogado. UI publicada e identificada no bundle de produção.

- GitHub confirmado em continuidade c5fdb41 / main c76c044. Não se repetiu publicação, migration ou configuração do banco; a situação de produção acima é o registro anterior, não nova homologação autenticada.
- Microetapa concluída: teste browser ampliado dos vínculos de projetos e aprovadores, com persistência sintética e recarga completa. Passaram os dois sentidos da relação, ordem, papéis elegíveis, ausência de autoaprovação e preservação dos vínculos alheios. O browser também preservou as regressões anteriores de centavos/assistido; zero rede externa. Build atual 21/21, sintaxe e lint focado aprovados. Nenhuma regra da aplicação ou migration alterada.
- Limites do ensaio: criação manual/importação CSV pela interface ainda sem cobertura browser específica; parser/SQL têm evidências anteriores. Não foi repetida suíte SQL nem homologação real. O teste simulado não substitui contas controladas, RLS real ou configuração administrativa escolhida pelo usuário.
- Trabalho divergente do checkout antigo foi inventariado e preservado sem integração automática. Eventual endurecimento do worker deve ser tratado como alteração aditiva futura, não como edição de migration já aplicada.
- Uso real ainda depende de projetos e aprovadores definidos pelo administrador, além de contexto próprio para homologação autenticada. Nenhum vínculo será adivinhado.

## Histórico de desenvolvimento e continuidade — 17 e 18/11/2026

- A tarefa atual é finalizar Configurações: dados pessoais/bancários administrados, três tipos de usuário, projetos e vínculos de pessoas/aprovadores, moeda BRL, campos obrigatórios, catálogos e políticas dos anexos e e-mail de aprovação. A implementação está **validada localmente com dados simulados, mas não implantada nem homologada com serviços reais**.
- A interface de equipe e Meus dados foi implementada e os contratos de componentes foram corrigidos; menu tem 14 seções. Em clone limpo, build Webpack/TypeScript, smoke HTTP, lint e browser sintético desktop/celular passaram com Auth/REST/RPC simulados e bloqueio de rede externa. Isso não homologa contas, banco ou e-mail reais e não deve ser confundido com o redesign já publicado.
- Existem quatro migrations locais V2 de políticas, perfis/importação, projetos/aprovações e validação/fila de e-mail. Nenhuma aplicada remotamente. O e-mail tem adapter Resend opt-in em teste; remetente/provedor/segredo ainda não configurados, sem envios reais. A fila não equivale a entrega na caixa de entrada.
- A planilha de equipe foi inventariada privadamente: 22 e-mails distintos, 18 Normais e 4 Administradores; campos ausentes não foram inventados. Não houve importação no banco. Os dados pessoais da planilha não integram o GitHub; outra conta precisará receber o arquivo por canal autorizado.
- Branch permanente autorizada: `codex/continuity`; checkpoint e código da tarefa são transferidos juntos, sem merge ou deploy automático. Rotina em `scripts/sync-continuity.ps1`, com allowlist e comparação da ponta remota.
- O checkout de origem anterior foi preservado em outro computador; sua última observação era `codex/comprova-v1-preview`, HEAD `477aecf`, com alterações. O clone atual usa `codex/continuity`; a produção continua na `main` em `b36af53`. Não use pull/reset para alinhar árvores com alterações.
- Regra de cinco minutos: meta durante a sessão ativa, não promessa de temporizador ou execução fora dela. As contas devem ter acesso ao mesmo GitHub; a conexão de uma não garante credenciais ou acesso a serviços na outra.
- Primeiro snapshot de continuidade confirmado: `db431990ddff1edb4d7d24d3258d7c1fcfdab998` em [codex/continuity](https://github.com/eduardofalsarellajunior/comprova-reembolsos/tree/codex/continuity). Inclui o código parcial da configuração V2 e instruções para restaurar a compilação. Não é uma versão pronta para produção.
- Teste do publisher realizado em Windows: commit/push funcionaram; referência remota desatualizada foi rejeitada antes de outro clone/commit. A retomada detectou e corrigiu a resolução da raiz padrão quando `-SourceRoot` é omitido; o ensaio sem `-Publish` passou. Nenhum deploy da branch encontrado, e a `main` permaneceu em `b36af53`.
- Prompt permanente disponível em [PROMPT-RETOMADA.md](PROMPT-RETOMADA.md): pode ser colado em qualquer uma das contas, sem copiar conversas nem fixar SHA. Ele orienta a conferir a ponta atual, preservar mudanças locais e criar checkpoints de aproximadamente cinco minutos durante a sessão ativa. Não instala temporizador ou serviço em segundo plano. Alteração documental; Configurações V2 continuam incompletas.
- Retomada V2: parser/menu 4/4, suítes SQL/mocks 13/13, build de 21 páginas, smoke HTTP, lint e browser desktop/celular passaram em QA descartável. Políticas legadas foram preservadas e exibidas em leitura para não reduzir limites silenciosamente. As quatro migrations V2 continuam não aplicadas, e não houve login, OCR, banco ou e-mail reais.
- Histórico de comprovantes: corrigida a digitação de centavos com vírgula e o uso do valor revisado em salvar/exportar/assistir. O lançamento assistido agora bloqueia cópia/abertura quando a gravação falha e mostra o erro no modal. Regressão reproduzida no build anterior e aprovada com o patch, mantendo os ensaios inteiramente locais e fictícios.
- Publicação autorizada pelo usuário em 17/11, após essa validação. Pré-validação confirmou Vercel/produção ainda em `b36af53`, mas o Supabase conectado não tem permissão para `xammlyxakxrysjrzdbeq`. Release completo aguarda reconexão da conta correta; nenhuma das quatro migrations foi aplicada e nenhum deploy ou push à main ocorreu nesta tentativa.
- Atualização de 18/11: a seleção explícita da conexão INEPAD nas ferramentas liberou o acesso. Pré-validação remota somente leitura passou: estrutura-base/RLS/políticas/buckets compatíveis; quatro migrations V2 ainda ausentes. Deploy continua autorizado, mas a escrita dessas migrations depende da autorização específica de banco. Novos vínculos de projetos/aprovadores precisam de configuração pelo administrador; recuperação só do front não desfaz mudanças de RPC/ACL/triggers.
- Após autorização específica em 18/11, migrations de catálogos/políticas e de perfis/importação foram aplicadas e verificadas. Projetos/aprovações e reporting/e-mail continuam pendentes: a confirmação da terceira expirou e sua ausência foi confirmada antes de tentar novamente. Produção do front ainda não atualizada; nenhuma planilha ou perfil pessoal foi importado.
- Conclusão do banco em 18/11, 19:58 -03:00: quatro migrations V2 aplicadas e verificadas, com nove tabelas novas sob RLS e worker restrito ao service_role. Membros/projeto existentes preservados, perfis e fila ainda vazios. Front em preparação para publicar; não confundir atualização do banco com novo deploy. E-mail permanece desativado, e vínculos de projetos/aprovadores exigem configuração administrativa.
