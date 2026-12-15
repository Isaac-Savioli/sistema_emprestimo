"use client";

// Detalhes em popup (skill dashboard-design: "cada sinal abre o que ele resume").
// Toda barra, linha, célula e número da tela abre aqui o que está por trás dele.
// Um popup só para a tela inteira, com uma pilha: dentro dele, clicar num professor,
// equipamento ou dia abre o detalhe seguinte, e "Voltar" retorna ao anterior.
// Desvios da skill:
// - Popup central (gaveta de baixo no celular) em vez de painel lateral: o pedido foi um popup,
//   e o conteúdo (listas curtas com números no topo) cabe bem numa caixa de ~720px.
// - Sem endereço próprio: o popup é consulta rápida; o período continua no endereço da página.
// - Cada lista soma exatamente o número que a abriu (testado em analytics-calculo.test.ts).

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, ChevronLeft, ChevronRight, ExternalLink, Laptop, Search, Smartphone, X } from "lucide-react";
import {
    chaveProfessor,
    compararTexto,
    detalharEquipamento,
    detalharProfessor,
    diasDoIntervalo,
    faixaDoItem,
    itensNaJanela,
    listarProfessores,
    ocorrenciasDoDiaDaSemana,
    resumirDia,
    type DiaAgenda,
    type EmprestimoAgenda,
    type EquipamentoAgora,
    type FaixaTempo,
    type ItemAgenda,
    type ItemDetalhe,
    type Janela,
    type Tipo,
} from "@/lib/analytics-calculo";
import SeloEstado from "@/components/admin/SeloEstado";
import type { CorEstado } from "@/lib/tipos";
import { decimal, diaLongo, diaMes, inteiro, intervalo, parte, plural, porcentagem } from "./formato";

// ---------------------------------------------------------------
// O que pode ser aberto
// ---------------------------------------------------------------

export type SituacaoFrota = "fora" | "em-uso" | "atrasado" | "livre" | "indisponivel" | "parado";

export type Detalhe =
    | { tipo: "dia"; data: string; destaque?: { tipo: Tipo; id: number } }
    | { tipo: "semana"; inicio: string; fim: string }
    | { tipo: "professor"; chave: string }
    | { tipo: "professores"; ordem: "emprestimos" | "atrasos" }
    | { tipo: "equipamento"; tipoEq: Tipo; id: number }
    | { tipo: "frota"; situacao: SituacaoFrota; tipoEq?: Tipo }
    | { tipo: "hora"; hora: number }
    | { tipo: "faixa"; faixa: FaixaTempo }
    | { tipo: "diaSemana"; numero: number };

export type DadosDetalhes = {
    agenda: DiaAgenda[];
    janela: Janela;
    /** "30 dias", "Tudo"… */
    rotulo: string;
    diasNoPeriodo: number;
    hoje: string;
    equipamentos: EquipamentoAgora[];
    /** Livres e sem nenhuma saída no período. */
    parados: { tipo: Tipo; id: number }[];
};

type Navegacao = {
    /** Abre do zero (a partir da tela). */
    abrir: (detalhe: Detalhe) => void;
    /** Vai para outro detalhe de dentro do popup ("Voltar" retorna). */
    ir: (detalhe: Detalhe) => void;
    /** Troca o detalhe atual sem empilhar (setas de dia anterior e seguinte). */
    trocar: (detalhe: Detalhe) => void;
    voltar: () => void;
    fechar: () => void;
};

// As ações ficam num contexto que nunca muda: abrir ou fechar um popup não
// redesenha os gráficos e tabelas da tela (que só usam "abrir"). O que muda
// com a pilha ("Voltar" aparece ou não) fica num contexto só do popup.
const Contexto = createContext<Navegacao | null>(null);
const ContextoPodeVoltar = createContext(false);
const ContextoDados = createContext<DadosDetalhes | null>(null);

/** Abre um detalhe a partir de qualquer ponto da tela. */
export function useDetalhes() {
    const navegacao = useContext(Contexto);
    if (!navegacao) throw new Error("useDetalhes fora de <Detalhes>");
    return navegacao;
}

function useDados() {
    return useContext(ContextoDados)!;
}

const NOME_TIPO: Record<Tipo, [string, string]> = {
    notebook: ["Notebook", "Notebooks"],
    celular: ["Celular", "Celulares"],
};

const ICONE_TIPO = { notebook: Laptop, celular: Smartphone } as const;

const NOME_FAIXA: Record<FaixaTempo, string> = {
    mesmo: "Devolvidos no mesmo dia",
    um: "Devolvidos 1 dia depois",
    semana: "Devolvidos de 2 a 7 dias depois",
    mais: "Devolvidos mais de 7 dias depois",
    fora: "Ainda fora",
};

const NOME_SITUACAO: Record<SituacaoFrota, string> = {
    fora: "Em uso agora",
    "em-uso": "Em uso",
    atrasado: "Atrasados",
    livre: "Livres",
    indisponivel: "Indisponíveis",
    parado: "Parados",
};

const DIAS_PLURAL = ["", "Segundas-feiras", "Terças-feiras", "Quartas-feiras", "Quintas-feiras", "Sextas-feiras"];

const nomeEquipamento = (tipo: Tipo, numero: string) => `${NOME_TIPO[tipo][0]} ${numero}`;

// ---------------------------------------------------------------
// Provedor e popup
// ---------------------------------------------------------------

