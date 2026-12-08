"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Laptop, Plus, Smartphone, Trash2 } from "lucide-react";
import Modal from "@/components/Modal";
import SeloEstado from "@/components/admin/SeloEstado";
import { requisicao } from "@/components/admin/requisicao";
import {
    NOMES_TIPO,
    type EquipamentoAdmin,
    type EstadoEquipamento,
    type TipoEquipamento,
} from "@/lib/tipos";

type Props = {
    equipamentos: EquipamentoAdmin[];
    estados: EstadoEquipamento[];
};

const OPCOES_TIPO: { tipo: TipoEquipamento; Icone: typeof Laptop }[] = [
    { tipo: "notebook", Icone: Laptop },
    { tipo: "celular", Icone: Smartphone },
];

// Mesma regra do servidor (src/lib/admin.ts).
const NUMERO_VALIDO = /^[A-Za-z0-9-]{1,10}$/;

/** "" no <select> = sem estado. */
function paraEstadoId(valor: string) {
    return valor === "" ? null : Number(valor);
}

export default function GerenciarEquipamentos({ equipamentos, estados }: Props) {
    const router = useRouter();
    const [tipo, setTipo] = useState<TipoEquipamento>("notebook");
    const [aviso, setAviso] = useState("");

    // Cadastro
    const [numero, setNumero] = useState("");
    const [estadoNovo, setEstadoNovo] = useState("");
    const [erroCadastro, setErroCadastro] = useState("");
    const [cadastrando, setCadastrando] = useState(false);

    // Edição (modal)
    const [selecionado, setSelecionado] = useState<EquipamentoAdmin | null>(null);
    const [estadoEscolhido, setEstadoEscolhido] = useState("");
    const [salvando, setSalvando] = useState(false);
    const [erroModal, setErroModal] = useState("");

    const nomes = NOMES_TIPO[tipo];
    const lista = equipamentos.filter((item) => item.tipo === tipo);
    const comEstado = lista.filter((item) => item.estado_id !== null).length;
    const estadoPorId = new Map(estados.map((estado) => [estado.id, estado]));

    function trocarTipo(novo: TipoEquipamento) {
        setTipo(novo);
        setErroCadastro("");
        setAviso("");
    }

    async function cadastrar(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (cadastrando) return;

        const valor = numero.trim();
        if (!NUMERO_VALIDO.test(valor)) {
            setErroCadastro("Use até 10 caracteres: letras sem acento, números e hífen. Ex.: 21 ou LAB-02.");
            document.getElementById("numero-equipamento")?.focus();
            return;
        }

        setCadastrando(true);
        setErroCadastro("");
        setAviso("");
        const problema = await requisicao("/api/admin/equipamentos", "POST", {
            tipo,
            numero: valor,
            estado_id: paraEstadoId(estadoNovo),
        });
        setCadastrando(false);

        if (problema) {
            setErroCadastro(problema);
            return;
        }
        // Mesma padronização do servidor: maiúsculas e "5" -> "05".
        const numeroFinal = /^\d$/.test(valor) ? `0${valor}` : valor.toUpperCase();
        setAviso(`${nomes.singular} ${numeroFinal} cadastrado.`);
        setNumero("");
        setEstadoNovo("");
        router.refresh();
    }

    function abrir(item: EquipamentoAdmin) {
        setSelecionado(item);
        setEstadoEscolhido(item.estado_id === null ? "" : String(item.estado_id));
        setErroModal("");
        setAviso("");
    }

    async function salvarEstado() {
        if (!selecionado || salvando) return;
        setSalvando(true);
        setErroModal("");

        const problema = await requisicao(
            `/api/admin/equipamentos/${selecionado.tipo}/${selecionado.id}`,
            "PATCH",
            { estado_id: paraEstadoId(estadoEscolhido) }
        );
        setSalvando(false);

        if (problema) {
            setErroModal(problema);
            return;
        }
        const estado = estadoPorId.get(Number(estadoEscolhido));
        setAviso(
            `${NOMES_TIPO[selecionado.tipo].singular} ${selecionado.numero}: ${estado ? estado.nome : "sem estado"}.`
        );
        setSelecionado(null);
        router.refresh();
    }

    async function excluir() {
        if (!selecionado || salvando) return;
        setSalvando(true);
        setErroModal("");

        const problema = await requisicao(`/api/admin/equipamentos/${selecionado.tipo}/${selecionado.id}`, "DELETE");
        setSalvando(false);

        if (problema) {
            setErroModal(problema);
            return;
        }
        setAviso(`${NOMES_TIPO[selecionado.tipo].singular} ${selecionado.numero} excluído.`);
        setSelecionado(null);
        router.refresh();
    }

    const opcoesEstado = (
        <>
            <option value="">Sem estado (normal)</option>
            {estados.map((estado) => (
                <option key={estado.id} value={estado.id}>
                    {estado.nome}
                    {estado.bloqueia_emprestimo ? " — bloqueia empréstimo" : ""}
                </option>
            ))}
        </>
    );

    return (
        <main className="pagina">
            <Link href="/admin" className="voltar">
                <ArrowLeft size={18} aria-hidden="true" />
                Painel administrativo
            </Link>

            <header className="pagina-topo">
                <h1>Equipamentos</h1>
                <p>Cadastre novos equipamentos e toque em um deles para mudar o estado.</p>
            </header>

            <div className="segmentado segmentado-topo" role="radiogroup" aria-label="Tipo de equipamento">
                {OPCOES_TIPO.map(({ tipo: opcao, Icone }) => (
                    <label key={opcao} className="segmento">
                        <input
                            type="radio"
                            name="tipo-equipamento"
                            value={opcao}
                            checked={tipo === opcao}
                            onChange={() => trocarTipo(opcao)}
                        />
                        <Icone size={20} aria-hidden="true" />
                        {NOMES_TIPO[opcao].plural}
                    </label>
                ))}
            </div>

            <form className="cartao formulario cadastro-equipamento" onSubmit={cadastrar} noValidate>
                <h2 className="passo-titulo">
                    <Plus size={20} aria-hidden="true" />
                    Cadastrar {nomes.singular.toLowerCase()}
                </h2>

                <div className="cadastro-linha">
                    <div className="campo">
                        <label htmlFor="numero-equipamento">Número</label>
                        <input
                            id="numero-equipamento"
                            type="text"
                            placeholder="Ex.: 21"
                            maxLength={10}
                            autoComplete="off"
                            autoCapitalize="characters"
                            value={numero}
                            onChange={(event) => {
                                setNumero(event.target.value);
                                setErroCadastro("");
                            }}
                            aria-invalid={Boolean(erroCadastro)}
                        />
                    </div>

                    <div className="campo">
                        <label htmlFor="estado-inicial">Estado inicial</label>
                        <select
                            id="estado-inicial"
                            value={estadoNovo}
                            onChange={(event) => setEstadoNovo(event.target.value)}
                        >
                            {opcoesEstado}
                        </select>
                    </div>

                    <button type="submit" className="botao botao-primario cadastro-botao" disabled={cadastrando}>
                        {cadastrando ? "Cadastrando…" : "Cadastrar"}
                    </button>
                </div>

                {erroCadastro && (
                    <p className="aviso aviso-erro" role="alert">
                        {erroCadastro}
                    </p>
                )}
            </form>

            {aviso && (
                <p className="aviso aviso-sucesso" role="status">
                    {aviso}
                </p>
            )}

            <p className="passo-dica">
                {lista.length} {lista.length === 1 ? nomes.singular.toLowerCase() : nomes.plural.toLowerCase()}
                {comEstado > 0 && ` · ${comEstado} com estado definido`}
            </p>

            {lista.length === 0 ? (
                <div className="vazio">
                    <h2>Nenhum {nomes.singular.toLowerCase()} cadastrado</h2>
                    <p>Use o formulário acima para cadastrar o primeiro.</p>
                </div>
            ) : (
                <div className="grade-equipamentos grade-admin">
                    {lista.map((item) => {
                        const estado = item.estado_id === null ? undefined : estadoPorId.get(item.estado_id);
                        return (
                            <button
                                key={item.id}
                                type="button"
                                className="equipamento equipamento-admin"
                                onClick={() => abrir(item)}
                                aria-label={`${nomes.singular} ${item.numero}${estado ? `, ${estado.nome}` : ""}${item.emprestado ? ", emprestado" : ""}. Alterar`}
                            >
                                <span className="equipamento-numero">{item.numero}</span>
                                {estado ? (
                                    <SeloEstado nome={estado.nome} cor={estado.cor} />
                                ) : (
                                    <span className="equipamento-status">
                                        {item.emprestado ? "Emprestado" : "Normal"}
                                    </span>
                                )}
                                {estado && item.emprestado && (
                                    <span className="equipamento-status">Emprestado</span>
                                )}
                            </button>
                        );
                    })}
                </div>
            )}

            {selecionado && (
                <Modal
                    titulo={`${NOMES_TIPO[selecionado.tipo].singular} ${selecionado.numero}`}
                    aoFechar={() => setSelecionado(null)}
                    bloqueado={salvando}
                >
                    <p className="modal-texto">
                        {selecionado.emprestado
                            ? "Está emprestado agora. O novo estado vale a partir da devolução."
                            : "Está guardado agora."}
                    </p>

                    <div className="campo">
                        <label htmlFor="estado-equipamento">Estado</label>
                        <select
                            id="estado-equipamento"
                            value={estadoEscolhido}
                            onChange={(event) => {
                                setEstadoEscolhido(event.target.value);
                                setErroModal("");
                            }}
                            disabled={salvando}
                            autoFocus
                        >
                            {opcoesEstado}
                        </select>
                    </div>

                    {erroModal && (
                        <p className="aviso aviso-erro" role="alert">
                            {erroModal}
                        </p>
                    )}

                    <div className="modal-acoes modal-acoes-separadas">
                        {selecionado.tem_historico ? (
                            <p className="texto-suave modal-nota">
                                Tem histórico de empréstimos, por isso não pode ser excluído.
                            </p>
                        ) : (
                            <button
                                type="button"
                                className="botao botao-fantasma-perigo"
                                onClick={excluir}
                                disabled={salvando}
                            >
                                <Trash2 size={16} aria-hidden="true" />
                                Excluir
                            </button>
                        )}
                        <div className="modal-acoes-grupo">
                            <button
                                type="button"
                                className="botao botao-secundario"
                                onClick={() => setSelecionado(null)}
                                disabled={salvando}
                            >
                                Cancelar
                            </button>
                            <button
                                type="button"
                                className="botao botao-primario"
                                onClick={salvarEstado}
                                disabled={salvando}
                            >
                                {salvando ? "Salvando…" : "Salvar"}
                            </button>
                        </div>
                    </div>
                </Modal>
            )}
        </main>
    );
}
