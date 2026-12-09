import type { Metadata } from "next";
import { connection } from "next/server";
import Historico from "@/components/Historico";
import { listarHistorico, versaoHistorico } from "@/lib/emprestimos";
import { exigirAdmin } from "@/lib/sessao";

export const metadata: Metadata = {
    title: "Histórico",
    robots: { index: false, follow: false },
};

export default async function GerenciamentoInterno() {
    await connection();
    await exigirAdmin("/gerenciamento-interno");
    // A versão vem ANTES da lista: se algo mudar entre as duas consultas, a
    // versão fica "atrasada" e a página busca de novo na primeira verificação.
    const versao = await versaoHistorico();
    const emprestimos = await listarHistorico();

    return <Historico emprestimosIniciais={emprestimos} versaoInicial={versao} />;
}
