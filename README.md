# INEPAD Reembolso

Aplicativo para criar relatórios de reembolso, ler e conferir comprovantes dentro do relatório e acompanhar as aprovações. A página inicial abre em **Relatórios**; o menu lateral também dá acesso a **Aprovações** e **Configurações**.

## Configuração

Copie `.env.example` para `.env.local` e configure:

- `NEXT_PUBLIC_SUPABASE_URL`: URL pública do projeto Supabase.
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: chave pública do Supabase.
- `GEOAPIFY_API_KEY`: chave privada de servidor para o piloto de mapa, sugestões de endereços no Brasil e cálculo de percurso. Não use prefixo `NEXT_PUBLIC_`. O fluxo novo não exige chaves do Google.
- `OPENAI_API_KEY`: chave privada usada somente pela rota no servidor.
- `VEXPENSES_API_TOKEN`: token público da empresa na VExpenses, usado somente no servidor.
- `SUPABASE_SERVICE_ROLE_KEY`: somente para rotas de servidor/worker; nunca vai para o navegador.
- `INTEGRATION_ENCRYPTION_KEY`: segredo de 32 bytes/base64 para proteger tokens da Conta Azul.
- `CONTA_AZUL_CLIENT_ID`, `CONTA_AZUL_CLIENT_SECRET` e `CONTA_AZUL_REDIRECT_URI`: credenciais OAuth da aplicação Conta Azul.
- `CONTA_AZUL_SYNC_CRON_SECRET`: configuração legada; a exportação e a baixa ficam desativadas no piloto de leitura.

Para configurar uma aplicação OAuth **separada** do Painel de Resultados e testar sem criar títulos, veja o [guia do piloto Conta Azul](docs/CONTA-AZUL-PILOTO.md).

No Supabase destino, o schema `comprova` precisa ser incluído em **API > Exposed schemas**. O bucket `comprova-documents` deve permanecer privado, e as tabelas do schema `comprova` devem manter RLS habilitado.

A integração com a VExpenses identifica o usuário pelo mesmo e-mail utilizado no login, carrega categorias e relatórios abertos e exige confirmação antes de criar cada despesa real.

### Teste do Geoapify

1. Em uma base Supabase isolada de teste, aplique as migrations versionadas, incluindo `20261215212755_comprova_geoapify_pilot.sql` após `20261215204754_comprova_mileage_itinerary.sql`. Não utilize credenciais de produção.
2. Crie um projeto dedicado em [Geoapify My Projects](https://myprojects.geoapify.com/) no [plano Free](https://www.geoapify.com/pricing/). Configure a chave somente no servidor do ambiente de teste como `GEOAPIFY_API_KEY`.
3. Com um usuário de teste autorizado, abra **Relatórios → Adicionar Despesa → Lançar Percurso → Selecionar no mapa**. Escolha a origem, uma ou mais paradas (até 10) e o destino, calcule a distância e confira o reembolso antes de salvar.

O mapa exige login e vínculo ativo. O piloto tem limite interno compartilhado de 1.500 créditos estimados por dia (UTC), reservados de forma conservadora para mapas, sugestões e rotas. As imagens do mapa são pedidas em intervalos para reduzir picos. Confira o uso real no painel do provedor; o limite interno não é um teto contratual. O provedor recebe os termos de busca e as coordenadas, mas não recebe os comprovantes, a conta do membro nem o relatório. Sem chave, sem o controle de uso ou em caso de falha do provedor, o percurso manual continua disponível. O cálculo não dispensa comprovante quando a política de quilometragem o exige.

## Arquitetura do produto

O histórico da evolução do COMPROVA, agora INEPAD Reembolso, para um sistema de gestão de reembolsos está em [`docs/ARQUITETURA-CLONE-VEXPENSES-V1.md`](docs/ARQUITETURA-CLONE-VEXPENSES-V1.md). A mudança de marca não renomeia o repositório, o domínio nem os recursos Supabase.

## Desenvolvimento

```bash
npm run dev
```

## Verificação

```bash
npm run lint
npm run build
```
