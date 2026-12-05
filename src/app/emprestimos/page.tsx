import type { Metadata } from "next";
import { connection } from "next/server";
import ListaDevolucao from "@/components/ListaDevolucao";
import { listarEmprestimosAtivos } from "@/lib/emprestimos";

export const metadata: Metadata = { title: "Devolver" };

export default async function Emprestimos() {
    await connection();
    const emprestimos = await listarEmprestimosAtivos();

    return (
        <main className="pagina">
            <header className="pagina-topo">
                <h1>Devolver equipamentos</h1>
                <p>Encontre o professor e toque em Devolver.</p>
            </header>

            <ListaDevolucao emprestimos={emprestimos} />
        </main>
    );
}
