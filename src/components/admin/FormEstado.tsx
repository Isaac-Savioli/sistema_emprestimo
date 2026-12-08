"use client";

import { useState, type FormEvent } from "react";
import { CORES_ESTADO, NOMES_COR, type CorEstado, type EstadoEquipamento } from "@/lib/tipos";

export type DadosFormEstado = {
    nome: string;
    descricao: string;
    cor: CorEstado;
    bloqueia_emprestimo: boolean;
};

type Props = {
    inicial?: EstadoEquipamento;
    rotuloSalvar: string;
    /** Devolve a mensagem de erro do servidor, ou null se salvou. */
    aoSalvar: (dados: DadosFormEstado) => Promise<string | null>;
    aoCancelar: () => void;
    aoMudarEnvio: (enviando: boolean) => void;
};

// Mesmas regras do servidor (src/lib/admin.ts); lá é que valem de verdade.
const NOME_VALIDO = /^[\p{L}\p{N} .,'()/-]{2,40}$/u;
const DESCRICAO_VALIDA = /^[\p{L}\p{N} .,'()/:!?%-]{0,200}$/u;

export default function FormEstado({ inicial, rotuloSalvar, aoSalvar, aoCancelar, aoMudarEnvio }: Props) {
    const [nome, setNome] = useState(inicial?.nome ?? "");
    const [descricao, setDescricao] = useState(inicial?.descricao ?? "");
    const [cor, setCor] = useState<CorEstado>(inicial?.cor ?? "laranja");
    const [bloqueia, setBloqueia] = useState(inicial?.bloqueia_emprestimo ?? true);
    const [erro, setErro] = useState<{ campo?: "nome" | "descricao"; mensagem: string } | null>(null);
    const [enviando, setEnviando] = useState(false);

    async function enviar(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (enviando) return;

        const nomeLimpo = nome.trim().replace(/\s+/g, " ");
        const descricaoLimpa = descricao.trim().replace(/\s+/g, " ");

        if (!NOME_VALIDO.test(nomeLimpo)) {
            setErro({
                campo: "nome",
                mensagem: "O nome deve ter de 2 a 40 caracteres: letras, números, espaço e pontuação simples (sem < > \" ; =).",
            });
            document.getElementById("estado-nome")?.focus();
            return;
        }
        if (!DESCRICAO_VALIDA.test(descricaoLimpa)) {
            setErro({
                campo: "descricao",
                mensagem: "A descrição aceita até 200 caracteres: letras, números e pontuação simples (sem < > \" ; =).",
            });
            document.getElementById("estado-descricao")?.focus();
            return;
        }

        setEnviando(true);
        aoMudarEnvio(true);
        setErro(null);
        const problema = await aoSalvar({
            nome: nomeLimpo,
            descricao: descricaoLimpa,
            cor,
            bloqueia_emprestimo: bloqueia,
        });
        setEnviando(false);
        aoMudarEnvio(false);
        if (problema) setErro({ mensagem: problema });
    }

    return (
        <form onSubmit={enviar} noValidate>
            <div className="campo">
                <label htmlFor="estado-nome">Nome do estado</label>
                <input
                    id="estado-nome"
                    type="text"
                    placeholder="Ex.: Em manutenção"
                    maxLength={40}
                    autoComplete="off"
                    value={nome}
                    onChange={(event) => {
                        setNome(event.target.value);
                        setErro(null);
                    }}
                    aria-invalid={erro?.campo === "nome"}
                    autoFocus
                />
            </div>

            <div className="campo">
                <label htmlFor="estado-descricao">
                    Descrição <span className="texto-suave">(opcional)</span>
                </label>
                <input
                    id="estado-descricao"
                    type="text"
                    placeholder="Ex.: Tela quebrada, aguardando conserto"
                    maxLength={200}
                    autoComplete="off"
                    value={descricao}
                    onChange={(event) => {
                        setDescricao(event.target.value);
                        setErro(null);
                    }}
                    aria-invalid={erro?.campo === "descricao"}
                />
            </div>

            <fieldset className="campo campo-cores">
                <legend>Cor da etiqueta</legend>
                <div className="cores">
                    {CORES_ESTADO.map((opcao) => (
                        <label key={opcao} className={`cor-opcao cor-${opcao}`} title={NOMES_COR[opcao]}>
                            <input
                                type="radio"
                                name="cor"
                                value={opcao}
                                checked={cor === opcao}
                                onChange={() => setCor(opcao)}
                                aria-label={NOMES_COR[opcao]}
                            />
                            <span className="ponto-cor" aria-hidden="true" />
                        </label>
                    ))}
                </div>
            </fieldset>

            <label className="interruptor">
                <input type="checkbox" checked={bloqueia} onChange={(event) => setBloqueia(event.target.checked)} />
                <span className="interruptor-texto">
                    <strong>Bloquear empréstimo</strong>
                    <span className="texto-suave">
                        {bloqueia
                            ? "Equipamentos neste estado não aparecem como livres na tela de empréstimo."
                            : "O estado aparece só como aviso; o equipamento continua podendo ser emprestado."}
                    </span>
                </span>
            </label>

            {erro && (
                <p className="aviso aviso-erro" role="alert">
                    {erro.mensagem}
                </p>
            )}

            <div className="modal-acoes">
                <button type="button" className="botao botao-secundario" onClick={aoCancelar} disabled={enviando}>
                    Cancelar
                </button>
                <button type="submit" className="botao botao-primario" disabled={enviando}>
                    {enviando ? "Salvando…" : rotuloSalvar}
                </button>
            </div>
        </form>
    );
}
