# Conta Azul — conexão e conferência do ERP

Esta entrega prepara um piloto **somente leitura**, com uma aplicação OAuth própria do INEPAD Reembolso. Não reutilize IDs, segredos nem tokens do Painel de Resultados. A renovação gira o refresh token; cada integração precisa manter sua própria autorização.

## 1. Preparação da conta

1. Crie **Reembolsos INEPAD** no [Portal do Desenvolvedor da Conta Azul](https://developers.contaazul.com/), separado do aplicativo do Painel. A Conta Azul oferece [conta de teste](https://developers.contaazul.com/guide) para homologação; use credenciais e ambiente separados dos definitivos. A empresa de teste no Reembolso deve ter o CNPJ correspondente ao retorno do ERP de teste.
2. No **cadastro de produção**, a URL de redirecionamento é exatamente `https://comprova-reembolsos.vercel.app/api/integrations/conta-azul/callback`. Para homologação use o mesmo caminho no domínio HTTPS isolado que for publicado. Mantenha uma configuração por ambiente e finalize um teste antes de liberar a operação real.
3. No servidor, cadastre `CONTA_AZUL_CLIENT_ID`, `CONTA_AZUL_CLIENT_SECRET` e `CONTA_AZUL_REDIRECT_URI`. O servidor já usa `SUPABASE_SERVICE_ROLE_KEY` quando configurada e requer `INTEGRATION_ENCRYPTION_KEY` com 32 bytes aleatórios em Base64. Preserve uma chave de cifragem válida existente; trocá-la sem plano exige reautorizar as conexões que ela protege. Não use prefixo `NEXT_PUBLIC_` nem compartilhe valores em chat. Em [Vercel Environment Variables](https://vercel.com/docs/environment-variables), restrinja o segredo ao ambiente correto.
4. Antes do deploy, aplique a migration local `20261216160058_comprova_conta_azul_read_only_pilot.sql` apenas no banco autorizado para aquele ambiente. Ela cria uma área de conexão por empresa no schema `comprova`, com RLS e sem acesso direto pelo navegador. Não altera Auth, Storage, os demais schemas ou a estrutura da integração do Painel de Resultados. O cron continua desativado.
5. Com a nova versão rodando, confira o CNPJ em **Configurações → Dados da empresa**. Um administrador do Reembolso clica **Configurações → Integrações → Conectar Conta Azul** e um administrador do ERP autoriza a empresa correspondente. Se o CNPJ não bater, o sistema não guarda os tokens.

## 2. Conferência sem gravações no ERP

- Clique **Consultar cadastros**. A tela apenas lista categorias de despesa, centros de custo ativos e contas financeiras ativas. Não cria ou corrige cadastros na Conta Azul.
- O cache é reutilizado por 24 horas; não há cron de consulta. A primeira atualização é serializada por empresa, respeita o `Retry-After` e fica pausada de **06h a 06h15, horário de Brasília**, para evitar a carga do Painel. O limite técnico da Conta Azul é por conta ERP conectada, conforme o [FAQ oficial](https://developers.contaazul.com/faq).
- Os tokens ficam cifrados na conexão da empresa. O servidor renova com margem de seis minutos; se perder a confirmação da renovação, não repete o token possivelmente rotacionado. O administrador reconecta. Status para o navegador não contém tokens, CPF, agência, saldo ou dados bancários.
- Lançamentos patrimoniais, alterações de pessoas e confirmação de pagamentos continuam bloqueados. Nenhuma conta de teste ou ERP do INEPAD foi conectada durante o desenvolvimento.

## 3. Antes de liberar o primeiro envio

1. Financeiro valida os vínculos de tipo de despesa → categoria já existente e projeto → centro de custo já existente. Confirmar conta financeira pagadora, regra de vencimento, identificação do beneficiário e se o financeiro fará a baixa na conciliação da Conta Azul. Não criar categorias, centros de custo ou contas via API. Não inferir autorização para criar fornecedor.
2. Confirmar o modelo de título por data de competência quando um relatório tem despesas em datas diferentes. A prévia técnica agrupa por dia e categoria, usa o colaborador reembolsado como fornecedor, exclui valores não reembolsáveis, fecha o rateio por projeto em centavos e inclui link autenticado para o relatório. Ela não é ligada a um endpoint de escrita.
3. Validar em conta de teste o filtro `referencias`: o [contrato do financeiro](https://developers.contaazul.com/_bundle/open-api-docs/open-api-finance.yaml) documenta o filtro e exige um intervalo de datas na listagem, mas não prova que o campo retorna exatamente `referencia_externa`. Provar a busca por título existente e por ID, implementar reconciliação e enviar novamente só após resolução de resposta incerta; nunca repetir um POST às cegas.
4. Após validar e receber autorização específica, testar um único lançamento de baixo valor com o financeiro e verificar o item da DRE no Painel. Manter baixa, correções e cancelamentos fora da automação até uma decisão fiscal/financeira.

## Referências técnicas

[OAuth e consentimento](https://developers.contaazul.com/requestingcode) · [Rotação de tokens](https://developers.contaazul.com/renewingaccesstoken) · [OpenAPI de pessoas](https://developers.contaazul.com/_bundle/open-api-docs/open-api-person.yaml) · [OpenAPI financeiro](https://developers.contaazul.com/_bundle/open-api-docs/open-api-finance.yaml).
