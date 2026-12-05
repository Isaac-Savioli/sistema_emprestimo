import type { Metadata } from "next";
import { connection } from "next/server";
import Historico from "@/components/Historico";
import { listarHistorico } from "@/lib/emprestimos";

export const metadata: Metadata = {
    title: "Histórico",
    robots: { index: false, follow: false },
};

export default async function GerenciamentoInterno() {
    await connection();
    const emprestimos = await listarHistorico();

    return <Historico emprestimosIniciais={emprestimos} />;
}
