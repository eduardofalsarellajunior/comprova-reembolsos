# Conta Azul — conexão e conferência do ERP

Em produção, estão liberadas a conexão, a consulta de cadastros e a edição legada de vínculos no INEPAD Reembolso. O envio automático está **desativado**. O novo fluxo por relatório abaixo foi desenvolvido separadamente e ainda não foi publicado. Não reutilize IDs, segredos nem tokens do Painel de Resultados. A renovação gira o refresh token; cada integração precisa manter sua própria autorização.

## 1. Preparação da conta

1. Crie **Reembolsos INEPAD** no [Portal do Desenvolvedor da Conta Azul](https://developers.contaazul.com/), separado do aplicativo do Painel. A Conta Azul oferece [conta de teste](https://developers.contaazul.com/guide) para homologação; use credenciais e ambiente separados dos definitivos. A empresa de teste no Reembolso deve ter o CNPJ correspondente ao retorno do ERP de teste.
2. No **cadastro de produção**, a URL de redirecionamento é exatamente `https://comprova-reembolsos.vercel.app/api/integrations/conta-azul/callback`. Para homologação use o mesmo caminho no domínio HTTPS isolado que for publicado. Mantenha uma configuração por ambiente e finalize um teste antes de liberar a operação real.
3. No servidor, cadastre `CONTA_AZUL_CLIENT_ID`, `CONTA_AZUL_CLIENT_SECRET` e `CONTA_AZUL_REDIRECT_URI`. O servidor já usa `SUPABASE_SERVICE_ROLE_KEY` quando configurada e requer `INTEGRATION_ENCRYPTION_KEY` com 32 bytes aleatórios em Base64. Preserve uma chave de cifragem válida existente; trocá-la sem plano exige reautorizar as conexões que ela protege. Não use prefixo `NEXT_PUBLIC_` nem compartilhe valores em chat. Em [Vercel Environment Variables](https://vercel.com/docs/environment-variables), restrinja o segredo ao ambiente correto.
4. A conexão e os vínculos privados já estão no schema `comprova` em produção (pacote remoto `20261229185002`). A fila, a reserva e o rateio por relatório das migrations locais `20261217005054_comprova_conta_azul_approval_outbox.sql`, `20261229195130_comprova_conta_azul_payable_dispatch_guard.sql` e `20261230142505_comprova_conta_azul_report_routing.sql` devem ser instalados nessa ordem quando autorizados. Nenhuma delas chama o ERP ou modifica Auth, Storage ou outros schemas.
5. Com a nova versão rodando, confira o CNPJ em **Configurações → Dados da empresa**. Um administrador do Reembolso clica **Configurações → Integrações → Conectar Conta Azul** e um administrador do ERP autoriza a empresa correspondente. Se o CNPJ não bater, o sistema não guarda os tokens.

## 2. Conferência sem gravações no ERP

- Clique **Consultar cadastros**. A tela lista categorias de despesa, centros de custo ativos, contas financeiras ativas (incluindo Caixinhas) e nomes de fornecedores ativos. Não cria ou corrige cadastros na Conta Azul. O retorno de fornecedores contém somente ID e nome, não CPF, e-mail ou dados bancários.
- Em Configurações, mantenha **Itaú - conta corrente** como conta pagadora. Ao montar um relatório, escolha um centro de custo da Conta Azul por projeto, inclusive quando for um só. A escolha vale apenas para aquele relatório. Se dois projetos usam o mesmo centro, o envio consolida os valores por centro e preserva a divisão original no relatório. Não é preciso cadastrar vínculos permanentes de projeto, colaborador ou tipo de despesa.
- O cache é reutilizado por 24 horas; não há cron de consulta. A primeira atualização é serializada por empresa, respeita o `Retry-After` e fica pausada de **06h a 06h15, horário de Brasília**, para evitar a carga do Painel. O limite técnico da Conta Azul é por conta ERP conectada, conforme o [FAQ oficial](https://developers.contaazul.com/faq).
- Os tokens ficam cifrados na conexão da empresa. O servidor renova com margem de seis minutos; se perder a confirmação da renovação, não repete o token possivelmente rotacionado. O administrador reconecta. Status para o navegador não contém tokens, CPF, agência, saldo ou dados bancários.
- Alterações de cadastros e confirmação de pagamentos no ERP continuam fora da automação. O usuário conectou a empresa real e consultou seus cadastros; o Itaú foi salvo como conta financeira.

## 3. Regra do lançamento automático

- A aprovação **final** de um relatório reembolsável em reais grava na mesma transação um item interno da fila. Em homologação, aguarde a configuração para enviar no ERP; nenhuma chamada externa fica dentro da aprovação. Aprovação intermediária, rejeição, relatório não reembolsável, marcação como pago e uma tentativa repetida não criam um segundo registro. A migration não exporta aprovações antigas.
- **Uma conta em aberto por relatório**, mesmo com despesas de dias diferentes. A competência é o dia **01 do mês do envio**, no horário de Brasília. O vencimento é o dia da aprovação final **mais sete dias corridos**, mesmo se o envio atrasar. Exemplo: aprovado em 29/12 e enviado em 02/01 → competência 01/01, vencimento 05/01.
- O fornecedor é sempre o solicitante (dono do relatório). O servidor procura o e-mail cadastrado na equipe pela [API de Pessoas](https://developers.contaazul.com/open-api-docs/open-api-person/v1) e só aceita um fornecedor ativo com correspondência exata. Sem resultado confirmado, o título fica pendente e o sistema reconsulta mais tarde. Não usa nome ou CPF editável como identificador de pagamento. Uma resposta incompleta, divergente, ambígua ou inativa não autoriza o lançamento.
- Em homologação, a API retornou `items: null` com `totalItems: 0` para a busca filtrada sem fornecedor. Só zero explícito com lista nula ou vazia conta como ausência; um catálogo incompleto não aciona aviso.
- Se a busca completa não localizar um fornecedor para o solicitante, pedir à Controladoria que confira/corrija ou cadastre o fornecedor. O aviso inclui o código do relatório, sem CPF, dados bancários ou anexos. Envios requerem `CONTA_AZUL_SUPPLIER_NOTICE_ENABLED=true`, `CONTA_AZUL_CONTROLLER_EMAIL` e o provedor de e-mail já validado. O aviso usa chave estável por relatório, sem repetir entrega confirmada.
- A categoria é **Reembolso de projetos** e a conta financeira é **Itaú - conta corrente**. O título usa apenas o valor reembolsável, preserva os centros de custo e as proporções informadas no relatório e tem uma única parcela.
- A referência externa é estável por relatório (`INEPAD-<id do relatório>`). Criar o título não registra pagamento nem baixa. A classificação visual **Lançamento Financeiro** e a exibição da referência na tela do ERP devem ser verificadas na homologação do [evento de contas a pagar](https://developers.contaazul.com/docs/financial-apis-openapi/v1/createpayable).

## 4. Antes de liberar o primeiro envio

1. Financeiro valida centros de custo, a conta Itaú e a categoria fixa; verificar em homologação a busca por e-mail e o aviso quando não houver cadastro. Não criar cadastros no ERP automaticamente.
2. A versão anterior do processador foi publicada desativada; o novo fluxo por relatório ainda não foi implantado. O POST interno autenticado processa um item elegível por chamada, sem agenda cadastrada. Em ambiente de produção exige ativação explícita, empresa confirmada, `CONTA_AZUL_AUTO_SEND_ENABLED=true`, `CONTA_AZUL_AUTO_SEND_COMPANY_ID`, `CONTA_AZUL_AUTO_SEND_AFTER` em UTC e segredo de servidor. Não mudar essas configurações antes da autorização específica.
3. Validar isoladamente a consulta por código e referência, com uma única conta em aberto. A reserva persistente fixa a competência e consome a única tentativa por relatório. Se houver demora, resposta perdida ou encerramento do processo, só fazer consultas de reconciliação; nunca repetir automaticamente a escrita, nem se a busca ainda retornar vazia.
4. Antes de qualquer ativação, autorizar separadamente as migrations pendentes, a publicação, o acionamento/agendamento e um teste autorizado do fluxo de ponta a ponta. Nada anterior ao marco pode ser enviado por padrão. Baixa, correções e cancelamentos não fazem parte da rotina.

## Referências técnicas

[OAuth e consentimento](https://developers.contaazul.com/requestingcode) · [Rotação de tokens](https://developers.contaazul.com/renewingaccesstoken) · [OpenAPI de pessoas](https://developers.contaazul.com/_bundle/open-api-docs/open-api-person.yaml) · [OpenAPI financeiro](https://developers.contaazul.com/_bundle/open-api-docs/open-api-finance.yaml).

## Prévia independente do formulário

A prévia usa o mesmo componente React, com identificadores fictícios e gravação somente no navegador. Não usa servidor, OAuth, credenciais, Supabase ou Conta Azul. Não é homologação dos cadastros reais. Para reproduzir após `npm ci`:

```powershell
npm.cmd exec --yes --package=esbuild@0.25.12 -- esbuild examples/conta-azul-vinculos/main.tsx --bundle --minify --jsx=automatic --outfile=dist/conta-azul-vinculos/app.js
Copy-Item -LiteralPath examples/conta-azul-vinculos/index.html -Destination dist/conta-azul-vinculos/index.html
node scripts/bundle-conta-azul-preview.mjs
node --test tests/conta-azul-mapping-preview.browser.mjs
```

Abra `dist/conta-azul-vinculos/INEPAD-Vinculos-Conta-Azul-TESTE.html` no navegador. `QA_CHROME_PATH` pode apontar ao executável Chromium no teste automático. Os artefatos de build não entram no Git. Para hospedar, envie somente arquivos estáticos gerados para um projeto de demonstração separado, sem vincular o repositório, variáveis Vercel, Supabase ou domínio de produção.
