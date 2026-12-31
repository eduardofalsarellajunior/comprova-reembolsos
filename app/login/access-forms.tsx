"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { supabase } from "@/lib/workspace-browser";

const minPassword = 8;
type Notice = { text: string; error?: boolean };

function formError(error: unknown) {
  const code = error && typeof error === "object" && "code" in error ? error.code : "";
  if (code === "over_email_send_rate_limit" || code === "over_request_rate_limit") {
    return "Houve muitas solicitações. Aguarde alguns minutos antes de tentar novamente.";
  }
  if (code === "weak_password" || code === "same_password") {
    return "Escolha uma senha nova e mais forte, com pelo menos 8 caracteres.";
  }
  return "Não foi possível concluir agora. Tente novamente ou fale com o administrador do INEPAD Reembolso.";
}

function AccessShell({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return <main className="authShell">
    <section className="authIntro">
      <div className="eyebrow">INEPAD Reembolso</div>
      <h1>Seu acesso,<br /><em>passo a passo.</em></h1>
      <p>Use um e-mail ao qual você tem acesso. A equipe INEPAD confirma quais projetos e permissões estarão disponíveis para você.</p>
    </section>
    <section className="authCard authAccessCard" aria-labelledby="access-title">
      <Image src="/inepad-reembolso/logo.png" alt="INEPAD Reembolso" width={224} height={96} style={{ width: "min(224px, 100%)", height: "auto" }} unoptimized />
      <h2 id="access-title">{title}</h2>
      <p>{description}</p>
      {children}
      <Link className="authSwitch" href="/login">Voltar para Entrar</Link>
    </section>
  </main>;
}

function AccountNotice({ notice }: { notice: Notice | null }) {
  return notice && <div className="authNotice" role={notice.error ? "alert" : "status"}>{notice.text}</div>;
}

function NewPasswordFields({ password, confirmation, setPassword, setConfirmation, disabled }: {
  password: string; confirmation: string; setPassword: (value: string) => void; setConfirmation: (value: string) => void; disabled: boolean;
}) {
  const [visible, setVisible] = useState(false);
  const type = visible ? "text" : "password";
  return <>
    <label htmlFor="access-password">Nova senha</label>
    <input id="access-password" type={type} autoComplete="new-password" minLength={minPassword} maxLength={72} required
      aria-describedby="password-help" disabled={disabled} value={password} onChange={(event) => setPassword(event.target.value)} />
    <small id="password-help">Use pelo menos 8 caracteres. Escolha uma senha só para este sistema.</small>
    <label htmlFor="access-password-repeat">Confirme a nova senha</label>
    <input id="access-password-repeat" type={type} autoComplete="new-password" minLength={minPassword} maxLength={72} required
      disabled={disabled} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
    <button className="authSwitch" type="button" aria-pressed={visible} disabled={disabled} onClick={() => setVisible(!visible)}>
      {visible ? "Ocultar senhas" : "Mostrar senhas"}
    </button>
  </>;
}

export function CreateAccountForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [requested, setRequested] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (password !== confirmation) {
      setNotice({ text: "As senhas não coincidem. Confira os dois campos.", error: true }); return;
    }
    setBusy(true); setNotice(null);
    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(), password, options: { emailRedirectTo: window.location.origin },
      });
      if (error && error.code !== "user_already_exists" && error.code !== "email_exists") throw error;
      if (data?.session) { router.replace("/relatorios"); return; }
      setPassword(""); setConfirmation(""); setRequested(true);
    } catch (error) {
      setNotice({ text: formError(error), error: true });
    } finally { setBusy(false); }
  }
  async function resendConfirmation() {
    if (busy) return;
    setBusy(true); setNotice(null);
    try {
      const { error } = await supabase.auth.resend({
        type: "signup", email: email.trim().toLowerCase(),
        options: { emailRedirectTo: window.location.origin },
      });
      if (error && !["user_not_found", "user_already_exists", "email_exists"].includes(error.code || "")) throw error;
      setNotice({ text: "Se a confirmação estiver pendente e o envio estiver disponível, o link chegará ao seu e-mail." });
    } catch (error) { setNotice({ text: formError(error), error: true }); }
    finally { setBusy(false); }
  }

  return <AccessShell title="Criar meu acesso" description="Para colaboradores e consultores externos. Gmail e outros e-mails funcionam; você não precisa de Office 365.">
    {requested ? <div className="authNotice" role="status">
      <strong>Próximo passo: verifique seu e-mail</strong>
      <p>Se uma conta nova foi criada, abra a confirmação na caixa de entrada ou no spam. Se você já tem acesso ou não recebeu a confirmação, volte para Entrar ou use <Link href="/recuperar-senha">Esqueci minha senha</Link>.</p>
      <button type="button" className="authSwitch" disabled={busy} onClick={() => void resendConfirmation()}>Reenviar confirmação</button>
      <button type="button" className="authSwitch" disabled={busy} onClick={() => { setRequested(false); setNotice(null); }}>Conferir ou corrigir meu e-mail</button>
    </div> : <form className="authAccessForm" onSubmit={submit}>
      <label htmlFor="access-email">Seu e-mail</label>
      <input id="access-email" type="email" autoComplete="email" required maxLength={254} disabled={busy} value={email} onChange={(event) => setEmail(event.target.value)} />
      <small>Use o mesmo endereço que você informou à equipe INEPAD.</small>
      <NewPasswordFields {...{ password, confirmation, setPassword, setConfirmation }} disabled={busy} />
      <button className="primary" type="submit" disabled={busy}>{busy ? "Aguarde…" : "Criar meu acesso"}</button>
    </form>}
    <AccountNotice notice={notice} />
    <p className="authAccessHint">Criar a conta não concede acesso aos projetos. Um administrador da empresa libera seu perfil, seus projetos e quem aprova seus relatórios.</p>
  </AccessShell>;
}

