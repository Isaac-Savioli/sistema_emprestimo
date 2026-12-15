import type { Metadata } from "next";
import { connection } from "next/server";
import AgendaEquipamentos from "@/components/analytics/AgendaEquipamentos";
import { carregarPaginaEquipamentos } from "@/lib/analytics";
import type { ChavePeriodo } from "@/lib/analytics-calculo";
import { versaoHistorico } from "@/lib/emprestimos";
import { exigirAdmin } from "@/lib/sessao";

export const metadata: Metadata = {
    title: "Equipamentos · Analytics",
    robots: { index: false, follow: false },
};

type Props = {
    searchParams: Promise<{ periodo?: string | string[] }>;
};

/** Só 30 dias, 90 dias e Tudo (7 dias é o mapa da aba Equipamentos). Qualquer outro valor vira 30. */
const PERMITIDOS: ChavePeriodo[] = ["30", "90", "tudo"];

export default async function AnalyticsEquipamentos({ searchParams }: Props) {
    await connection();
    const [, versao, { periodo }] = await Promise.all([exigirAdmin("/admin/analytics/equipamentos"), versaoHistorico(), searchParams]);
    const chave: ChavePeriodo = PERMITIDOS.includes(periodo as ChavePeriodo) ? (periodo as ChavePeriodo) : "30";

    // Login e versão juntos; a versão vem ANTES dos dados (ver /admin/analytics).
    const dados = await carregarPaginaEquipamentos(chave);

    return (
        <AgendaEquipamentos
            // Outro período recomeça a tela (rolagem no fim, popup fechado).
            key={chave}
            dados={dados}
            versao={versao}
            atualizadoEm={new Date().toISOString()}
        />
    );
}
