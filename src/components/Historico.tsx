"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowLeftRight, Download, Plus, Search, Trash2 } from "lucide-react";
import Modal from "@/components/Modal";
import ChipsEquipamentos from "@/components/ChipsEquipamentos";
import { alteracoesDoEmprestimo, filtrarEmprestimos, formatarData, formatarDataHora } from "@/lib/formatar";
import { NOMES_TIPO, type Emprestimo } from "@/lib/tipos";

const POR_PAGINA = 30;

/** De quanto em quanto tempo a página confere se o histórico mudou. */
const INTERVALO_VERIFICACAO_MS = 10_000;

type Filtro = "todos" | "com-alteracoes";

type Props = {
    emprestimosIniciais: Emprestimo[];
    /** Versão do histórico (ver versaoHistorico) de quando a lista foi gerada. */
    versaoInicial: string;
};

export default function Historico({ emprestimosIniciais, versaoInicial }: Props) {
    const [emprestimos, setEmprestimos] = useState(emprestimosIniciais);
    const versaoAtual = useRef(versaoInicial);
    const [busca, setBusca] = useState("");
    const [limite, setLimite] = useState(POR_PAGINA);
    const [filtro, setFiltro] = useState<Filtro>("todos");

    const [selecionado, setSelecionado] = useState<Emprestimo | null>(null);
    const [senha, setSenha] = useState("");
    const [excluindo, setExcluindo] = useState(false);
    const [erroExclusao, setErroExclusao] = useState("");
    const [aviso, setAviso] = useState("");

    const comAlteracoes = emprestimos.filter((emprestimo) => alteracoesDoEmprestimo(emprestimo).length > 0);
    const filtrados = filtrarEmprestimos(filtro === "com-alteracoes" ? comAlteracoes : emprestimos, busca);
    const visiveis = filtrados.slice(0, limite);

    // Mantém o histórico em dia sozinho: a cada poucos segundos (e ao voltar
    // para a aba) pergunta a versão, que é barata; só baixa a lista inteira
    // quando algo mudou (empréstimo novo, devolução, troca, adição, exclusão).
    // Busca e "mostrar mais" continuam como estavam.
    useEffect(() => {
        let desmontado = false;
        let verificando = false;

        async function verificar() {
            if (verificando || document.visibilityState !== "visible") return;
            verificando = true;
            try {
                const resposta = await fetch("/api/historico/versao", { cache: "no-store" });
                if (!resposta.ok) return;
                const { versao } = (await resposta.json()) as { versao?: string };
                if (!versao || versao === versaoAtual.current) return;

                const lista = await fetch("/api/historico", { cache: "no-store" });
                if (!lista.ok) return;
                const dados: unknown = await lista.json();
                if (desmontado || !Array.isArray(dados)) return;

                versaoAtual.current = versao;
                setEmprestimos(dados as Emprestimo[]);
            } catch {
                // Sem conexão agora: tenta de novo na próxima verificação.
            } finally {
                verificando = false;
            }
        }

        function aoVoltarParaAba() {
            if (document.visibilityState === "visible") verificar();
        }

        const intervalo = setInterval(verificar, INTERVALO_VERIFICACAO_MS);
        document.addEventListener("visibilitychange", aoVoltarParaAba);
        window.addEventListener("focus", aoVoltarParaAba);
        return () => {
            desmontado = true;
            clearInterval(intervalo);
            document.removeEventListener("visibilitychange", aoVoltarParaAba);
            window.removeEventListener("focus", aoVoltarParaAba);
        };
    }, []);

    function abrirExclusao(emprestimo: Emprestimo) {
        setSelecionado(emprestimo);
        setSenha("");
        setErroExclusao("");
        setAviso("");
    }

    function fecharExclusao() {
        setSelecionado(null);
        setSenha("");
        setErroExclusao("");
    }

    async function excluir() {
        if (!selecionado || !senha || excluindo) return;

        setExcluindo(true);
        setErroExclusao("");

        try {
            const response = await fetch(`/api/historico/${selecionado.id}`, {
                method: "DELETE",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ senha }),
            });
            const dados = await response.json().catch(() => ({}));

            if (!response.ok) {
                setErroExclusao(dados.erro || "Não foi possível excluir o empréstimo.");
                return;
            }

            setEmprestimos((anteriores) => anteriores.filter((item) => item.id !== selecionado.id));
            setAviso(`Empréstimo de ${selecionado.professor} excluído.`);
            fecharExclusao();
        } catch {
            setErroExclusao("Sem conexão com o servidor. Tente de novo.");
        } finally {
            setExcluindo(false);
        }
    }

    return (
        <main className="pagina">
            <Link href="/admin" className="voltar">
                <ArrowLeft size={18} aria-hidden="true" />
                Painel administrativo
            </Link>

            <header className="pagina-topo pagina-topo-linha">
                <div>
                    <h1>Histórico</h1>
                    <p>{emprestimos.length} empréstimos registrados. A lista se atualiza sozinha.</p>
                </div>
                {/* Rota de API (download), não é página: <a> é o correto aqui. */}
                <a href="/api/historico/exportar" className="botao botao-secundario" download>
                    <Download size={18} aria-hidden="true" />
                    Exportar planilha
                </a>
            </header>

            {aviso && (
                <p className="aviso aviso-sucesso" role="status">
                    {aviso}
                </p>
            )}

            <div className="segmentado segmentado-topo" role="radiogroup" aria-label="Filtrar empréstimos">
                {(
                    [
                        ["todos", "Todos"],
                        ["com-alteracoes", `Com alterações (${comAlteracoes.length})`],
                    ] as const
                ).map(([valor, rotulo]) => (
                    <label key={valor} className="segmento">
                        <input
                            type="radio"
                            name="filtro-historico"
                            value={valor}
                            checked={filtro === valor}
                            onChange={() => {
                                setFiltro(valor);
                                setLimite(POR_PAGINA);
                            }}
                        />
                        {valor === "com-alteracoes" && <ArrowLeftRight size={18} aria-hidden="true" />}
                        {rotulo}
                    </label>
                ))}
            </div>

            <div className="busca">
                <Search size={18} aria-hidden="true" />
                <input
                    type="search"
                    placeholder="Buscar pelo nome do professor ou número"
                    aria-label="Buscar no histórico"
                    value={busca}
                    onChange={(event) => {
                        setBusca(event.target.value);
                        setLimite(POR_PAGINA);
                    }}
                />
            </div>

            {filtrados.length === 0 ? (
                <div className="vazio">
                    <h2>Nenhum empréstimo encontrado</h2>
                    <p>
                        {busca
                            ? "Confira o texto da busca."
                            : filtro === "com-alteracoes"
                              ? "Nenhum empréstimo teve trocas ou equipamentos adicionados ainda."
                              : "Ainda não existem registros."}
                    </p>
                </div>
            ) : (
                <ul className="lista">
                    {visiveis.map((emprestimo) => {
                        const alteracoes = alteracoesDoEmprestimo(emprestimo);
                        const trocas = alteracoes.filter((alteracao) => alteracao.tipo === "troca").length;
                        const adicoes = alteracoes.length - trocas;
                        const nome = NOMES_TIPO[emprestimo.tipo_emprestimo].singular;
                        return (
                            <li key={emprestimo.id} className="cartao item-emprestimo">
                                <div className="item-info">
                                    <div className="item-cabecalho">
                                        <h2 className="item-titulo">{emprestimo.professor}</h2>
                                        <span className={`selo ${emprestimo.devolvido ? "selo-devolvido" : "selo-ativo"}`}>
                                            {emprestimo.devolvido ? "Devolvido" : "Em andamento"}
                                        </span>
                                        {trocas > 0 && (
                                            <span className="selo selo-troca">
                                                {trocas === 1 ? "1 troca" : `${trocas} trocas`}
                                            </span>
                                        )}
                                        {adicoes > 0 && (
                                            <span className="selo selo-troca">
                                                {adicoes === 1 ? "1 adicionado" : `${adicoes} adicionados`}
                                            </span>
                                        )}
                                    </div>
                                    <p className="item-meta">
                                        #{emprestimo.id} · emprestado em {formatarData(emprestimo.data_emprestimo)}
                                        {emprestimo.devolvido_em &&
                                            ` · devolvido em ${formatarDataHora(emprestimo.devolvido_em)}`}
                                    </p>
                                    <ChipsEquipamentos
                                        tipo={emprestimo.tipo_emprestimo}
                                        equipamentos={emprestimo.equipamentos}
                                    />
                                    {alteracoes.length > 0 && (
                                        <ol className="trocas" aria-label="Trocas e equipamentos adicionados">
                                            {alteracoes.map((alteracao) => (
                                                <li key={`${alteracao.tipo}-${alteracao.item_id}`} className="troca">
                                                    {alteracao.tipo === "troca" ? (
                                                        <>
                                                            <ArrowLeftRight size={14} aria-hidden="true" />
                                                            <span className="troca-par">
                                                                {nome} {alteracao.de} → {alteracao.para}
                                                            </span>
                                                        </>
                                                    ) : (
                                                        <>
                                                            <Plus size={14} aria-hidden="true" />
                                                            <span className="troca-par">
                                                                {nome} {alteracao.numero} adicionado
                                                            </span>
                                                        </>
                                                    )}
                                                    <time className="troca-quando" dateTime={alteracao.em}>
                                                        {formatarDataHora(alteracao.em)}
                                                    </time>
                                                </li>
                                            ))}
                                        </ol>
                                    )}
                                </div>

                                <div className="item-acoes">
                                    <Link href={`/emprestimos/${emprestimo.id}`} className="botao botao-secundario">
                                        Detalhes
                                    </Link>
                                    <button
                                        type="button"
                                        className="botao botao-fantasma-perigo"
                                        onClick={() => abrirExclusao(emprestimo)}
                                    >
                                        <Trash2 size={16} aria-hidden="true" />
                                        Excluir
                                    </button>
                                </div>
                            </li>
                        );
                    })}
                </ul>
            )}

            {filtrados.length > limite && (
                <button
                    type="button"
                    className="botao botao-secundario mostrar-mais"
                    onClick={() => setLimite((atual) => atual + POR_PAGINA)}
                >
                    Mostrar mais ({filtrados.length - limite} restantes)
                </button>
            )}

            {selecionado && (
                <Modal titulo="Excluir empréstimo?" aoFechar={fecharExclusao} bloqueado={excluindo}>
                    <p className="modal-texto">
                        <strong>{selecionado.professor}</strong> · {formatarData(selecionado.data_emprestimo)}
                    </p>
                    <ChipsEquipamentos tipo={selecionado.tipo_emprestimo} equipamentos={selecionado.equipamentos} />

                    <p className="aviso aviso-alerta">
                        Esta ação é permanente e apaga o registro do histórico.
                    </p>

                    <form
                        onSubmit={(event) => {
                            event.preventDefault();
                            excluir();
                        }}
                    >
                        <div className="campo">
                            <label htmlFor="senha-exclusao">Senha administrativa</label>
                            <input
                                id="senha-exclusao"
                                type="password"
                                autoComplete="current-password"
                                value={senha}
                                onChange={(event) => {
                                    setSenha(event.target.value);
                                    setErroExclusao("");
                                }}
                                disabled={excluindo}
                                autoFocus
                            />
                        </div>

                        {erroExclusao && (
                            <p className="aviso aviso-erro" role="alert">
                                {erroExclusao}
                            </p>
                        )}

                        <div className="modal-acoes">
                            <button
                                type="button"
                                className="botao botao-secundario"
                                onClick={fecharExclusao}
                                disabled={excluindo}
                            >
                                Cancelar
                            </button>
                            <button
                                type="submit"
                                className="botao botao-perigo"
                                disabled={excluindo || !senha}
                            >
                                {excluindo ? "Excluindo…" : "Excluir"}
                            </button>
                        </div>
                    </form>
                </Modal>
            )}
        </main>
    );
}