export function RecoverAccountForm() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setNotice(null);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
        redirectTo: new URL("/redefinir-senha", window.location.origin).href,
      });
      if (error && error.code !== "user_not_found") throw error;
      setNotice({ text: "Se o endereço estiver cadastrado e o envio estiver disponível, você receberá um link. Confira também o spam e abra o link no mesmo navegador em que fez a solicitação." });
    } catch (error) { setNotice({ text: formError(error), error: true }); }
    finally { setBusy(false); }
  }
  return <AccessShell title="Recuperar minha senha" description="Use esta opção se você já tem cadastro, mas não sabe a senha.">
    <form className="authAccessForm" onSubmit={submit}>
      <label htmlFor="recovery-email">E-mail de acesso</label>
      <input id="recovery-email" type="email" autoComplete="email" required maxLength={254} disabled={busy} value={email} onChange={(event) => setEmail(event.target.value)} />
      <button className="primary" type="submit" disabled={busy}>{busy ? "Aguarde…" : "Solicitar link de recuperação"}</button>
    </form>
    <AccountNotice notice={notice} />
  </AccessShell>;
}

export function SetNewPasswordForm() {
  const [recoveryUser, setRecoveryUser] = useState("");
  const [checking, setChecking] = useState(true);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  useEffect(() => {
    let mounted = true;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" && session?.user) setRecoveryUser(session.user.id);
      if (event === "SIGNED_OUT") setRecoveryUser("");
    });
    // An ordinary signed-in session does not unlock this form.
    void supabase.auth.getSession().catch(() => {}).finally(() => { if (mounted) setChecking(false); });
    return () => { mounted = false; subscription.unsubscribe(); };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!recoveryUser || busy) return;
    if (password !== confirmation) {
      setNotice({ text: "As senhas não coincidem. Confira os dois campos.", error: true }); return;
    }
    setBusy(true); setNotice(null);
    try {
      const { data, error: sessionError } = await supabase.auth.getUser();
      if (sessionError || data.user?.id !== recoveryUser) {
        setRecoveryUser(""); return;
      }
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setPassword(""); setConfirmation(""); setSaved(true);
      await supabase.auth.signOut({ scope: "local" }).catch(() => {});
    } catch (error) { setNotice({ text: formError(error), error: true }); }
    finally { setBusy(false); }
  }

  return <AccessShell title="Definir nova senha" description="Para proteger sua conta, esta tela só aceita um link de recuperação válido.">
    {saved ? <p className="authNotice" role="status">Senha atualizada. Volte para Entrar e use sua nova senha.</p> : recoveryUser ? <form className="authAccessForm" onSubmit={submit}>
      <NewPasswordFields {...{ password, confirmation, setPassword, setConfirmation }} disabled={busy} />
      <button className="primary" type="submit" disabled={busy}>{busy ? "Salvando…" : "Salvar nova senha"}</button>
    </form> : checking ? <p role="status">Verificando o link…</p> : <p className="authNotice" role="status">O link não está disponível neste navegador ou já expirou. <Link href="/recuperar-senha">Solicite um novo link</Link>.</p>}
    <AccountNotice notice={notice} />
  </AccessShell>;
}
