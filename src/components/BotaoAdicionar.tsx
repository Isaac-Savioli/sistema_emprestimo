"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Plus } from "lucide-react";
import Loading from "@/components/Loading";
import Modal from "@/components/Modal";
import Sucesso from "@/components/Sucesso";
import { contarEquipamentos, itensPendentes } from "@/lib/formatar";
import { NOMES_TIPO, type Emprestimo } from "@/lib/tipos";
import { useEquipamentosLivres } from "@/lib/useEquipamentosLivres";

type Props = {
    emprestimo: Emprestimo;
};

/**
 * Botão "Adicionar" + modal: leva mais equipamentos num empréstimo que
 * ainda está em andamento. Cada um fica registrado com a hora em que entrou.
 */
export default function BotaoAdicionar({ emprestimo }: Props) {
    const router = useRouter();
    const pendentes = itensPendentes(emprestimo);
    const tipo = emprestimo.tipo_emprestimo;
    const nomes = NOMES_TIPO[tipo];

    const [aberto, setAberto] = useState(false);
    const [marcados, setMarcados] = useState<number[]>([]);
    const [enviando, setEnviando] = useState(false);
    const [erro, setErro] = useState("");
    const [sucesso, setSucesso] = useState<{ titulo: string; texto: string } | null>(null);
    const { livres, carregarLivres } = useEquipamentosLivres(tipo, setErro);

    // Se a lista for atualizada (alguém emprestou um deles), some da seleção.
    const selecionados = marcados.filter((id) => livres?.some((item) => item.id === id));

    /** Equipamentos que já foram deste empréstimo (ex.: devolvido para carregar). */
    const jaEsteveComEle = new Set(emprestimo.equipamentos.map((item) => item.id));

    function abrir() {
        setMarcados([]);
        setErro("");
        setAberto(true);
        carregarLivres();
    }

    function fechar() {
        setAberto(false);
        setErro("");
    }

    function alternar(id: number) {
        setErro("");
        setMarcados(selecionados.includes(id) ? selecionados.filter((item) => item !== id) : [...selecionados, id]);
    }

    async function confirmar() {
        if (enviando) return;
        if (selecionados.length === 0) {
            setErro(`Escolha pelo menos um ${nomes.singular.toLowerCase()}.`);
            return;
        }

        setEnviando(true);
        setErro("");

        const numeros = (livres ?? [])
            .filter((item) => selecionados.includes(item.id))
            .map((item) => item.numero);

        try {
            const response = await fetch(`/api/emprestimos/${emprestimo.id}/adicionar`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ tipo, equipamentos: selecionados }),
            });
            const dados = await response.json().catch(() => ({}));

            if (!response.ok) {
                setErro(dados.erro || "Não foi possível adicionar.");
                // Algo mudou (item emprestado por outra pessoa, empréstimo encerrado...).
                if (response.status === 409) {
                    router.refresh();
                    carregarLivres();
                }
                return;
            }

            setAberto(false);
            setSucesso(
                numeros.length === 1
                    ? {
                          titulo: `${nomes.singular} adicionado!`,
                          texto: `${nomes.singular} ${numeros[0]} foi junto no empréstimo de ${emprestimo.professor}.`,
                      }
                    : {
                          titulo: `${nomes.plural} adicionados!`,
                          texto: `${nomes.plural} ${numeros.join(", ")} foram junto no empréstimo de ${emprestimo.professor}.`,
                      }
            );
            setTimeout(() => router.push("/"), 1500);
        } catch {
            setErro("Sem conexão com o servidor. Tente de novo.");
        } finally {
            setEnviando(false);
        }
    }

    if (pendentes.length === 0) return null;

    return (
        <>
            <button type="button" className="botao botao-secundario" onClick={abrir}>
                <Plus size={18} aria-hidden="true" />
                Adicionar
            </button>

            {aberto && (
                <Modal
                    titulo={`Adicionar ${nomes.plural.toLowerCase()}`}
                    aoFechar={fechar}
                    bloqueado={enviando}
                >
                    <p className="modal-texto">
                        Empréstimo de <strong>{emprestimo.professor}</strong>, que já está com{" "}
                        {contarEquipamentos(tipo, pendentes.length)}.
                    </p>

                    <fieldset className="modal-secao">
                        <legend className="modal-secao-titulo">Quais vão junto?</legend>
                        {livres === null ? (
                            <Loading mensagem={`Buscando ${nomes.plural.toLowerCase()} livres…`} />
                        ) : livres.length === 0 ? (
                            <p className="passo-dica">Nenhum {nomes.singular.toLowerCase()} livre agora.</p>
                        ) : (
                            <div className="grade-equipamentos">
                                {livres.map((item) => {
                                    const marcado = selecionados.includes(item.id);
                                    let status = item.estado ?? "Livre";
                                    if (marcado) status = "Vai junto";
                                    else if (jaEsteveComEle.has(item.id)) status = "Já esteve com ele";

                                    return (
                                        <label key={item.id} className="equipamento">
                                            <input
                                                type="checkbox"
                                                checked={marcado}
                                                onChange={() => alternar(item.id)}
                                                disabled={enviando}
                                            />
                                            <span className="equipamento-check" aria-hidden="true">
                                                <Check size={14} strokeWidth={3} />
                                            </span>
                                            <span className="equipamento-numero">{item.numero}</span>
                                            <span className="equipamento-status">{status}</span>
                                        </label>
                                    );
                                })}
                            </div>
                        )}
                    </fieldset>

                    {erro && (
                        <p className="aviso aviso-erro" role="alert">
                            {erro}
                        </p>
                    )}

                    <div className="modal-acoes">
                        <button
                            type="button"
                            className="botao botao-secundario"
                            onClick={fechar}
                            disabled={enviando}
                        >
                            Cancelar
                        </button>
                        <button
                            type="button"
                            className="botao botao-primario"
                            onClick={confirmar}
                            disabled={enviando || selecionados.length === 0}
                        >
                            {enviando
                                ? "Registrando…"
                                : selecionados.length > 0
                                  ? `Adicionar ${contarEquipamentos(tipo, selecionados.length)}`
                                  : "Adicionar"}
                        </button>
                    </div>
                </Modal>
            )}

            {sucesso && (
                <Sucesso titulo={sucesso.titulo}>
                    <p className="modal-texto">{sucesso.texto}</p>
                </Sucesso>
            )}
        </>
    );
}
