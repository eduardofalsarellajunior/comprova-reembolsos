# Primeiro acesso, projetos e aprovadores

## Para o colaborador

1. Na página **Entrar**, escolha **Primeiro acesso? Criar uma conta**. Use o mesmo e-mail que deu à equipe INEPAD. Gmail e outros provedores são aceitos, sem Office 365.
2. Escolha e repita uma senha exclusiva. Se houver uma confirmação pendente, abra a mensagem no mesmo navegador, ou use **Reenviar confirmação**. Se já tiver cadastro, entre ou peça um link em **Esqueci minha senha**. Não repita a criação da conta nem compartilhe o link de recuperação.
3. Ao entrar, se nenhuma empresa estiver disponível, informe seu e-mail à equipe INEPAD e aguarde a liberação. Criar o acesso não concede permissões na empresa.

## Para o administrador do INEPAD

1. Em **Configurações → Membros de equipe**, cadastre ou edite o acesso pelo mesmo e-mail. Escolha o perfil e indique pelo menos um aprovador. O cadastro administrativo não define a senha nem envia convite.
2. Em **Editar → Projetos vinculados**, selecione os projetos aprovados para o colaborador. Para consultores que devem lançar apenas nesses projetos, mantenha **Permitir lançamentos só nos projetos vinculados**. Sem nenhum projeto ativo vinculado, um acesso restrito não pode criar um relatório. Vincular não concede papel de gestor ou visibilidade de relatórios de terceiros.
3. Em **Responsáveis por aprovação**, edite a cadeia ordenada do solicitante. O Administrador pode usar todos os projetos ativos; para os próprios reembolsos, precisa de outro Administrador ativo. O perfil Intermediário não pode aprovar relatórios de Administradores. Não conceda acesso administrativo somente para testar se a pessoa não estiver autorizada a ter esse perfil.
4. Se um relatório em andamento de um Administrador ainda estiver atribuído a um Intermediário, a decisão será bloqueada. O solicitante pode retirar o relatório, o Administrador pode ajustar os responsáveis e o solicitante pode reenviar quando estiver correto. Não reenvie um relatório já aprovado.

## Antes de colocar no ar

- A migração muda apenas o schema `comprova`; preserve identidades, contas e histórico. Não altere, confirme nem redefina a senha de um usuário por SQL.
- No ambiente autorizado, verifique o provedor de e-mail do **Supabase Auth** e permita a URL exata do aplicativo terminada em `/redefinir-senha`, mantendo as URLs existentes. Não amplie a lista com curingas para contornar a configuração. A recuperação por e-mail de login é distinta dos avisos de reembolso.
- Teste, com uma conta e um endereço de teste autorizados, entrega, retorno pelo link, login e liberação dos projetos. Sem provedor funcional o usuário pode ver instruções, mas o e-mail pode não chegar; não desative a confirmação como atalho.
