import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft } from "lucide-react";
import BotaoAdicionar from "@/components/BotaoAdicionar";
import BotaoDevolver from "@/components/BotaoDevolver";
import BotaoTrocar from "@/components/BotaoTrocar";
import SituacaoItens from "@/components/SituacaoItens";
import { buscarEmprestimo, paraId } from "@/lib/emprestimos";
import { contarEquipamentos, formatarData, formatarDataHora, itensPendentes } from "@/lib/formatar";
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

    const pendentes = itensPendentes(emprestimo);
    const originais = emprestimo.equipamentos.filter((item) => !item.no_lugar_de);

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
                    {emprestimo.devolvido ? (
                        <div>
                            <dt>Quantidade</dt>
                            {/* Itens que entraram por troca não contam de novo. */}
                            <dd>{contarEquipamentos(emprestimo.tipo_emprestimo, originais.length)}</dd>
                        </div>
                    ) : (
                        <div>
                            <dt>Com o professor</dt>
                            <dd>{contarEquipamentos(emprestimo.tipo_emprestimo, pendentes.length)}</dd>
                        </div>
                    )}
                    {emprestimo.devolvido_em && (
                        <div>
                            <dt>Devolvido em</dt>
                            <dd>{formatarDataHora(emprestimo.devolvido_em)}</dd>
                        </div>
                    )}
                </dl>

                <h2 className="detalhes-subtitulo">Equipamentos</h2>
                <SituacaoItens tipo={emprestimo.tipo_emprestimo} itens={emprestimo.equipamentos} />

                {!emprestimo.devolvido && (
                    <div className="detalhes-acoes">
                        <BotaoAdicionar emprestimo={emprestimo} />
                        <BotaoTrocar emprestimo={emprestimo} />
                        <BotaoDevolver emprestimo={emprestimo} />
                    </div>
                )}
            </article>
        </main>
    );
}
