"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Undo2 } from "lucide-react";
import Modal from "@/components/Modal";
import Sucesso from "@/components/Sucesso";
import ChipsEquipamentos from "@/components/ChipsEquipamentos";
import type { Emprestimo } from "@/lib/tipos";

type Props = {
    emprestimo: Emprestimo;
};

/** Botão "Devolver" + confirmação. Usado na lista e na página de detalhes. */
export default function BotaoDevolver({ emprestimo }: Props) {
    const router = useRouter();
    const [aberto, setAberto] = useState(false);
    const [enviando, setEnviando] = useState(false);
    const [erro, setErro] = useState("");
    const [sucesso, setSucesso] = useState(false);

    function fechar() {
        setAberto(false);
        setErro("");
    }

    async function confirmar() {
        if (enviando) return;
        setEnviando(true);
        setErro("");

        try {
            const response = await fetch(`/api/emprestimos/${emprestimo.id}`, { method: "PATCH" });
            const dados = await response.json().catch(() => ({}));

            if (!response.ok) {
                setErro(dados.erro || "Não foi possível registrar a devolução.");
                // Se outra pessoa já devolveu, atualiza a lista por trás do aviso.
                if (response.status === 409) router.refresh();
                return;
            }

            setAberto(false);
            setSucesso(true);
            setTimeout(() => router.push("/"), 1500);
        } catch {
            setErro("Sem conexão com o servidor. Tente de novo.");
        } finally {
            setEnviando(false);
        }
    }

    return (
        <>
            <button type="button" className="botao botao-primario" onClick={() => setAberto(true)}>
                <Undo2 size={18} aria-hidden="true" />
                Devolver
            </button>

            {aberto && (
                <Modal titulo="Confirmar devolução" aoFechar={fechar} bloqueado={enviando}>
                    <p className="modal-texto">
                        Confira se <strong>{emprestimo.professor}</strong> entregou todos os itens:
                    </p>

                    <ChipsEquipamentos
                        tipo={emprestimo.tipo_emprestimo}
                        equipamentos={emprestimo.equipamentos}
                    />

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
                            disabled={enviando}
                            autoFocus
                        >
                            {enviando ? "Registrando…" : "Sim, foi tudo devolvido"}
                        </button>
                    </div>
                </Modal>
            )}

            {sucesso && <Sucesso titulo="Devolução registrada!" />}
        </>
    );
}
