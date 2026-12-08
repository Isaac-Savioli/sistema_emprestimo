"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Download, Search, Trash2 } from "lucide-react";
import Modal from "@/components/Modal";
import ChipsEquipamentos from "@/components/ChipsEquipamentos";
import { filtrarEmprestimos, formatarData, formatarDataHora } from "@/lib/formatar";
import type { Emprestimo } from "@/lib/tipos";

const POR_PAGINA = 30;

type Props = {
    emprestimosIniciais: Emprestimo[];
};

export default function Historico({ emprestimosIniciais }: Props) {
    const [emprestimos, setEmprestimos] = useState(emprestimosIniciais);
    const [busca, setBusca] = useState("");
    const [limite, setLimite] = useState(POR_PAGINA);

    const [selecionado, setSelecionado] = useState<Emprestimo | null>(null);
    const [senha, setSenha] = useState("");
    const [excluindo, setExcluindo] = useState(false);
    const [erroExclusao, setErroExclusao] = useState("");
    const [aviso, setAviso] = useState("");

    const filtrados = filtrarEmprestimos(emprestimos, busca);
    const visiveis = filtrados.slice(0, limite);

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
                    <p>{emprestimos.length} empréstimos registrados.</p>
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
                    <p>{busca ? "Confira o texto da busca." : "Ainda não existem registros."}</p>
                </div>
            ) : (
                <ul className="lista">
                    {visiveis.map((emprestimo) => (
                        <li key={emprestimo.id} className="cartao item-emprestimo">
                            <div className="item-info">
                                <div className="item-cabecalho">
                                    <h2 className="item-titulo">{emprestimo.professor}</h2>
                                    <span className={`selo ${emprestimo.devolvido ? "selo-devolvido" : "selo-ativo"}`}>
                                        {emprestimo.devolvido ? "Devolvido" : "Em andamento"}
                                    </span>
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
                    ))}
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
