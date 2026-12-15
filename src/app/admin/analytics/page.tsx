import type { Metadata } from "next";
import { connection } from "next/server";
import PainelAnalytics, { type Aba } from "@/components/analytics/PainelAnalytics";
import { carregarAnalytics } from "@/lib/analytics";
import { PERIODOS, type ChavePeriodo } from "@/lib/analytics-calculo";
import { versaoHistorico } from "@/lib/emprestimos";
import { exigirAdmin } from "@/lib/sessao";

export const metadata: Metadata = {
    title: "Analytics",
    robots: { index: false, follow: false },
};

type Props = {
    searchParams: Promise<{ periodo?: string | string[]; aba?: string | string[] }>;
};

export default async function Analytics({ searchParams }: Props) {
    await connection();
    const [, versao, { periodo, aba }] = await Promise.all([exigirAdmin("/admin/analytics"), versaoHistorico(), searchParams]);
    const periodoInicial: ChavePeriodo = PERIODOS.includes(periodo as ChavePeriodo) ? (periodo as ChavePeriodo) : "30";
    const abaInicial: Aba = aba === "equipamentos" ? "equipamentos" : "geral";

    // Login e versão vão juntos (uma ida ao banco a menos; sem login, a versão é
    // descartada). A versão vem ANTES dos dados: se algo mudar entre as duas
    // consultas, ela fica "atrasada" e a tela recalcula na primeira verificação.
    const dados = await carregarAnalytics();

    return (
        <PainelAnalytics
            dados={dados}
            periodoInicial={periodoInicial}
            abaInicial={abaInicial}
            versao={versao}
            atualizadoEm={new Date().toISOString()}
        />
    );
}
