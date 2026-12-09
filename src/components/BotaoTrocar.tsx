"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeftRight, Check } from "lucide-react";
import Loading from "@/components/Loading";
import Modal from "@/components/Modal";
import Sucesso from "@/components/Sucesso";
import { contarEquipamentos, itensPendentes } from "@/lib/formatar";
import { NOMES_TIPO, type Emprestimo } from "@/lib/tipos";
import { useEquipamentosLivres } from "@/lib/useEquipamentosLivres";

type Props = {
    emprestimo: Emprestimo;
};

/** Um equipamento que volta e o que vai no lugar dele (null = ainda não escolhido). */
type Par = { sai: number; entra: number | null };

/**
 * Botão "Trocar" + modal: escolhe os equipamentos que voltam e, para cada
 * um, o que vai no lugar (na ordem em que forem marcados). Pode ser um que
 * já foi deste empréstimo e voltou, por exemplo para carregar a bateria.
 * As trocas ficam registradas no histórico do empréstimo.
 */
export default function BotaoTrocar({ emprestimo }: Props) {
    const router = useRouter();
    const pendentes = itensPendentes(emprestimo);
    const tipo = emprestimo.tipo_emprestimo;
    const nomes = NOMES_TIPO[tipo];

    const [aberto, setAberto] = useState(false);
    const [paresMarcados, setPares] = useState<Par[]>([]);
    const [enviando, setEnviando] = useState(false);
    const [erro, setErro] = useState("");
    const [sucesso, setSucesso] = useState<string | null>(null);
    const { livres, carregarLivres } = useEquipamentosLivres(tipo, setErro);

    // Se as listas forem atualizadas por trás (outra pessoa devolveu ou
    // emprestou algo), o que deixou de valer some da seleção sozinho.
    const pares = paresMarcados
        .filter((par) => pendentes.some((item) => item.id === par.sai))
        .map((par) => ({
            ...par,
            entra: par.entra !== null && livres?.some((item) => item.id === par.entra) ? par.entra : null,
        }));
    const completos = pares.length > 0 && pares.every((par) => par.entra !== null);
    const proximoSemPar = pares.find((par) => par.entra === null) ?? null;

    const numeroPendente = (id: number) => pendentes.find((item) => item.id === id)?.numero ?? "";
    const numeroLivre = (id: number) => livres?.find((item) => item.id === id)?.numero ?? "";

    /** Equipamentos que já foram deste empréstimo (para avisar na lista de livres). */
    const jaEsteveComEle = new Set(emprestimo.equipamentos.map((item) => item.id));

    function abrir() {
        setPares(pendentes.length === 1 ? [{ sai: pendentes[0].id, entra: null }] : []);
        setErro("");
        setAberto(true);
        carregarLivres();
    }

    function fechar() {
        setAberto(false);
        setErro("");
    }

    /** Marca/desmarca um que volta. Desmarcar libera o que ia no lugar dele. */
    function alternarSai(id: number) {
        setErro("");
        setPares(
            pares.some((par) => par.sai === id)
                ? pares.filter((par) => par.sai !== id)
                : [...pares, { sai: id, entra: null }]
        );
    }

    /** Marca um livre no lugar do próximo que ainda não tem par; ou desmarca. */
    function alternarEntra(id: number) {
        setErro("");
        if (pares.some((par) => par.entra === id)) {
            setPares(pares.map((par) => (par.entra === id ? { ...par, entra: null } : par)));
            return;
        }
        if (!proximoSemPar) return;
        setPares(pares.map((par) => (par === proximoSemPar ? { ...par, entra: id } : par)));
    }

    async function confirmar() {
        if (enviando) return;
        if (pares.length === 0) {
            setErro(`Escolha o ${nomes.singular.toLowerCase()} que vai voltar.`);
            return;
        }
        if (!completos) {
            setErro(`Escolha o ${nomes.singular.toLowerCase()} que vai no lugar de cada um que volta.`);
            return;
        }

        setEnviando(true);
        setErro("");

        const resumo = pares.map((par) => ({
            sai: numeroPendente(par.sai),
            entra: numeroLivre(par.entra as number),
        }));

        try {
            const response = await fetch(`/api/emprestimos/${emprestimo.id}/troca`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ tipo, trocas: pares }),
            });
            const dados = await response.json().catch(() => ({}));

            if (!response.ok) {
                setErro(dados.erro || "Não foi possível registrar a troca.");
                // Algo mudou (item já emprestado, devolvido...): atualiza as listas.
                if (response.status === 409) {
                    router.refresh();
                    carregarLivres();
                }
                return;
            }

            setAberto(false);
            setSucesso(
                resumo.length === 1
                    ? `${nomes.singular} ${resumo[0].sai} trocado pelo ${resumo[0].entra}`
                    : `${nomes.plural}: ${resumo.map((par) => `${par.sai} pelo ${par.entra}`).join(" · ")}`
            );
            setTimeout(() => router.push("/"), 1500);
        } catch {
            setErro("Sem conexão com o servidor. Tente de novo.");
        } finally {
            setEnviando(false);
        }
    }

    if (pendentes.length === 0) return null;

    const singular = nomes.singular.toLowerCase();
    const dicaEntra =
        pares.length === 0
            ? "Marque primeiro qual vai voltar."
            : proximoSemPar
              ? `Escolha o que vai no lugar do ${numeroPendente(proximoSemPar.sai)}.`
              : "Pronto. Para mudar, desmarque um.";

    let rotuloBotao = "Trocar";
    if (enviando) rotuloBotao = "Registrando…";
    else if (completos && pares.length === 1)
        rotuloBotao = `Trocar ${numeroPendente(pares[0].sai)} pelo ${numeroLivre(pares[0].entra as number)}`;
    else if (completos) rotuloBotao = `Trocar ${contarEquipamentos(tipo, pares.length)}`;

    return (
        <>
            <button type="button" className="botao botao-secundario" onClick={abrir}>
                <ArrowLeftRight size={18} aria-hidden="true" />
                Trocar
            </button>

            {aberto && (
                <Modal titulo={`Trocar ${nomes.plural.toLowerCase()}`} aoFechar={fechar} bloqueado={enviando}>
                    <p className="modal-texto">
                        Empréstimo de <strong>{emprestimo.professor}</strong>.
                    </p>

                    <fieldset className="modal-secao">
                        <legend className="modal-secao-titulo">Quais vão voltar?</legend>
                        <div className="grade-equipamentos">
                            {pendentes.map((item) => {
                                const par = pares.find((p) => p.sai === item.id);
                                return (
                                    <label key={item.item_id} className="equipamento">
                                        <input
                                            type="checkbox"
                                            checked={!!par}
                                            onChange={() => alternarSai(item.id)}
                                            disabled={enviando}
                                        />
                                        <span className="equipamento-check" aria-hidden="true">
                                            <Check size={14} strokeWidth={3} />
                                        </span>
                                        <span className="equipamento-numero">{item.numero}</span>
                                        <span className="equipamento-status">
                                            {!par
                                                ? "Com o professor"
                                                : par.entra !== null
                                                  ? `Volta · pelo ${numeroLivre(par.entra)}`
                                                  : "Volta"}
                                        </span>
                                    </label>
                                );
                            })}
                        </div>
                    </fieldset>

                    <fieldset className="modal-secao">
                        <legend className="modal-secao-titulo">Quais vão no lugar?</legend>
                        {livres === null ? (
                            <Loading mensagem={`Buscando ${nomes.plural.toLowerCase()} livres…`} />
                        ) : livres.length === 0 ? (
                            <p className="passo-dica">Nenhum {singular} livre agora para a troca.</p>
                        ) : (
                            <>
                                <p className="passo-dica troca-dica" aria-live="polite">
                                    {dicaEntra}
                                </p>
                                <div className="grade-equipamentos grade-troca-entra">
                                    {livres.map((item) => {
                                        const par = pares.find((p) => p.entra === item.id);
                                        let status = item.estado ?? "Livre";
                                        if (par) status = `No lugar do ${numeroPendente(par.sai)}`;
                                        else if (jaEsteveComEle.has(item.id)) status = "Já esteve com ele";

                                        return (
                                            <label key={item.id} className="equipamento">
                                                <input
                                                    type="checkbox"
                                                    checked={!!par}
                                                    onChange={() => alternarEntra(item.id)}
                                                    disabled={enviando || (!par && !proximoSemPar)}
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
                            </>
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
                            disabled={enviando || !completos}
                        >
                            {rotuloBotao}
                        </button>
                    </div>
                </Modal>
            )}

            {sucesso && (
                <Sucesso titulo="Troca registrada!">
                    <p className="modal-texto">{sucesso}</p>
                </Sucesso>
            )}
        </>
    );
}
