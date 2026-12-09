"use client";

import { useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import BotaoAdicionar from "@/components/BotaoAdicionar";
import BotaoDevolver from "@/components/BotaoDevolver";
import BotaoTrocar from "@/components/BotaoTrocar";
import ChipsEquipamentos from "@/components/ChipsEquipamentos";
import { contarEquipamentos, filtrarEmprestimos, formatarData, itensPendentes } from "@/lib/formatar";
import type { Emprestimo } from "@/lib/tipos";

type Props = {
    emprestimos: Emprestimo[];
};

export default function ListaDevolucao({ emprestimos }: Props) {
    const [busca, setBusca] = useState("");
    const visiveis = filtrarEmprestimos(emprestimos, busca);

    if (emprestimos.length === 0) {
        return (
            <div className="vazio">
                <h2>Nada para devolver</h2>
                <p>Todos os equipamentos estão guardados.</p>
                <Link href="/emprestar" className="botao botao-secundario">
                    Fazer um empréstimo
                </Link>
            </div>
        );
    }

    return (
        <>
            {emprestimos.length > 3 && (
                <div className="busca">
                    <Search size={18} aria-hidden="true" />
                    <input
                        type="search"
                        placeholder="Buscar pelo nome do professor ou número"
                        aria-label="Buscar empréstimo"
                        value={busca}
                        onChange={(event) => setBusca(event.target.value)}
                    />
                </div>
            )}

            {visiveis.length === 0 ? (
                <div className="vazio">
                    <h2>Nenhum resultado</h2>
                    <p>Confira o nome digitado ou limpe a busca.</p>
                </div>
            ) : (
                <ul className="lista">
                    {visiveis.map((emprestimo) => {
                        const pendentes = itensPendentes(emprestimo);
                        const devolvidos = emprestimo.equipamentos.filter(
                            (item) => item.devolvido_em && !item.trocado_por
                        ).length;
                        const trocas = emprestimo.equipamentos.filter((item) => item.trocado_por).length;
                        const adicionados = emprestimo.equipamentos.filter((item) => item.adicionado_em).length;

                        return (
                            <li key={emprestimo.id} className="cartao item-emprestimo">
                                <div className="item-info">
                                    <h2 className="item-titulo">{emprestimo.professor}</h2>
                                    <p className="item-meta">
                                        {contarEquipamentos(emprestimo.tipo_emprestimo, pendentes.length)}
                                        {" · "}emprestado em {formatarData(emprestimo.data_emprestimo)}
                                        {devolvidos > 0 && ` · ${devolvidos} já ${devolvidos === 1 ? "devolvido" : "devolvidos"}`}
                                        {trocas > 0 && ` · ${trocas} ${trocas === 1 ? "troca" : "trocas"}`}
                                        {adicionados > 0 &&
                                            ` · ${adicionados} ${adicionados === 1 ? "adicionado" : "adicionados"} depois`}
                                    </p>
                                    <ChipsEquipamentos tipo={emprestimo.tipo_emprestimo} equipamentos={pendentes} />
                                    {(devolvidos > 0 || trocas > 0 || adicionados > 0) && (
                                        <Link href={`/emprestimos/${emprestimo.id}`} className="item-link">
                                            Ver o que já aconteceu
                                        </Link>
                                    )}
                                </div>

                                <div className="item-acoes">
                                    <BotaoAdicionar emprestimo={emprestimo} />
                                    <BotaoTrocar emprestimo={emprestimo} />
                                    <BotaoDevolver emprestimo={emprestimo} />
                                </div>
                            </li>
                        );
                    })}
                </ul>
            )}
        </>
    );
}
