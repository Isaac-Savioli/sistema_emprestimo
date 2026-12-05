"use client";

import { useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import BotaoDevolver from "@/components/BotaoDevolver";
import ChipsEquipamentos from "@/components/ChipsEquipamentos";
import { contarEquipamentos, filtrarEmprestimos, formatarData } from "@/lib/formatar";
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
                    {visiveis.map((emprestimo) => (
                        <li key={emprestimo.id} className="cartao item-emprestimo">
                            <div className="item-info">
                                <h2 className="item-titulo">{emprestimo.professor}</h2>
                                <p className="item-meta">
                                    {contarEquipamentos(emprestimo.tipo_emprestimo, emprestimo.equipamentos.length)}
                                    {" · "}emprestado em {formatarData(emprestimo.data_emprestimo)}
                                </p>
                                <ChipsEquipamentos
                                    tipo={emprestimo.tipo_emprestimo}
                                    equipamentos={emprestimo.equipamentos}
                                />
                            </div>

                            <div className="item-acoes">
                                <BotaoDevolver emprestimo={emprestimo} />
                            </div>
                        </li>
                    ))}
                </ul>
            )}
        </>
    );
}