export default function Detalhes({ dados, children }: { dados: DadosDetalhes; children: ReactNode }) {
    const [pilha, setPilha] = useState<Detalhe[]>([]);
    const dialogo = useRef<HTMLDialogElement>(null);
    const atual = pilha.at(-1) ?? null;

    useEffect(() => {
        const elemento = dialogo.current;
        if (!elemento) return;
        if (atual && !elemento.open) elemento.showModal();
        if (!atual && elemento.open) elemento.close();
    }, [atual]);

    // Criadas uma vez (setPilha é estável): o valor do contexto nunca muda.
    const [navegacao] = useState<Navegacao>(() => ({
        abrir: (detalhe) => setPilha([detalhe]),
        ir: (detalhe) => setPilha((p) => [...p, detalhe]),
        trocar: (detalhe) => setPilha((p) => [...p.slice(0, -1), detalhe]),
        voltar: () => setPilha((p) => p.slice(0, -1)),
        fechar: () => setPilha([]),
    }));

    return (
        <Contexto.Provider value={navegacao}>
            <ContextoDados.Provider value={dados}>
                {children}
                <ContextoPodeVoltar.Provider value={pilha.length > 1}>
                    <dialog
                        ref={dialogo}
                        className="an-popup"
                        aria-labelledby="an-popup-titulo"
                        // Esc e o botão fechar disparam "close"; clicar fora (no fundo) também fecha.
                        onClose={() => setPilha([])}
                        onClick={(evento) => {
                            if (evento.target === evento.currentTarget) setPilha([]);
                        }}
                    >
                        {atual && (
                            // Cada detalhe novo começa do topo.
                            <div key={`${pilha.length}-${JSON.stringify(atual)}`} className="an-popup-caixa">
                                <Conteudo detalhe={atual} />
                            </div>
                        )}
                    </dialog>
                </ContextoPodeVoltar.Provider>
            </ContextoDados.Provider>
        </Contexto.Provider>
    );
}

function Conteudo({ detalhe }: { detalhe: Detalhe }) {
    switch (detalhe.tipo) {
        case "dia":
            return <DetalheDia data={detalhe.data} destaque={detalhe.destaque} />;
        case "semana":
            return <DetalheSemana inicio={detalhe.inicio} fim={detalhe.fim} />;
        case "professor":
            return <DetalheProfessor chave={detalhe.chave} />;
        case "professores":
            return <ListaDeProfessores ordemInicial={detalhe.ordem} />;
        case "equipamento":
            return <DetalheEquipamento tipo={detalhe.tipoEq} id={detalhe.id} />;
        case "frota":
            return <DetalheFrota situacao={detalhe.situacao} tipo={detalhe.tipoEq} />;
        case "hora":
            return <DetalheHora hora={detalhe.hora} />;
        case "faixa":
            return <DetalheFaixa faixa={detalhe.faixa} />;
        case "diaSemana":
            return <DetalheDiaSemana numero={detalhe.numero} />;
    }
}

// ---------------------------------------------------------------
// Peças comuns
// ---------------------------------------------------------------

function Cabecalho({ titulo, sub, extra }: { titulo: ReactNode; sub?: ReactNode; extra?: ReactNode }) {
    const { voltar, fechar } = useDetalhes();
    const podeVoltar = useContext(ContextoPodeVoltar);
    return (
        <header className="an-popup-topo">
            {podeVoltar && (
                <button type="button" className="an-popup-icone" onClick={voltar} aria-label="Voltar">
                    <ArrowLeft size={18} aria-hidden="true" />
                </button>
            )}
            <div className="an-popup-titulos">
                <h2 id="an-popup-titulo">{titulo}</h2>
                {sub && <p>{sub}</p>}
            </div>
            {extra}
            <button type="button" className="an-popup-icone" onClick={fechar} aria-label="Fechar">
                <X size={18} aria-hidden="true" />
            </button>
        </header>
    );
}

type Numero = { rotulo: string; valor: string; problema?: boolean; dica?: string; sub?: string };

/** Fila de números no topo do popup: o resumo antes da lista. */
function Numeros({ itens }: { itens: Numero[] }) {
    return (
        <dl className="an-popup-numeros">
            {itens.map((n) => (
                <div
                    key={n.rotulo}
                    className={n.problema ? "an-popup-numero an-popup-numero-problema" : "an-popup-numero"}
                    tabIndex={n.dica ? 0 : undefined}
                    data-dica={n.dica}
                >
                    <dt>
                        {n.problema && <span className="an-marcador" aria-hidden="true">!</span>}
                        {n.rotulo}
                    </dt>
                    <dd>
                        {n.valor}
                        {n.sub && <small>{n.sub}</small>}
                    </dd>
                </div>
            ))}
        </dl>
    );
}

function Secao({ titulo, contador, children }: { titulo: string; contador?: string; children: ReactNode }) {
    return (
        <section className="an-popup-secao">
            <h3>
                {titulo}
                {contador && <span>{contador}</span>}
            </h3>
            {children}
        </section>
    );
}

/** Mostra a lista aos poucos: listas longas ("Mesmo dia" tem centenas de itens) não travam o popup. */
function useAosPoucos<T>(lista: T[], passo = 30) {
    const [limite, setLimite] = useState(passo);
    const restantes = Math.max(0, lista.length - limite);
    const mais = restantes > 0 && (
        <button type="button" className="botao botao-secundario an-mais" onClick={() => setLimite(limite + passo)}>
            Mostrar mais
            <span>{inteiro(restantes)} restantes</span>
        </button>
    );
    return { visiveis: lista.slice(0, limite), mais };
}

