"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Check, Laptop, Smartphone } from "lucide-react";
import Loading from "@/components/Loading";
import Sucesso from "@/components/Sucesso";
import { contarEquipamentos, hojeISO } from "@/lib/formatar";
import { NOMES_TIPO, type EquipamentosPorTipo, type TipoEquipamento } from "@/lib/tipos";

type Props = {
    equipamentos: EquipamentosPorTipo;
    professores: string[];
};

type CampoComErro = "professor" | "data" | "equipamentos";

const NOME_VALIDO = /^[\p{L}\s.'-]+$/u;

const OPCOES_TIPO: { tipo: TipoEquipamento; Icone: typeof Laptop }[] = [
    { tipo: "notebook", Icone: Laptop },
    { tipo: "celular", Icone: Smartphone },
];

export default function Formulario({ equipamentos, professores }: Props) {
    const router = useRouter();

    const [professor, setProfessor] = useState("");
    const [data, setData] = useState(hojeISO);
    const [tipo, setTipo] = useState<TipoEquipamento>("notebook");
    const [marcados, setMarcados] = useState<number[]>([]);
    const [erro, setErro] = useState<{ campo?: CampoComErro; mensagem: string } | null>(null);
    const [enviando, setEnviando] = useState(false);
    const [sucesso, setSucesso] = useState(false);

    const lista = equipamentos[tipo];
    const disponiveis = lista.filter((item) => item.disponivel);
    // Se a lista for atualizada e um item marcado deixar de estar livre, ele sai da seleção.
    const selecionados = marcados.filter((id) => disponiveis.some((item) => item.id === id));
    const nomes = NOMES_TIPO[tipo];

    function alternar(id: number) {
        setErro(null);
        setMarcados((anteriores) =>
            anteriores.includes(id)
                ? anteriores.filter((item) => item !== id)
                : [...anteriores, id]
        );
    }

    function trocarTipo(novo: TipoEquipamento) {
        setTipo(novo);
        setMarcados([]);
        setErro(null);
    }

    function validar(): { campo: CampoComErro; mensagem: string } | null {
        const nome = professor.trim();

        if (nome.length < 3) {
            return { campo: "professor", mensagem: "Escreva o nome do professor (pelo menos 3 letras)." };
        }
        if (nome.length > 80 || !NOME_VALIDO.test(nome)) {
            return { campo: "professor", mensagem: "O nome do professor deve ter apenas letras." };
        }
        if (!data || data < hojeISO()) {
            return { campo: "data", mensagem: "A data não pode ser anterior a hoje." };
        }
        if (selecionados.length === 0) {
            return {
                campo: "equipamentos",
                mensagem: `Toque em pelo menos um ${nomes.singular.toLowerCase()} para selecionar.`,
            };
        }
        return null;
    }

    async function enviar(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (enviando || sucesso) return;

        const problema = validar();
        if (problema) {
            setErro(problema);
            document.getElementById(problema.campo)?.focus();
            return;
        }

        setErro(null);
        setEnviando(true);

        try {
            const response = await fetch("/api/emprestar", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    professor: professor.trim(),
                    data,
                    tipo,
                    [tipo === "notebook" ? "notebooks" : "celulares"]: selecionados,
                }),
            });

            if (!response.ok) {
                const resultado = await response.json().catch(() => ({}));
                setErro({ mensagem: resultado.erro || "Não foi possível registrar o empréstimo." });
                // Alguém emprestou o mesmo item agora há pouco: busca a lista atualizada.
                if (response.status === 409) router.refresh();
                return;
            }

            setSucesso(true);
            setTimeout(() => router.push("/"), 1500);
        } catch {
            setErro({ mensagem: "Sem conexão com o servidor. Tente de novo." });
        } finally {
            setEnviando(false);
        }
    }

    const rotuloBotao =
        selecionados.length > 0
            ? `Emprestar ${contarEquipamentos(tipo, selecionados.length)}`
            : "Emprestar";

    return (
        <main className="pagina pagina-estreita">
            <header className="pagina-topo">
                <h1>Novo empréstimo</h1>
                <p>Siga os 3 passos e toque em Emprestar.</p>
            </header>

            <form className="cartao formulario" onSubmit={enviar} noValidate>
                <section className="passo">
                    <h2 className="passo-titulo">
                        <span className="passo-numero">1</span>
                        Quem vai usar?
                    </h2>

                    <div className="campos-linha">
                        <div className="campo">
                            <label htmlFor="professor">Nome do professor</label>
                            <input
                                id="professor"
                                type="text"
                                list="lista-professores"
                                placeholder="Ex.: Maria Souza"
                                autoComplete="off"
                                autoCapitalize="words"
                                maxLength={80}
                                value={professor}
                                onChange={(event) => {
                                    setProfessor(event.target.value);
                                    if (erro?.campo === "professor") setErro(null);
                                }}
                                aria-invalid={erro?.campo === "professor"}
                            />
                            <datalist id="lista-professores">
                                {professores.map((nome) => (
                                    <option key={nome} value={nome} />
                                ))}
                            </datalist>
                        </div>

                        <div className="campo campo-data">
                            <label htmlFor="data">Data</label>
                            <input
                                id="data"
                                type="date"
                                value={data}
                                min={hojeISO()}
                                onChange={(event) => setData(event.target.value)}
                                aria-invalid={erro?.campo === "data"}
                            />
                        </div>
                    </div>
                </section>

                <section className="passo">
                    <h2 className="passo-titulo" id="titulo-tipo">
                        <span className="passo-numero">2</span>
                        O que vai emprestar?
                    </h2>

                    <div className="segmentado" role="radiogroup" aria-labelledby="titulo-tipo">
                        {OPCOES_TIPO.map(({ tipo: opcao, Icone }) => (
                            <label key={opcao} className="segmento">
                                <input
                                    type="radio"
                                    name="tipo"
                                    value={opcao}
                                    checked={tipo === opcao}
                                    onChange={() => trocarTipo(opcao)}
                                />
                                <Icone size={20} aria-hidden="true" />
                                {NOMES_TIPO[opcao].singular}
                            </label>
                        ))}
                    </div>
                </section>

                <fieldset className="passo">
                    <legend className="passo-titulo">
                        <span className="passo-numero">3</span>
                        Toque nos {nomes.plural.toLowerCase()} que vão ser levados
                    </legend>

                    <p className="passo-dica">
                        {disponiveis.length === 0
                            ? `Nenhum ${nomes.singular.toLowerCase()} disponível agora.`
                            : `${disponiveis.length} de ${lista.length} disponíveis`}
                        {selecionados.length > 0 && <strong> · {selecionados.length} selecionado(s)</strong>}
                    </p>

                    <div className="grade-equipamentos">
                        {lista.map((item) => {
                            const marcado = selecionados.includes(item.id);
                            return (
                                <label
                                    key={item.id}
                                    className={`equipamento${item.disponivel ? "" : " indisponivel"}`}
                                >
                                    <input
                                        // O primeiro item livre recebe o foco quando falta selecionar.
                                        id={item.id === disponiveis[0]?.id ? "equipamentos" : undefined}
                                        type="checkbox"
                                        checked={marcado}
                                        disabled={!item.disponivel}
                                        onChange={() => alternar(item.id)}
                                    />
                                    <span className="equipamento-check" aria-hidden="true">
                                        <Check size={14} strokeWidth={3} />
                                    </span>
                                    <span className="equipamento-numero">{item.numero}</span>
                                    <span className="equipamento-status">
                                        {marcado
                                            ? "Selecionado"
                                            : item.emprestado
                                              ? "Emprestado"
                                              : (item.estado ?? "Livre")}
                                    </span>
                                </label>
                            );
                        })}
                    </div>
                </fieldset>

                {erro && (
                    <p className="aviso aviso-erro" role="alert">
                        {erro.mensagem}
                    </p>
                )}

                <div className="acoes">
                    <Link href="/" className="botao botao-secundario">
                        Cancelar
                    </Link>
                    <button type="submit" className="botao botao-primario botao-grande" disabled={enviando}>
                        {rotuloBotao}
                    </button>
                </div>
            </form>

            {enviando && (
                <div className="sobreposicao">
                    <div className="modal">
                        <Loading mensagem="Registrando empréstimo…" />
                    </div>
                </div>
            )}

            {sucesso && (
                <Sucesso titulo="Empréstimo registrado!">
                    <p className="modal-texto">
                        {professor.trim()} · {contarEquipamentos(tipo, selecionados.length)}
                    </p>
                </Sucesso>
            )}
        </main>
    );
}
