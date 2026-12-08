import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft } from "lucide-react";
import BotaoDevolver from "@/components/BotaoDevolver";
import ChipsEquipamentos from "@/components/ChipsEquipamentos";
import { buscarEmprestimo, paraId } from "@/lib/emprestimos";
import { contarEquipamentos, formatarData, formatarDataHora } from "@/lib/formatar";
import { obterAdmin } from "@/lib/sessao";

export const metadata: Metadata = { title: "Detalhes do empréstimo" };

type Props = {
    params: Promise<{ id: string }>;
};

export default async function EmprestimoDetalhes({ params }: Props) {
    await connection();

    const id = paraId((await params).id);
    const emprestimo = id ? await buscarEmprestimo(id) : null;
    if (!emprestimo) notFound();
    // Devolvidos são histórico (só admin). Trocar o número na URL não revela nada.
    if (emprestimo.devolvido && !(await obterAdmin())) notFound();

    return (
        <main className="pagina pagina-estreita">
            <Link href={emprestimo.devolvido ? "/gerenciamento-interno" : "/emprestimos"} className="voltar">
                <ArrowLeft size={18} aria-hidden="true" />
                {emprestimo.devolvido ? "Voltar ao histórico" : "Voltar para devoluções"}
            </Link>

            <article className="cartao detalhes">
                <header className="detalhes-topo">
                    <div>
                        <p className="texto-suave">Empréstimo #{emprestimo.id}</p>
                        <h1>{emprestimo.professor}</h1>
                    </div>
                    <span className={`selo ${emprestimo.devolvido ? "selo-devolvido" : "selo-ativo"}`}>
                        {emprestimo.devolvido ? "Devolvido" : "Em andamento"}
                    </span>
                </header>

                <dl className="detalhes-info">
                    <div>
                        <dt>Emprestado em</dt>
                        <dd>{formatarData(emprestimo.data_emprestimo)}</dd>
                    </div>
                    <div>
                        <dt>Quantidade</dt>
                        <dd>{contarEquipamentos(emprestimo.tipo_emprestimo, emprestimo.equipamentos.length)}</dd>
                    </div>
                    {emprestimo.devolvido_em && (
                        <div>
                            <dt>Devolvido em</dt>
                            <dd>{formatarDataHora(emprestimo.devolvido_em)}</dd>
                        </div>
                    )}
                </dl>

                <ChipsEquipamentos tipo={emprestimo.tipo_emprestimo} equipamentos={emprestimo.equipamentos} />

                {!emprestimo.devolvido && (
                    <div className="detalhes-acoes">
                        <BotaoDevolver emprestimo={emprestimo} />
                    </div>
                )}
            </article>
        </main>
    );
}
