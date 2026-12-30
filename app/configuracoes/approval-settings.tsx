"use client";

import { useEffect, useState } from "react";
import { supabase, type Member } from "@/lib/workspace-browser";
import { MemberApprovalLinks } from "./project-settings";

export default function ApprovalSettings({ companyId, members, loading }: {
  companyId: string; members: Member[]; loading: boolean;
}) {
  const [memberId, setMemberId] = useState("");
  const [names, setNames] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const { data, error } = await supabase.from("company_member_profiles")
          .select("member_id,full_name").eq("company_id", companyId);
        const profiles = (data ?? []) as { member_id: string; full_name: string | null }[];
        if (active && !error) setNames(Object.fromEntries(profiles.map(({ member_id, full_name }) => [member_id, full_name ?? ""])));
      } catch { /* Emails remain available when a name cannot be loaded. */ }
    })();
    return () => { active = false; };
  }, [companyId]);

  const team = members.map((member) => ({ ...member, display_name: names[member.id] }))
    .sort((a, b) => (a.display_name || a.email).localeCompare(b.display_name || b.email, "pt-BR"));
  const selected = team.find((member) => member.id === memberId);

  return <section className="reportCard">
    <h2>Responsáveis por aprovação</h2>
    <p className="muted">Selecione um colaborador e indique quem deve aprovar seus reembolsos. Se houver mais de um responsável, todos aprovam na ordem escolhida.</p>
    <label>Colaborador<select value={selected?.id || ""} disabled={loading || !team.length} onChange={(event) => setMemberId(event.target.value)}>
      <option value="">{loading ? "Carregando equipe…" : "Selecione um colaborador"}</option>
      {team.map((member) => <option key={member.id} value={member.id}>{member.display_name ? `${member.display_name} — ${member.email}` : member.email}{!member.active ? " (inativo)" : ""}</option>)}
    </select></label>
    {selected && <MemberApprovalLinks key={selected.id} companyId={companyId} members={team} memberId={selected.id} editable showRequesters={false} />}
  </section>;
}
