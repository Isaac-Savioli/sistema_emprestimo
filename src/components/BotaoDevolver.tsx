"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Undo2 } from "lucide-react";
import Modal from "@/components/Modal";
import Sucesso from "@/components/Sucesso";
import ChipsEquipamentos from "@/components/ChipsEquipamentos";
import { contarEquipamentos, itensPendentes } from "@/lib/formatar";
import { NOMES_TIPO, type Emprestimo } from "@/lib/tipos";

type Props = {
    emprestimo: Emprestimo;
};

/**
 * Botão "Devolver" + confirmação. Usado na lista e na página de detalhes.
 * Com mais de um item, dá para desmarcar os que ainda não voltaram
 * (devolução parcial): o empréstimo segue em andamento com o restante.
 */
export default function BotaoDevolver({ emprestimo }: Props) {
    const router = useRouter();
    const pendentes = itensPendentes(emprestimo);
    const tipo = emprestimo.tipo_emprestimo;

    const [aberto, setAberto] = useState(false);
    const [marcados, setMarcados] = useState<number[]>([]);
    const [enviando, setEnviando] = useState(false);
    const [erro, setErro] = useState("");
    const [sucesso, setSucesso] = useState<string | null>(null);

    // Se a lista for atualizada por trás (outra pessoa devolveu), some da seleção.
    const selecionados = marcados.filter((id) => pendentes.some((item) => item.id === id));
    const devolveTudo = selecionados.length === pendentes.length;

    function abrir() {
        setMarcados(pendentes.map((item) => item.id));
        setErro("");
        setAberto(true);
    }

    function fechar() {
        setAberto(false);
        setErro("");
    }

    function alternar(id: number) {
        setErro("");
        setMarcados((anteriores) =>
            anteriores.includes(id) ? anteriores.filter((item) => item !== id) : [...anteriores, id]
        );
    }

    async function confirmar() {
        if (enviando) return;
        if (selecionados.length === 0) {
            setErro(`Marque pelo menos um ${NOMES_TIPO[tipo].singular.toLowerCase()} que foi devolvido.`);
            return;
        }
        setEnviando(true);
        setErro("");

        try {
            // Manda sempre os ids: se alguém trocou um item enquanto o modal
            // estava aberto, o novo não é devolvido sem ninguém ter conferido.
            const response = await fetch(`/api/emprestimos/${emprestimo.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ equipamentos: selecionados }),
            });
            const dados = await response.json().catch(() => ({}));

            if (!response.ok) {
                setErro(dados.erro || "Não foi possível registrar a devolução.");
                // Se outra pessoa já devolveu, atualiza a lista por trás do aviso.
                if (response.status === 409) router.refresh();
                return;
            }

            setAberto(false);
            const restantes = pendentes.length - selecionados.length;
            // "" = devolução completa; texto = parcial, com o que ainda falta.
            setSucesso(
                devolveTudo
                    ? ""
                    : `Ainda ${restantes === 1 ? "falta" : "faltam"} ${contarEquipamentos(tipo, restantes)}.`
            );
            setTimeout(() => router.push("/"), 1500);
        } catch {
            setErro("Sem conexão com o servidor. Tente de novo.");
        } finally {
            setEnviando(false);
        }
    }

    if (pendentes.length === 0) return null;

    const rotulo = enviando
        ? "Registrando…"
        : devolveTudo
          ? pendentes.length === 1
              ? "Sim, foi devolvido"
              : "Sim, foi tudo devolvido"
          : `Devolver ${contarEquipamentos(tipo, selecionados.length)}`;

    return (
        <>
            <button type="button" className="botao botao-primario" onClick={abrir}>
                <Undo2 size={18} aria-hidden="true" />
                Devolver
            </button>

            {aberto && (
                <Modal titulo="Confirmar devolução" aoFechar={fechar} bloqueado={enviando}>
                    {pendentes.length === 1 ? (
                        <>
                            <p className="modal-texto">
                                Confira se <strong>{emprestimo.professor}</strong> entregou:
                            </p>
                            <ChipsEquipamentos tipo={tipo} equipamentos={pendentes} />
                        </>
                    ) : (
                        <fieldset>
                            <legend className="modal-texto">
                                Desmarque o que <strong>{emprestimo.professor}</strong> ainda não entregou:
                            </legend>
                            <div className="grade-equipamentos">
                                {pendentes.map((item) => {
                                    const marcado = selecionados.includes(item.id);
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
                                            <span className="equipamento-status">
                                                {marcado ? "Devolvido" : "Fica com o professor"}
                                            </span>
                                        </label>
                                    );
                                })}
                            </div>
                        </fieldset>
                    )}

                    {!devolveTudo && selecionados.length > 0 && (
                        <p className="aviso aviso-alerta">
                            O empréstimo continua em andamento com{" "}
                            {contarEquipamentos(tipo, pendentes.length - selecionados.length)}.
                        </p>
                    )}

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
                            autoFocus
                        >
                            {rotulo}
                        </button>
                    </div>
                </Modal>
            )}

            {sucesso !== null && (
                <Sucesso titulo={sucesso ? "Devolução parcial registrada!" : "Devolução registrada!"}>
                    {sucesso && <p className="modal-texto">{sucesso}</p>}
                </Sucesso>
            )}
        </>
    );
}