function LinkEmprestimo({ id }: { id: number }) {
    return (
        <Link
            href={`/emprestimos/${id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="an-popup-abrir"
            data-dica="Abrir o empréstimo numa nova guia"
            aria-label={`Abrir o empréstimo ${id} numa nova guia`}
        >
            <ExternalLink size={15} aria-hidden="true" />
        </Link>
    );
}

function BotaoProfessor({ nome }: { nome: string }) {
    const { ir } = useDetalhes();
    return (
        <button
            type="button"
            className="an-popup-link an-popup-professor"
            onClick={() => ir({ tipo: "professor", chave: chaveProfessor(nome) })}
        >
            {nome}
        </button>
    );
}

function dicaItem(item: ItemAgenda) {
    const nome = nomeEquipamento(item.tipo, item.numero);
    const horario = item.devolvidoHorario ? ` às ${item.devolvidoHorario}` : "";
    switch (item.situacao) {
        case "no-dia":
            return `${nome} · devolvido${horario}`;
        case "depois":
            return `${nome} · voltou ${diaLongo(item.devolvidoData!).toLowerCase()}${horario} · ${plural(item.diasAtraso, "dia depois", "dias depois")}`;
        case "em-uso":
            return `${nome} · em uso`;
        case "atrasado":
            return `${nome} · fora há ${plural(item.diasAtraso, "dia", "dias")}`;
    }
}

/** Equipamento como etiqueta clicável: abre o histórico dele. Cor pela situação, "!" se ainda fora. */
function ChipItem({ item, destacado }: { item: ItemAgenda; destacado?: boolean }) {
    const { ir } = useDetalhes();
    const Icone = ICONE_TIPO[item.tipo];
    return (
        <button
            type="button"
            className={["an-hist-item", `an-hist-item-${item.situacao}`, destacado ? "an-hist-item-filtro" : ""].join(" ")}
            data-dica={dicaItem(item)}
            aria-label={dicaItem(item)}
            onClick={() => ir({ tipo: "equipamento", tipoEq: item.tipo, id: item.equipamentoId })}
        >
            <Icone size={13} aria-hidden="true" />
            {item.numero}
            {item.situacao === "atrasado" && (
                <span className="an-marcador" aria-hidden="true">
                    !
                </span>
            )}
        </button>
    );
}

/** Uma palavra para o empréstimo inteiro: o pior caso dos itens. */
function situacaoEmprestimo(emprestimo: EmprestimoAgenda) {
    const fora = emprestimo.itens.filter((item) => item.situacao === "atrasado");
    if (fora.length > 0) {
        const dias = Math.max(...fora.map((item) => item.diasAtraso));
        return { classe: "an-hist-status an-hist-status-atraso", texto: `${inteiro(fora.length)} fora · ${plural(dias, "dia", "dias")}` };
    }
    if (emprestimo.itens.some((item) => item.situacao === "em-uso")) return { classe: "an-hist-status an-hist-status-uso", texto: "Em uso" };
    const depois = emprestimo.itens.filter((item) => item.situacao === "depois");
    if (depois.length > 0) {
        const ultima = depois.map((item) => item.devolvidoData!).sort().at(-1)!;
        return { classe: "an-hist-status an-hist-status-depois", texto: `Voltou ${diaMes(ultima)}` };
    }
    const ultimo = emprestimo.itens
        .map((item) => item.devolvidoHorario)
        .filter((h): h is string => Boolean(h))
        .sort()
        .at(-1);
    return { classe: "an-hist-status", texto: ultimo ? `Devolvido ${ultimo}` : "Devolvido" };
}

/** Empréstimos agrupados por dia: professor, equipamentos, situação e o link para abrir. */
function ListaEmprestimos({
    dias,
    destaque,
    comProfessor = true,
}: {
    dias: DiaAgenda[];
    destaque?: { tipo: Tipo; id: number };
    comProfessor?: boolean;
}) {
    const { ir } = useDetalhes();
    const linhas = dias.flatMap((dia) => dia.emprestimos.map((emprestimo) => ({ dia, emprestimo })));
    const { visiveis, mais } = useAosPoucos(linhas);
    const variosDias = dias.length > 1;

    return (
        <>
            <ul className="an-popup-lista">
                {visiveis.map(({ dia, emprestimo }, i) => {
                    const situacao = situacaoEmprestimo(emprestimo);
                    const novoDia = variosDias && (i === 0 || visiveis[i - 1].dia.data !== dia.data);
                    return (
                        <li key={emprestimo.id} className={novoDia && i > 0 ? "an-popup-novo-dia" : undefined}>
                            {variosDias && (
                                <span className="an-popup-data">
                                    {novoDia && (
                                        <button type="button" className="an-popup-link" onClick={() => ir({ tipo: "dia", data: dia.data })}>
                                            {diaMes(dia.data)}
                                        </button>
                                    )}
                                </span>
                            )}
                            {comProfessor && <BotaoProfessor nome={emprestimo.professor} />}
                            <span className="an-hist-itens">
                                {emprestimo.itens.map((item) => (
                                    <ChipItem
                                        key={`${item.tipo}-${item.equipamentoId}`}
                                        item={item}
                                        destacado={destaque && item.tipo === destaque.tipo && item.equipamentoId === destaque.id}
                                    />
                                ))}
                            </span>
                            <span className={situacao.classe}>{situacao.texto}</span>
                            <LinkEmprestimo id={emprestimo.id} />
                        </li>
                    );
                })}
            </ul>
            {mais}
        </>
    );
}

/** Itens soltos (horário, tempo até devolver, saídas de um equipamento). */
function ListaItens({ itens, texto, comEquipamento = true }: { itens: ItemDetalhe[]; texto: (item: ItemDetalhe) => ReactNode; comEquipamento?: boolean }) {
    const { ir } = useDetalhes();
    const { visiveis, mais } = useAosPoucos(itens);
    return (
        <>
            <ul className="an-popup-lista">
                {visiveis.map((item) => (
                    <li key={`${item.emprestimoId}-${item.tipo}-${item.equipamentoId}`}>
                        <span className="an-popup-data">
                            <button type="button" className="an-popup-link" onClick={() => ir({ tipo: "dia", data: item.data })}>
                                {diaMes(item.data)}
                            </button>
                        </span>
                        {comEquipamento && (
                            <span className="an-hist-itens an-hist-itens-fixo">
                                <ChipItem item={item} />
                            </span>
                        )}
                        <BotaoProfessor nome={item.professor} />
                        <span className={item.situacao === "atrasado" || item.situacao === "depois" ? "an-hist-status an-hist-status-depois" : "an-hist-status"}>
                            {texto(item)}
                        </span>
                        <LinkEmprestimo id={item.emprestimoId} />
                    </li>
                ))}
            </ul>
            {mais}
        </>
    );
}

function Vazio({ children }: { children: ReactNode }) {
    return <p className="an-vazio-linha an-popup-vazio">{children}</p>;
}

const subPeriodo = (dados: DadosDetalhes) => `${dados.rotulo} · ${intervalo(dados.janela.inicio, dados.janela.fim)}`;

// ---------------------------------------------------------------
// Dia
// ---------------------------------------------------------------

function DetalheDia({ data, destaque }: { data: string; destaque?: { tipo: Tipo; id: number } }) {
    const dados = useDados();
    const { trocar } = useDetalhes();
    const { agenda, hoje, equipamentos } = dados;
    const dia = agenda.find((d) => d.data === data);
    const r = resumirDia(dia, hoje);
    // Dias com empréstimo vizinhos (a agenda vem do mais recente ao mais antigo).
    const anterior = agenda.find((d) => d.data < data);
    const seguinte = [...agenda].reverse().find((d) => d.data > data);
    const totalTipo = (tipo: Tipo) => equipamentos.filter((e) => e.tipo === tipo).length;
    const ehHoje = data === hoje;

    return (
        <>
            <Cabecalho
                titulo={
                    <>
                        {diaLongo(data)}
                        {ehHoje && <span className="an-hist-hoje">hoje</span>}
                    </>
                }
                sub={data.slice(0, 4) !== hoje.slice(0, 4) ? data.slice(0, 4) : undefined}
                extra={
                    <div className="an-popup-setas">
                        <button
                            type="button"
                            className="an-popup-icone"
                            disabled={!anterior}
                            onClick={() => anterior && trocar({ tipo: "dia", data: anterior.data, destaque })}
                            aria-label={anterior ? `Dia anterior: ${diaLongo(anterior.data)}` : "Sem dia anterior"}
                            data-dica={anterior ? diaLongo(anterior.data) : undefined}
                        >
                            <ChevronLeft size={18} aria-hidden="true" />
                        </button>
                        <button
                            type="button"
                            className="an-popup-icone"
                            disabled={!seguinte}
                            onClick={() => seguinte && trocar({ tipo: "dia", data: seguinte.data, destaque })}
                            aria-label={seguinte ? `Dia seguinte: ${diaLongo(seguinte.data)}` : "Sem dia seguinte"}
                            data-dica={seguinte ? diaLongo(seguinte.data) : undefined}
                        >
                            <ChevronRight size={18} aria-hidden="true" />
                        </button>
                    </div>
                }
            />
            <div className="an-popup-corpo">
                <Numeros
                    itens={[
                        { rotulo: "Empréstimos", valor: inteiro(r.emprestimos) },
                        { rotulo: "Itens", valor: inteiro(r.itens) },
                        { rotulo: "Professores", valor: inteiro(r.professores) },
                        ehHoje
                            ? { rotulo: "Em uso", valor: inteiro(r.emUso), dica: "Itens de hoje que ainda não voltaram. O dia não acabou." }
                            : {
                                  rotulo: "Devolvidos no dia",
                                  valor: r.mesmoDia === null ? "—" : porcentagem(r.mesmoDia),
                                  dica: "Itens que voltaram no mesmo dia do empréstimo.",
                              },
                        {
                            rotulo: "Atrasos",
                            valor: inteiro(r.atrasos),
                            problema: r.atrasos > 0,
                            sub: r.aindaFora > 0 ? `${inteiro(r.aindaFora)} ainda fora` : undefined,
                            dica: "Itens que voltaram num dia depois do empréstimo, ou que ainda não voltaram.",
                        },
                    ]}
                />

                {r.itens > 0 && (
                    <div className="an-popup-uso">
                        {(["notebook", "celular"] as const)
                            .filter((tipo) => totalTipo(tipo) > 0)
                            .map((tipo) => (
                                <div key={tipo} tabIndex={0} data-dica={`${NOME_TIPO[tipo][1]} diferentes usados no dia`}>
                                    <span>
                                        {NOME_TIPO[tipo][1]}
                                        <b>
                                            {inteiro(r.porTipo[tipo])} de {inteiro(totalTipo(tipo))}
                                        </b>
                                    </span>
                                    <span className="an-trilho an-trilho-solto" aria-hidden="true">
                                        <span style={{ width: `${(100 * r.porTipo[tipo]) / Math.max(1, totalTipo(tipo))}%` }} />
                                    </span>
                                </div>
                            ))}
                        {r.ultimaDevolucao && (
                            <div tabIndex={0} data-dica="Último item devolvido no próprio dia">
                                <span>
                                    Última devolução <b>{r.ultimaDevolucao}</b>
                                </span>
                            </div>
                        )}
                    </div>
                )}

                <Secao titulo="Empréstimos" contador={dia ? inteiro(dia.emprestimos.length) : undefined}>
                    {dia ? <ListaEmprestimos dias={[dia]} destaque={destaque} /> : <Vazio>Nenhum empréstimo neste dia</Vazio>}
                </Secao>
            </div>
        </>
    );
}

// ---------------------------------------------------------------
// Semana e dia da semana: lista de dias, cada um abre o dia
// ---------------------------------------------------------------

function ListaDeDias({ dias }: { dias: { data: string; emprestimos: number; itens: number }[] }) {
    const { ir } = useDetalhes();
    const { hoje } = useDados();
    const maior = Math.max(1, ...dias.map((d) => d.emprestimos));
    return (
        <ul className="an-popup-dias">
            {dias.map((dia) => (
                <li key={dia.data}>
                    <button type="button" className="an-ranking-linha an-popup-dia" onClick={() => ir({ tipo: "dia", data: dia.data })}>
                        <span className="an-ranking-nome">
                            {diaLongo(dia.data)}
                            {dia.data === hoje && <span className="an-hist-hoje">hoje</span>}
                        </span>
                        <span className="an-ranking-valor">{inteiro(dia.emprestimos)}</span>
                        <span className="an-ranking-lateral">{plural(dia.itens, "item", "itens")}</span>
                        <ChevronRight size={15} aria-hidden="true" className="an-popup-seta" />
                        <span className="an-trilho" aria-hidden="true">
                            <span style={{ width: `${dia.emprestimos > 0 ? Math.max(1.5, (100 * dia.emprestimos) / maior) : 0}%` }} />
                        </span>
                    </button>
                </li>
            ))}
        </ul>
    );
}

function DetalheSemana({ inicio, fim }: { inicio: string; fim: string }) {
    const { agenda } = useDados();
    const dias = diasDoIntervalo(agenda, { inicio, fim });
    const emprestimos = dias.reduce((s, d) => s + d.emprestimos, 0);
    const itens = dias.reduce((s, d) => s + d.itens, 0);
    return (
        <>
            <Cabecalho titulo={`Semana ${intervalo(inicio, fim)}`} />
            <div className="an-popup-corpo">
                <Numeros
                    itens={[
                        { rotulo: "Empréstimos", valor: inteiro(emprestimos) },
                        { rotulo: "Itens", valor: inteiro(itens) },
                        { rotulo: "Média por dia", valor: dias.length ? decimal(emprestimos / dias.length) : "—" },
                    ]}
                />
                <Secao titulo="Dias">
                    <div className="an-ranking-cabecalho" aria-hidden="true">
                        <span className="an-ranking-nome">Dia</span>
                        <span>Empréstimos</span>
                        <span className="an-ranking-lateral" />
                    </div>
                    <ListaDeDias dias={dias} />
                </Secao>
            </div>
        </>
    );
}

function DetalheDiaSemana({ numero }: { numero: number }) {
    const dados = useDados();
    const dias = ocorrenciasDoDiaDaSemana(dados.agenda, dados.janela, numero);
    const emprestimos = dias.reduce((s, d) => s + d.emprestimos, 0);
    const comMovimento = dias.filter((d) => d.emprestimos > 0);
    const maior = comMovimento.reduce<(typeof dias)[number] | null>((m, d) => (!m || d.emprestimos > m.emprestimos ? d : m), null);
    return (
        <>
            <Cabecalho titulo={DIAS_PLURAL[numero]} sub={subPeriodo(dados)} />
            <div className="an-popup-corpo">
                <Numeros
                    itens={[
                        { rotulo: "Média por dia", valor: dias.length ? decimal(emprestimos / dias.length) : "—" },
                        { rotulo: "Empréstimos", valor: inteiro(emprestimos) },
                        { rotulo: "Dias no período", valor: inteiro(dias.length), sub: `${inteiro(comMovimento.length)} com empréstimo` },
                        { rotulo: "Mais movimentado", valor: maior ? diaMes(maior.data) : "—", sub: maior ? plural(maior.emprestimos, "empréstimo", "empréstimos") : undefined },
                    ]}
                />
                <Secao titulo="Dias">
                    <ListaDeDias dias={[...dias].reverse()} />
                </Secao>
            </div>
        </>
    );
}

// ---------------------------------------------------------------
// Professores
// ---------------------------------------------------------------

function DetalheProfessor({ chave }: { chave: string }) {
    const dados = useDados();
    const { ir } = useDetalhes();
    const p = detalharProfessor(dados.agenda, dados.janela, chave, dados.hoje);
    if (!p) {
        return (
            <>
                <Cabecalho titulo="Professor" sub={subPeriodo(dados)} />
                <div className="an-popup-corpo">
                    <Vazio>Sem empréstimos no período</Vazio>
                </div>
            </>
        );
    }
    const outrasGrafias = p.grafias.filter((g) => g !== p.nome);
    return (
        <>
            <Cabecalho
                titulo={p.nome}
                sub={
                    <>
                        {subPeriodo(dados)}
                        {outrasGrafias.length > 0 && (
                            <span data-dica="Grafias diferentes do mesmo nome contam juntas" tabIndex={0}>
                                {" "}
                                · também “{outrasGrafias.join("”, “")}”
                            </span>
                        )}
                    </>
                }
            />
            <div className="an-popup-corpo">
                <Numeros
                    itens={[
                        { rotulo: "Empréstimos", valor: inteiro(p.emprestimos) },
                        { rotulo: "Itens", valor: inteiro(p.itens) },
                        {
                            rotulo: "Devolvidos no dia",
                            valor: p.mesmoDia === null ? "—" : porcentagem(p.mesmoDia),
                            dica: "Itens de dias anteriores a hoje que voltaram no mesmo dia do empréstimo.",
                        },
                        {
                            rotulo: "Atrasos",
                            valor: inteiro(p.atrasos),
                            problema: p.atrasos > 0,
                            sub: p.atrasos > 0 ? `${parte(p.atrasos, p.fechados)} · maior ${plural(p.maiorAtraso, "dia", "dias")}` : undefined,
                            dica: `${inteiro(p.atrasos)} de ${plural(p.fechados, "item", "itens")} voltaram num dia depois do empréstimo ou ainda não voltaram.`,
                        },
                        ...(p.aindaFora > 0 ? [{ rotulo: "Ainda fora", valor: inteiro(p.aindaFora), problema: true }] : []),
                    ]}
                />

                <Secao titulo="Equipamentos que mais usa">
                    <ul className="an-chips">
                        {p.equipamentos.slice(0, 8).map((eq) => {
                            const Icone = ICONE_TIPO[eq.tipo];
                            return (
                                <li key={`${eq.tipo}-${eq.equipamentoId}`}>
                                    <button
                                        type="button"
                                        className="an-hist-item an-popup-chip"
                                        onClick={() => ir({ tipo: "equipamento", tipoEq: eq.tipo, id: eq.equipamentoId })}
                                        data-dica={`${nomeEquipamento(eq.tipo, eq.numero)} · ${plural(eq.vezes, "vez", "vezes")}`}
                                    >
                                        <Icone size={13} aria-hidden="true" />
                                        {eq.numero}
                                        <small>×{inteiro(eq.vezes)}</small>
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                </Secao>

                <Secao titulo="Empréstimos" contador={inteiro(p.emprestimos)}>
                    <ListaEmprestimos dias={p.dias} comProfessor={false} />
                </Secao>
            </div>
        </>
    );
}

function ListaDeProfessores({ ordemInicial }: { ordemInicial: "emprestimos" | "atrasos" }) {
    const dados = useDados();
    const { ir } = useDetalhes();
    const [ordem, setOrdem] = useState(ordemInicial);
    const [busca, setBusca] = useState("");
    const todos = listarProfessores(dados.agenda, dados.janela);
    const termo = chaveProfessor(busca);
    const linhas = todos
        .filter((p) => (ordem === "atrasos" ? p.atrasos > 0 : true))
        .filter((p) => !termo || p.chave.includes(termo))
        .sort((a, b) =>
            ordem === "atrasos"
                ? b.atrasos - a.atrasos || b.atrasos / b.fechados - a.atrasos / a.fechados || b.maiorAtraso - a.maiorAtraso || compararTexto(a.nome, b.nome)
                : b.emprestimos - a.emprestimos || compararTexto(a.nome, b.nome)
        );
    const maior = Math.max(1, ...linhas.map((p) => (ordem === "atrasos" ? p.atrasos : p.emprestimos)));
    const { visiveis, mais } = useAosPoucos(linhas, 40);
    const comAtrasos = todos.filter((p) => p.atrasos > 0).length;

    return (
        <>
            <Cabecalho titulo={ordem === "atrasos" ? "Professores com atraso" : "Professores"} sub={subPeriodo(dados)} />
            <div className="an-popup-corpo">
                <div className="an-popup-ferramentas">
                    <label className="an-busca">
                        <Search size={16} aria-hidden="true" />
                        <input
                            type="search"
                            value={busca}
                            onChange={(e) => setBusca(e.target.value)}
                            placeholder="Buscar professor"
                            aria-label="Buscar professor"
                        />
                    </label>
                    <div className="an-segmentado" role="group" aria-label="Ordenar por">
                        <button type="button" aria-pressed={ordem === "emprestimos"} onClick={() => setOrdem("emprestimos")}>
                            Todos <span className="an-seg-num">{inteiro(todos.length)}</span>
                        </button>
                        <button type="button" aria-pressed={ordem === "atrasos"} onClick={() => setOrdem("atrasos")}>
                            Com atraso <span className="an-seg-num">{inteiro(comAtrasos)}</span>
                        </button>
                    </div>
                </div>
                <div className="an-ranking">
                    <div className="an-ranking-cabecalho" aria-hidden="true">
                        <span className="an-ranking-nome">Professor</span>
                        <span>{ordem === "atrasos" ? "Atrasos" : "Empréstimos"}</span>
                        <span className="an-ranking-lateral">{ordem === "atrasos" ? "Taxa" : "Itens"}</span>
                    </div>
                    {linhas.length === 0 ? (
                        <Vazio>Ninguém com esse nome no período</Vazio>
                    ) : (
                        <ul>
                            {visiveis.map((p) => {
                                const valor = ordem === "atrasos" ? p.atrasos : p.emprestimos;
                                return (
                                    <li key={p.chave}>
                                        <button
                                            type="button"
                                            className={[
                                                "an-ranking-linha",
                                                ordem === "atrasos" ? "an-ranking-alerta" : "",
                                                ordem === "atrasos" && p.aindaFora > 0 ? "an-ranking-problema" : "",
                                            ].join(" ")}
                                            onClick={() => ir({ tipo: "professor", chave: p.chave })}
                                        >
                                            <span className="an-ranking-nome">
                                                {ordem === "atrasos" && p.aindaFora > 0 && (
                                                    <span className="an-marcador" aria-hidden="true">
                                                        !
                                                    </span>
                                                )}
                                                {p.nome}
                                            </span>
                                            <span className="an-ranking-valor">{inteiro(valor)}</span>
                                            <span className="an-ranking-lateral">
                                                {ordem === "atrasos" ? parte(p.atrasos, p.fechados) : inteiro(p.itens)}
                                            </span>
                                            <span className="an-trilho" aria-hidden="true">
                                                <span style={{ width: `${Math.max(1.5, (100 * valor) / maior)}%` }} />
                                            </span>
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </div>
                {mais}
            </div>
        </>
    );
}

// ---------------------------------------------------------------
// Equipamentos
// ---------------------------------------------------------------

function SituacaoAgora({ equipamento }: { equipamento: EquipamentoAgora }) {
    const { emprestimo } = equipamento;
    if (equipamento.situacao === "livre") return <span className="an-popup-situacao">Livre agora</span>;
    if (equipamento.situacao === "indisponivel") {
        return (
            <span className="an-popup-situacao">
                <SeloEstado nome={equipamento.estado ?? "Indisponível"} cor={(equipamento.cor ?? "cinza") as CorEstado} />
            </span>
        );
    }
    const atrasado = equipamento.situacao === "atrasado";
    return (
        <span className={atrasado ? "an-popup-situacao an-popup-situacao-atraso" : "an-popup-situacao an-popup-situacao-uso"}>
            {atrasado && <span className="an-marcador" aria-hidden="true">!</span>}
            {atrasado ? "Atrasado" : "Em uso"} · com <BotaoProfessor nome={emprestimo!.professor} />
            {emprestimo!.dias === 0 ? " desde hoje" : ` há ${plural(emprestimo!.dias, "dia", "dias")}`}
            <LinkEmprestimo id={emprestimo!.id} />
        </span>
    );
}

function DetalheEquipamento({ tipo, id }: { tipo: Tipo; id: number }) {
    const dados = useDados();
    const { ir } = useDetalhes();
    const equipamento = dados.equipamentos.find((e) => e.tipo === tipo && e.id === id);
    const d = detalharEquipamento(dados.agenda, dados.janela, tipo, id, dados.hoje);
    const nome = equipamento ? nomeEquipamento(tipo, equipamento.numero) : NOME_TIPO[tipo][0];

    return (
        <>
            <Cabecalho
                titulo={
                    <>
                        {nome}
                        {equipamento?.estado && equipamento.situacao !== "indisponivel" && (
                            <SeloEstado nome={equipamento.estado} cor={(equipamento.cor ?? "cinza") as CorEstado} />
                        )}
                    </>
                }
                sub={subPeriodo(dados)}
            />
            <div className="an-popup-corpo">
                {equipamento && (
                    <div className="an-popup-agora">
                        <SituacaoAgora equipamento={equipamento} />
                        {equipamento.bloqueia && (
                            <Link href="/admin/equipamentos" className="an-acao">
                                Gerenciar
                            </Link>
                        )}
                    </div>
                )}
                <Numeros
                    itens={[
                        { rotulo: "Saídas", valor: inteiro(d.saidas) },
                        {
                            rotulo: "Dias usados",
                            valor: inteiro(d.diasUsados),
                            sub: `de ${inteiro(dados.diasNoPeriodo)}`,
                            dica: "Dias do período em que o equipamento saiu pelo menos uma vez.",
                        },
                        { rotulo: "Devolvido no dia", valor: d.mesmoDia === null ? "—" : porcentagem(d.mesmoDia) },
                        { rotulo: "Atrasos", valor: inteiro(d.atrasos), problema: d.atrasos > 0 },
                    ]}
                />
                {d.professores.length > 0 && (
                    <Secao titulo="Quem mais usa">
                        <ul className="an-chips">
                            {d.professores.slice(0, 6).map((p) => (
                                <li key={p.chave}>
                                    <button type="button" className="an-hist-item an-popup-chip" onClick={() => ir({ tipo: "professor", chave: p.chave })}>
                                        {p.nome}
                                        <small>×{inteiro(p.vezes)}</small>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </Secao>
                )}
                <Secao titulo="Saídas" contador={inteiro(d.saidas)}>
                    {d.usos.length === 0 ? (
                        <Vazio>Não saiu no período</Vazio>
                    ) : (
                        <ListaItens itens={d.usos} comEquipamento={false} texto={(item) => dicaItem(item).split(" · ").slice(1).join(" · ")} />
                    )}
                </Secao>
            </div>
        </>
    );
}

function DetalheFrota({ situacao, tipo }: { situacao: SituacaoFrota; tipo?: Tipo }) {
    const dados = useDados();
    const { ir } = useDetalhes();
    const parados = new Set(dados.parados.map((p) => `${p.tipo}-${p.id}`));
    const lista = dados.equipamentos.filter((e) => {
        if (tipo && e.tipo !== tipo) return false;
        if (situacao === "fora") return e.situacao === "em-uso" || e.situacao === "atrasado";
        if (situacao === "parado") return parados.has(`${e.tipo}-${e.id}`);
        return e.situacao === situacao;
    });
    // Atrasados primeiro, depois o que saiu há mais tempo.
    const comEmprestimo = situacao === "fora" || situacao === "em-uso" || situacao === "atrasado";
    if (comEmprestimo) lista.sort((a, b) => b.emprestimo!.dias - a.emprestimo!.dias);
    const titulo = `${NOME_SITUACAO[situacao]}${tipo ? ` · ${NOME_TIPO[tipo][1].toLowerCase()}` : ""}`;
    const grupos = (["notebook", "celular"] as const)
        .map((t) => ({ tipo: t, itens: lista.filter((e) => e.tipo === t) }))
        .filter((g) => g.itens.length > 0);

    return (
        <>
            <Cabecalho titulo={titulo} sub={situacao === "parado" ? `Livres e sem saída · ${subPeriodo(dados)}` : "Agora"} />
            <div className="an-popup-corpo">
                <Numeros
                    itens={grupos.map((g) => ({
                        rotulo: NOME_TIPO[g.tipo][1],
                        valor: inteiro(g.itens.length),
                        sub: `de ${inteiro(dados.equipamentos.filter((e) => e.tipo === g.tipo).length)}`,
                    }))}
                />
                {lista.length === 0 && <Vazio>Nenhum equipamento</Vazio>}
                {grupos.map((g) => (
                    <Secao key={g.tipo} titulo={NOME_TIPO[g.tipo][1]} contador={inteiro(g.itens.length)}>
                        {comEmprestimo ? (
                            <ul className="an-popup-lista">
                                {g.itens.map((e) => (
                                    <li key={e.id}>
                                        <span className="an-hist-itens an-hist-itens-fixo">
                                            <button
                                                type="button"
                                                className={`an-hist-item an-hist-item-${e.situacao === "atrasado" ? "atrasado" : "em-uso"}`}
                                                onClick={() => ir({ tipo: "equipamento", tipoEq: e.tipo, id: e.id })}
                                            >
                                                {e.numero}
                                                {e.situacao === "atrasado" && <span className="an-marcador" aria-hidden="true">!</span>}
                                            </button>
                                        </span>
                                        <BotaoProfessor nome={e.emprestimo!.professor} />
                                        <span className={e.situacao === "atrasado" ? "an-hist-status an-hist-status-atraso" : "an-hist-status"}>
                                            {e.emprestimo!.dias === 0 ? "Desde hoje" : `${diaMes(e.emprestimo!.data)} · ${plural(e.emprestimo!.dias, "dia", "dias")}`}
                                        </span>
                                        <LinkEmprestimo id={e.emprestimo!.id} />
                                    </li>
                                ))}
                            </ul>
                        ) : situacao === "indisponivel" ? (
                            <ul className="an-popup-lista">
                                {g.itens.map((e) => (
                                    <li key={e.id}>
                                        <button
                                            type="button"
                                            className="an-popup-link an-popup-professor"
                                            onClick={() => ir({ tipo: "equipamento", tipoEq: e.tipo, id: e.id })}
                                        >
                                            {nomeEquipamento(e.tipo, e.numero)}
                                        </button>
                                        <SeloEstado nome={e.estado ?? "Indisponível"} cor={(e.cor ?? "cinza") as CorEstado} />
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <ul className="an-chips">
                                {g.itens.map((e) => {
                                    const Icone = ICONE_TIPO[e.tipo];
                                    return (
                                        <li key={e.id}>
                                            <button
                                                type="button"
                                                className="an-hist-item an-popup-chip"
                                                onClick={() => ir({ tipo: "equipamento", tipoEq: e.tipo, id: e.id })}
                                            >
                                                <Icone size={13} aria-hidden="true" />
                                                {e.numero}
                                            </button>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </Secao>
                ))}
                {situacao === "indisponivel" && lista.length > 0 && (
                    <Link href="/admin/equipamentos" className="an-ver-periodo">
                        Gerenciar equipamentos
                    </Link>
                )}
            </div>
        </>
    );
}

// ---------------------------------------------------------------
// Horário e tempo até devolver
// ---------------------------------------------------------------

function DetalheHora({ hora }: { hora: number }) {
    const dados = useDados();
    const todos = itensNaJanela(dados.agenda, dados.janela);
    const devolvidos = todos.filter((item) => item.devolvidoHora !== null);
    const itens = devolvidos
        .filter((item) => item.devolvidoHora === hora)
        .sort((a, b) => b.devolvidoData!.localeCompare(a.devolvidoData!) || (b.devolvidoHorario ?? "").localeCompare(a.devolvidoHorario ?? ""));
    const depois = itens.filter((item) => item.situacao === "depois").length;
    return (
        <>
            <Cabecalho titulo={`Devolvidos entre ${hora}h e ${hora + 1}h`} sub={subPeriodo(dados)} />
            <div className="an-popup-corpo">
                <Numeros
                    itens={[
                        { rotulo: "Itens", valor: inteiro(itens.length), sub: `${parte(itens.length, devolvidos.length)} das devoluções` },
                        { rotulo: "Professores", valor: inteiro(new Set(itens.map((i) => chaveProfessor(i.professor))).size) },
                        { rotulo: "Voltaram outro dia", valor: inteiro(depois), problema: depois > 0, dica: "Devolvidos nesse horário, mas num dia depois do empréstimo." },
                    ]}
                />
                <Secao titulo="Devoluções" contador={inteiro(itens.length)}>
                    {itens.length === 0 ? (
                        <Vazio>Nenhuma devolução nesse horário</Vazio>
                    ) : (
                        <ListaItens
                            itens={itens}
                            texto={(item) =>
                                item.situacao === "depois" ? `Voltou ${diaMes(item.devolvidoData!)} ${item.devolvidoHorario ?? ""}` : `Devolvido ${item.devolvidoHorario ?? ""}`
                            }
                        />
                    )}
                </Secao>
            </div>
        </>
    );
}

function DetalheFaixa({ faixa }: { faixa: FaixaTempo }) {
    const dados = useDados();
    const todos = itensNaJanela(dados.agenda, dados.janela);
    const comFaixa = todos.filter((item) => faixaDoItem(item) !== null);
    const itens = todos.filter((item) => faixaDoItem(item) === faixa);
    // Os mais demorados primeiro (atraso é o que interessa); no mesmo dia, os mais recentes.
    if (faixa !== "mesmo") itens.sort((a, b) => b.diasAtraso - a.diasAtraso || b.data.localeCompare(a.data));
    const professores = new Set(itens.map((i) => chaveProfessor(i.professor))).size;
    const problema = faixa === "fora";
    return (
        <>
            <Cabecalho titulo={NOME_FAIXA[faixa]} sub={subPeriodo(dados)} />
            <div className="an-popup-corpo">
                <Numeros
                    itens={[
                        { rotulo: "Itens", valor: inteiro(itens.length), problema: problema && itens.length > 0, sub: `${parte(itens.length, comFaixa.length)} do período` },
                        { rotulo: "Professores", valor: inteiro(professores) },
                        ...(faixa !== "mesmo" && itens.length > 0
                            ? [{ rotulo: faixa === "fora" ? "Fora há mais tempo" : "Maior atraso", valor: plural(Math.max(...itens.map((i) => i.diasAtraso)), "dia", "dias") }]
                            : []),
                    ]}
                />
                <Secao titulo="Itens" contador={inteiro(itens.length)}>
                    {itens.length === 0 ? (
                        <Vazio>Nenhum item</Vazio>
                    ) : (
                        <ListaItens
                            itens={itens}
                            texto={(item) =>
                                item.situacao === "atrasado"
                                    ? `Fora há ${plural(item.diasAtraso, "dia", "dias")}`
                                    : item.situacao === "depois"
                                      ? `Voltou ${diaMes(item.devolvidoData!)} · ${plural(item.diasAtraso, "dia", "dias")}`
                                      : `Devolvido ${item.devolvidoHorario ?? ""}`
                            }
                        />
                    )}
                </Secao>
            </div>
        </>
    );
}
