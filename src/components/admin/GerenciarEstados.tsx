"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Ban, Info, Pencil, Plus, Trash2 } from "lucide-react";
import Modal from "@/components/Modal";
import FormEstado, { type DadosFormEstado } from "@/components/admin/FormEstado";
import SeloEstado from "@/components/admin/SeloEstado";
import { requisicao } from "@/components/admin/requisicao";
import type { EstadoEquipamento } from "@/lib/tipos";

type Props = {
    estados: EstadoEquipamento[];
};

function equipamentos(total: number) {
    return total === 1 ? "1 equipamento" : `${total} equipamentos`;
}

export default function GerenciarEstados({ estados }: Props) {
    const router = useRouter();
    // "novo" = criando; um estado = editando; null = fechado
    const [editando, setEditando] = useState<EstadoEquipamento | "novo" | null>(null);
    const [salvando, setSalvando] = useState(false);
    const [excluindo, setExcluindo] = useState<EstadoEquipamento | null>(null);
    const [enviandoExclusao, setEnviandoExclusao] = useState(false);
    const [erroExclusao, setErroExclusao] = useState("");
    const [aviso, setAviso] = useState("");

    async function salvar(dados: DadosFormEstado) {
        const novo = editando === "novo";
        const problema = novo
            ? await requisicao("/api/admin/estados", "POST", dados)
            : await requisicao(`/api/admin/estados/${(editando as EstadoEquipamento).id}`, "PATCH", dados);

        if (!problema) {
            setEditando(null);
            setAviso(novo ? `Estado "${dados.nome}" criado.` : `Estado "${dados.nome}" atualizado.`);
            router.refresh();
        }
        return problema;
    }

    async function excluir() {
        if (!excluindo || enviandoExclusao) return;
        setEnviandoExclusao(true);
        setErroExclusao("");

        const problema = await requisicao(`/api/admin/estados/${excluindo.id}`, "DELETE");
        setEnviandoExclusao(false);

        if (problema) {
            setErroExclusao(problema);
            return;
        }
        setAviso(`Estado "${excluindo.nome}" excluído.`);
        setExcluindo(null);
        router.refresh();
    }

    return (
        <main className="pagina">
            <Link href="/admin" className="voltar">
                <ArrowLeft size={18} aria-hidden="true" />
                Painel administrativo
            </Link>

            <header className="pagina-topo pagina-topo-linha">
                <div>
                    <h1>Estados dos equipamentos</h1>
                    <p>Marque equipamentos em manutenção, reservados para uma equipe e outras situações.</p>
                </div>
                <button
                    type="button"
                    className="botao botao-primario"
                    onClick={() => {
                        setAviso("");
                        setEditando("novo");
                    }}
                >
                    <Plus size={18} aria-hidden="true" />
                    Novo estado
                </button>
            </header>

            {aviso && (
                <p className="aviso aviso-sucesso" role="status">
                    {aviso}
                </p>
            )}

            {estados.length === 0 ? (
                <div className="vazio">
                    <h2>Nenhum estado criado</h2>
                    <p>Crie um estado como &quot;Em manutenção&quot; para começar.</p>
                </div>
            ) : (
                <ul className="lista">
                    {estados.map((estado) => (
                        <li key={estado.id} className="cartao item-emprestimo">
                            <div className="item-info">
                                <div className="item-cabecalho">
                                    <SeloEstado nome={estado.nome} cor={estado.cor} />
                                    <span className="item-regra">
                                        {estado.bloqueia_emprestimo ? (
                                            <>
                                                <Ban size={14} aria-hidden="true" /> Bloqueia empréstimo
                                            </>
                                        ) : (
                                            <>
                                                <Info size={14} aria-hidden="true" /> Apenas aviso
                                            </>
                                        )}
                                    </span>
                                </div>
                                {estado.descricao && <p className="item-descricao">{estado.descricao}</p>}
                                <p className="item-meta">{equipamentos(estado.total)} neste estado</p>
                            </div>

                            <div className="item-acoes">
                                <button
                                    type="button"
                                    className="botao botao-secundario"
                                    onClick={() => {
                                        setAviso("");
                                        setEditando(estado);
                                    }}
                                >
                                    <Pencil size={16} aria-hidden="true" />
                                    Editar
                                </button>
                                <button
                                    type="button"
                                    className="botao botao-fantasma-perigo"
                                    onClick={() => {
                                        setAviso("");
                                        setErroExclusao("");
                                        setExcluindo(estado);
                                    }}
                                >
                                    <Trash2 size={16} aria-hidden="true" />
                                    Excluir
                                </button>
                            </div>
                        </li>
                    ))}
                </ul>
            )}

            {editando && (
                <Modal
                    titulo={editando === "novo" ? "Novo estado" : "Editar estado"}
                    aoFechar={() => setEditando(null)}
                    bloqueado={salvando}
                >
                    <FormEstado
                        inicial={editando === "novo" ? undefined : editando}
                        rotuloSalvar={editando === "novo" ? "Criar estado" : "Salvar"}
                        aoSalvar={salvar}
                        aoCancelar={() => setEditando(null)}
                        aoMudarEnvio={setSalvando}
                    />
                </Modal>
            )}

            {excluindo && (
                <Modal titulo="Excluir estado?" aoFechar={() => setExcluindo(null)} bloqueado={enviandoExclusao}>
                    <p className="modal-texto">
                        <SeloEstado nome={excluindo.nome} cor={excluindo.cor} />
                    </p>
                    <p className="aviso aviso-alerta">
                        {excluindo.total > 0
                            ? `${equipamentos(excluindo.total)} ${excluindo.total === 1 ? "vai ficar" : "vão ficar"} sem estado e ${excluindo.total === 1 ? "volta" : "voltam"} a poder ser ${excluindo.total === 1 ? "emprestado" : "emprestados"}.`
                            : "Nenhum equipamento está neste estado."}
                    </p>

                    {erroExclusao && (
                        <p className="aviso aviso-erro" role="alert">
                            {erroExclusao}
                        </p>
                    )}

                    <div className="modal-acoes">
                        <button
                            type="button"
                            className="botao botao-secundario"
                            onClick={() => setExcluindo(null)}
                            disabled={enviandoExclusao}
                        >
                            Cancelar
                        </button>
                        <button
                            type="button"
                            className="botao botao-perigo"
                            onClick={excluir}
                            disabled={enviandoExclusao}
                        >
                            {enviandoExclusao ? "Excluindo…" : "Excluir"}
                        </button>
                    </div>
                </Modal>
            )}
        </main>
    );
}
