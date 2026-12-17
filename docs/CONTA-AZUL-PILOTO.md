# Conta Azul — conexão e conferência do ERP

Esta entrega prepara um piloto **somente leitura**, com uma aplicação OAuth própria do INEPAD Reembolso. Não reutilize IDs, segredos nem tokens do Painel de Resultados. A renovação gira o refresh token; cada integração precisa manter sua própria autorização.

## 1. Preparação da conta

1. Crie **Reembolsos INEPAD** no [Portal do Desenvolvedor da Conta Azul](https://developers.contaazul.com/), separado do aplicativo do Painel. A Conta Azul oferece [conta de teste](https://developers.contaazul.com/guide) para homologação; use credenciais e ambiente separados dos definitivos. A empresa de teste no Reembolso deve ter o CNPJ correspondente ao retorno do ERP de teste.
2. No **cadastro de produção**, a URL de redirecionamento é exatamente `https://comprova-reembolsos.vercel.app/api/integrations/conta-azul/callback`. Para homologação use o mesmo caminho no domínio HTTPS isolado que for publicado. Mantenha uma configuração por ambiente e finalize um teste antes de liberar a operação real.
3. No servidor, cadastre `CONTA_AZUL_CLIENT_ID`, `CONTA_AZUL_CLIENT_SECRET` e `CONTA_AZUL_REDIRECT_URI`. O servidor já usa `SUPABASE_SERVICE_ROLE_KEY` quando configurada e requer `INTEGRATION_ENCRYPTION_KEY` com 32 bytes aleatórios em Base64. Preserve uma chave de cifragem válida existente; trocá-la sem plano exige reautorizar as conexões que ela protege. Não use prefixo `NEXT_PUBLIC_` nem compartilhe valores em chat. Em [Vercel Environment Variables](https://vercel.com/docs/environment-variables), restrinja o segredo ao ambiente correto.
4. Antes do deploy, aplique as migrations locais `20261216160058_comprova_conta_azul_read_only_pilot.sql` e `20261217005054_comprova_conta_azul_approval_outbox.sql` apenas no banco autorizado para aquele ambiente. Elas criam a conexão e a fila privada no schema `comprova`. Não alteram Auth, Storage, os demais schemas ou a estrutura da integração do Painel de Resultados. O cron e o envio ao ERP continuam desativados.
5. Com a nova versão rodando, confira o CNPJ em **Configurações → Dados da empresa**. Um administrador do Reembolso clica **Configurações → Integrações → Conectar Conta Azul** e um administrador do ERP autoriza a empresa correspondente. Se o CNPJ não bater, o sistema não guarda os tokens.

## 2. Conferência sem gravações no ERP

- Clique **Consultar cadastros**. A tela apenas lista categorias de despesa, centros de custo ativos e contas financeiras ativas. Não cria ou corrige cadastros na Conta Azul.
- O cache é reutilizado por 24 horas; não há cron de consulta. A primeira atualização é serializada por empresa, respeita o `Retry-After` e fica pausada de **06h a 06h15, horário de Brasília**, para evitar a carga do Painel. O limite técnico da Conta Azul é por conta ERP conectada, conforme o [FAQ oficial](https://developers.contaazul.com/faq).
- Os tokens ficam cifrados na conexão da empresa. O servidor renova com margem de seis minutos; se perder a confirmação da renovação, não repete o token possivelmente rotacionado. O administrador reconecta. Status para o navegador não contém tokens, CPF, agência, saldo ou dados bancários.
- Lançamentos patrimoniais, alterações de pessoas e confirmação de pagamentos continuam bloqueados. Nenhuma conta de teste ou ERP do INEPAD foi conectada durante o desenvolvimento.

## 3. Regra do lançamento automático

- A aprovação **final** de um relatório reembolsável em reais grava na mesma transação um item interno da fila. Em homologação, aguarde a configuração para enviar no ERP; nenhuma chamada externa fica dentro da aprovação. Aprovação intermediária, rejeição, relatório não reembolsável, marcação como pago e uma tentativa repetida não criam um segundo registro. A migration não exporta aprovações antigas.
- **Uma conta em aberto por relatório**, mesmo com despesas de diferentes dias. Competência = dia da aprovação final em `America/Sao_Paulo`; vencimento = essa data **mais sete dias corridos**. Por exemplo: aprovação em 16/12, competência 16/12, vencimento 23/12. Um atraso no processamento da fila não muda essas datas.
- O colaborador reembolsado é o fornecedor. O título usa apenas o valor reembolsável, o centro de custo correspondente ao projeto (com rateio se houver mais de um), a categoria existente que o Financeiro mapear (por exemplo, **Reembolso de projetos**) e a conta financeira validada. A descrição contém código e nome do relatório, tipo de gasto, departamento quando disponível, “Reembolsável” e “INEPAD Reembolso”. O link em observação exige login; não publicar os comprovantes.
- A referência externa é estável por relatório (`INEPAD-<id do relatório>`). Criar o título não registra pagamento nem baixa. A classificação visual **Lançamento Financeiro** e a exibição da referência na tela do ERP devem ser verificadas na homologação do [evento de contas a pagar](https://developers.contaazul.com/docs/financial-apis-openapi/v1/createpayable).

## 4. Antes de liberar o primeiro envio

1. Financeiro valida os vínculos de tipo de despesa → categoria já existente e projeto → centro de custo já existente. Confirmar conta financeira pagadora, vínculo do colaborador com fornecedor e procedimento manual de baixa. Não criar categorias, centros de custo ou contas via API. Não inferir autorização para criar fornecedor.
2. A fila e a montagem do título já seguem a regra da seção anterior, mas ainda não há envio do título à Conta Azul. Implementar a operação de envio com registro do ID retornado e fluxo de reconciliação; ativar somente após autorização específica e validação isolada. Definir o marco de ativação e não enviar itens retidos anteriores a ele sem autorização específica, mesmo se já estiverem na fila.
3. Validar em conta de teste o filtro `referencias`: o [contrato do financeiro](https://developers.contaazul.com/_bundle/open-api-docs/open-api-finance.yaml) documenta o filtro e exige um intervalo de datas na listagem, mas não prova que o campo retorna exatamente `referencia_externa`. Provar a busca por título existente e por ID, implementar reconciliação e enviar novamente só após resolução de resposta incerta; nunca repetir um POST às cegas.
4. Após validar e receber autorização específica, testar um único lançamento de baixo valor com o financeiro e verificar o item da DRE no Painel. Manter baixa, correções e cancelamentos fora da automação até uma decisão fiscal/financeira.

## Referências técnicas

[OAuth e consentimento](https://developers.contaazul.com/requestingcode) · [Rotação de tokens](https://developers.contaazul.com/renewingaccesstoken) · [OpenAPI de pessoas](https://developers.contaazul.com/_bundle/open-api-docs/open-api-person.yaml) · [OpenAPI financeiro](https://developers.contaazul.com/_bundle/open-api-docs/open-api-finance.yaml).
