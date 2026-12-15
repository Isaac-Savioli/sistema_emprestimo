"use client";

// Tela de analytics (skill dashboard-design). Desvios do padrão da skill, de propósito:
// - Segue os tokens e componentes do projeto (globals.css), que valem mais que o estilo padrão da skill.
// - Sem tema escuro: o sistema inteiro é claro; um painel escuro sozinho destoaria.
// - Período por botões (7/30/90/Tudo) em vez de calendário: os dados só têm a data do empréstimo e
//   os quatro períodos já vêm calculados do servidor, então trocar é instantâneo.
// - "Agora" (frota e atrasados) não depende do período: é a situação deste momento.
// - Tudo que mostra um número abre o detalhe dele num popup (Detalhes.tsx). Os indicadores
//   do topo são a exceção: eles escolhem o que o gráfico mostra, e o gráfico abre o detalhe.

import { useState, type ComponentType } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight, CalendarCheck, CircleCheck, ClipboardList, ExternalLink, Laptop, Users } from "lucide-react";
import {
    META_MESMO_DIA,
    PERIODOS,
    ROTULO_PERIODO,
    type Analytics,
    type AnalyticsPeriodo,
    type Atrasado,
    type ChaveMetrica,
    type ChavePeriodo,
    type Comparacao,
    type FrotaTipo,
    type Tipo,
    chaveProfessor,
    type FaixaTempo,
} from "@/lib/analytics-calculo";
import Detalhes, { useDetalhes } from "./Detalhes";
import SeloEstado from "@/components/admin/SeloEstado";
import type { CorEstado } from "@/lib/tipos";
import AoVivo from "./AoVivo";
import Dica from "./Dica";
import GraficoBarras from "./GraficoBarras";
import MapaEquipamentos, { LegendaMapa } from "./MapaEquipamentos";
import Ranking from "./Ranking";
import { decimal, diaLongo, diaMes, inteiro, intervalo, parte, plural, porcentagem } from "./formato";

export type Aba = "geral" | "equipamentos";

/** A página completa não tem 7 dias: seria o mesmo que o mapa de 10 dias desta aba. */
const PERIODOS_PAGINA = PERIODOS.filter((chave) => chave !== "7");

type Props = {
    dados: Analytics;
    periodoInicial: ChavePeriodo;
    abaInicial: Aba;
    versao: string;
    atualizadoEm: string;
};

const NOME_TIPO: Record<Tipo, [string, string]> = {
    notebook: ["Notebook", "Notebooks"],
    celular: ["Celular", "Celulares"],
};

export default function PainelAnalytics({ dados, periodoInicial, abaInicial, versao, atualizadoEm }: Props) {
    const [periodo, setPeriodo] = useState(periodoInicial);
    const [aba, setAba] = useState(abaInicial);
    const [metrica, setMetrica] = useState<ChaveMetrica>("emprestimos");
    const atual = dados.periodos[periodo];

    // O endereço acompanha a escolha (dá para salvar ou mandar o link), sem recarregar.
    function atualizarEndereco(novoPeriodo: ChavePeriodo, novaAba: Aba) {
        const parametros = new URLSearchParams();
        if (novoPeriodo !== "30") parametros.set("periodo", novoPeriodo);
        if (novaAba !== "geral") parametros.set("aba", novaAba);
        const busca = parametros.toString();
        window.history.replaceState(null, "", busca ? `?${busca}` : window.location.pathname);
    }

    function escolherPeriodo(novo: ChavePeriodo) {
        setPeriodo(novo);
        atualizarEndereco(novo, aba);
    }

    function escolherAba(nova: Aba) {
        setAba(nova);
        atualizarEndereco(periodo, nova);
    }

    return (
        <Detalhes
            dados={{
                agenda: dados.agenda,
                janela: { inicio: atual.inicio, fim: atual.fim },
                rotulo: ROTULO_PERIODO[atual.chave],
                diasNoPeriodo: atual.diasNoPeriodo,
                hoje: dados.agora.hoje,
                equipamentos: dados.agora.equipamentos,
                parados: atual.parados.map((linha) => ({ tipo: linha.tipo, id: linha.id })),
            }}
        >
        <main className="pagina an-pagina" aria-labelledby="titulo-analytics">
            <header className="an-topo">
                <div>
                    <Link href="/admin" className="voltar">
                        <ArrowLeft size={18} aria-hidden="true" />
                        Painel administrativo
                    </Link>
                    <h1 id="titulo-analytics">Analytics</h1>
                </div>
                <div className="an-controles">
                    {aba === "equipamentos" ? (
                        // Na aba Equipamentos o período abre a página completa (agenda do período inteiro e histórico).
                        <nav className="an-segmentado" aria-label="Abrir o período completo">
                            {PERIODOS_PAGINA.map((chave) => (
                                <Link
                                    key={chave}
                                    href={`/admin/analytics/equipamentos?periodo=${chave}`}
                                    aria-current={chave === periodo ? "true" : undefined}
                                    data-dica={`Abre a agenda e o histórico de ${ROTULO_PERIODO[chave].toLowerCase()}`}
                                >
                                    {ROTULO_PERIODO[chave]}
                                </Link>
                            ))}
                        </nav>
                    ) : (
                        <div className="an-segmentado" role="group" aria-label="Período">
                            {PERIODOS.map((chave) => (
                                <button
                                    key={chave}
                                    type="button"
                                    aria-pressed={chave === periodo}
                                    onClick={() => escolherPeriodo(chave)}
                                >
                                    {ROTULO_PERIODO[chave]}
                                </button>
                            ))}
                        </div>
                    )}
                    <AoVivo versao={versao} atualizadoEm={atualizadoEm} />
                </div>
            </header>

            <div className="an-subtopo">
                <div className="an-segmentado" role="group" aria-label="Visão">
                    <button type="button" aria-pressed={aba === "geral"} onClick={() => escolherAba("geral")}>
                        Visão geral
                    </button>
                    <button type="button" aria-pressed={aba === "equipamentos"} onClick={() => escolherAba("equipamentos")}>
                        Equipamentos
                    </button>
                </div>
                <span
                    className="an-periodo-texto"
                    tabIndex={0}
                    data-dica="Dias de segunda a sexta. Fim de semana só entra se tiver empréstimo."
                >
                    {intervalo(atual.inicio, atual.fim)} · {plural(atual.diasNoPeriodo, "dia letivo", "dias letivos")}
                </span>
            </div>

            {aba === "geral" ? (
                <VisaoGeral dados={dados} atual={atual} metrica={metrica} aoEscolherMetrica={setMetrica} />
            ) : (
                <VisaoEquipamentos dados={dados} atual={atual} />
            )}

            <Dica />
        </main>
        </Detalhes>
    );
}

// ---------------------------------------------------------------
// Visão geral
// ---------------------------------------------------------------

type Indicador = {
    chave: ChaveMetrica;
    rotulo: string;
    Icone: ComponentType<{ size?: number; "aria-hidden"?: boolean }>;
    dica: (periodo: AnalyticsPeriodo) => string;
    titulo: [string, string];
};

const INDICADORES: Indicador[] = [
    {
        chave: "emprestimos",
        rotulo: "Empréstimos",
        Icone: ClipboardList,
        dica: () => "Empréstimos registrados no período, pela data do empréstimo.",
        titulo: ["Empréstimos por dia letivo", "Empréstimos por semana"],
    },
    {
        chave: "itens",
        rotulo: "Itens emprestados",
        Icone: Laptop,
        dica: (p) =>
            `Cada equipamento que saiu conta uma vez, incluindo adições e trocas. ${inteiro(p.resumo.notebooks)} notebooks e ${inteiro(
                p.resumo.celulares
            )} celulares.`,
        titulo: ["Itens emprestados por dia letivo", "Itens emprestados por semana"],
    },
    {
        chave: "professores",
        rotulo: "Professores",
        Icone: Users,
        dica: () => "Professores diferentes que pegaram equipamento. Grafias diferentes do mesmo nome contam juntas.",
        titulo: ["Professores por dia letivo", "Professores por semana"],
    },
    {
        chave: "mesmoDia",
        rotulo: "Devolvidos no dia",
        Icone: CalendarCheck,
        dica: () =>
            `Itens devolvidos no mesmo dia do empréstimo. Hoje não entra porque o dia ainda não acabou. Meta: ${META_MESMO_DIA}%.`,
        titulo: ["Devolvidos no mesmo dia, por dia letivo", "Devolvidos no mesmo dia, por semana"],
    },
];

function valorIndicador(periodo: AnalyticsPeriodo, chave: ChaveMetrica) {
    if (chave === "mesmoDia") return periodo.total.mesmoDia === null ? "—" : porcentagem(periodo.total.mesmoDia);
    return inteiro(periodo.total[chave]);
}

/** Variação contra os mesmos dias letivos logo antes. Volume é neutro (cinza); a taxa fica verde ou vermelha. */
function Variacao({ chave, comparacao, inicio }: { chave: ChaveMetrica; comparacao: Comparacao | null; inicio: string }) {
    if (!comparacao) return <span className="an-delta">desde {diaMes(inicio)}</span>;
    if (comparacao.dias === 0) return <span className="an-delta">—</span>;

    const { atual, anterior, dias } = comparacao;
    const lado = plural(dias, "dia letivo", "dias letivos");

    if (chave === "mesmoDia") {
        if (anterior.itens === 0) return <span className="an-delta">sem dados antes</span>;
        if (atual.mesmoDia === null || anterior.mesmoDia === null) return <span className="an-delta">—</span>;
        const dica = `${porcentagem(atual.mesmoDia)} nos ${lado} fechados · ${porcentagem(anterior.mesmoDia)} nos ${lado} anteriores`;
        // Base pequena: diz quanto era, sem alarde.
        if (anterior.mesmoDiaBase < 5 || atual.mesmoDiaBase < 5) {
            return (
                <span className="an-delta" tabIndex={0} data-dica={dica}>
                    antes {porcentagem(anterior.mesmoDia)}
                </span>
            );
        }
        const pontos = Math.round(atual.mesmoDia - anterior.mesmoDia);
        if (pontos === 0) return <span className="an-delta" tabIndex={0} data-dica={dica}>±0 p.p.</span>;
        return (
            <span className="an-delta" tabIndex={0} data-dica={dica}>
                <b className={pontos > 0 ? "an-sobe" : "an-desce"}>
                    {pontos > 0 ? "▲" : "▼"} {Math.abs(pontos)} p.p.
                </b>
                vs anterior
            </span>
        );
    }

    const agora = atual[chave];
    const antes = anterior[chave];
    // Nenhum registro antes do período (ex.: 90 dias logo no início do uso do sistema).
    if (anterior.itens === 0) return <span className="an-delta">sem dados antes</span>;
    const dica = `${inteiro(agora)} nos ${lado} fechados · ${inteiro(antes)} nos ${lado} anteriores`;
    if (antes < 5) {
        return (
            <span className="an-delta" tabIndex={0} data-dica={dica}>
                antes {inteiro(antes)}
            </span>
        );
    }
    const pct = Math.round((100 * (agora - antes)) / antes);
    if (pct === 0) return <span className="an-delta" tabIndex={0} data-dica={dica}>±0%</span>;
    return (
        <span className="an-delta" tabIndex={0} data-dica={dica}>
            <b>
                {pct > 0 ? "▲" : "▼"} {Math.abs(pct) > 999 ? "999+" : Math.abs(pct)}%
            </b>
            vs anterior
        </span>
    );
}

function VisaoGeral({
    dados,
    atual,
    metrica,
    aoEscolherMetrica,
}: {
    dados: Analytics;
    atual: AnalyticsPeriodo;
    metrica: ChaveMetrica;
    aoEscolherMetrica: (chave: ChaveMetrica) => void;
}) {
    const { abrir } = useDetalhes();
    const indicador = INDICADORES.find((i) => i.chave === metrica)!;
    const { resumo } = atual;
    const totalItensTipo = resumo.notebooks + resumo.celulares;
    const totalHoras = atual.horasDevolucao.reduce((soma, h) => soma + h.itens, 0);
    const maiorHora = Math.max(0, ...atual.horasDevolucao.map((h) => h.itens));
    const totalTempo = atual.tempoDevolucao.reduce((soma, faixa) => soma + faixa.itens, 0);

    return (
        <div className="an-conteudo">
            <section className="cartao an-principal" aria-label="Indicadores do período">
                <div className="an-kpis">
                    {INDICADORES.map(({ chave, rotulo, Icone, dica }) => (
                        <button
                            key={chave}
                            type="button"
                            className="an-kpi"
                            aria-pressed={chave === metrica}
                            onClick={() => aoEscolherMetrica(chave)}
                            data-dica={dica(atual)}
                        >
                            <span className="an-kpi-interno">
                                <span className="an-kpi-rotulo">
                                    {rotulo}
                                    <span className="an-icone">
                                        <Icone size={16} aria-hidden={true} />
                                    </span>
                                </span>
                                <span className="an-kpi-valor">{valorIndicador(atual, chave)}</span>
                                <Variacao chave={chave} comparacao={atual.comparacao} inicio={atual.inicio} />
                            </span>
                        </button>
                    ))}
                </div>

                <div className="an-principal-grafico">
                    <h2 className="an-titulo-grafico">{indicador.titulo[atual.agrupamento === "dia" ? 0 : 1]}</h2>
                    <GraficoBarras
                        barras={atual.barras}
                        metrica={metrica}
                        agrupamento={atual.agrupamento}
                        aoEscolher={(barra) =>
                            abrir(
                                atual.agrupamento === "dia"
                                    ? { tipo: "dia", data: barra.inicio }
                                    : { tipo: "semana", inicio: barra.inicio, fim: barra.fim }
                            )
                        }
                    />
                    <ul className="an-resumo">
                        <li tabIndex={0} data-dica="Empréstimos por dia letivo no período.">
                            Média por dia <b>{decimal(resumo.mediaPorDia)}</b>
                        </li>
                        {resumo.pico && (
                            <li>
                                <button
                                    type="button"
                                    className="an-resumo-botao"
                                    data-dica={`${atual.agrupamento === "dia" ? "Dia" : "Semana"} com mais empréstimos: ${
                                        atual.agrupamento === "dia" ? diaLongo(resumo.pico.inicio) : intervalo(resumo.pico.inicio, resumo.pico.fim)
                                    }. Ver os empréstimos.`}
                                    onClick={() =>
                                        abrir(
                                            atual.agrupamento === "dia"
                                                ? { tipo: "dia", data: resumo.pico!.inicio }
                                                : { tipo: "semana", inicio: resumo.pico!.inicio, fim: resumo.pico!.fim }
                                        )
                                    }
                                >
                                    Pico <b>{inteiro(resumo.pico.valor)}</b>
                                    <span>{diaMes(resumo.pico.inicio)}</span>
                                </button>
                            </li>
                        )}
                        {resumo.itensPorEmprestimo !== null && (
                            <li tabIndex={0} data-dica="Média de equipamentos em cada empréstimo.">
                                Itens por empréstimo <b>{decimal(resumo.itensPorEmprestimo)}</b>
                            </li>
                        )}
                        {totalItensTipo > 0 && (
                            <li
                                tabIndex={0}
                                data-dica={`${inteiro(resumo.notebooks)} notebooks e ${inteiro(resumo.celulares)} celulares emprestados no período.`}
                            >
                                Notebooks <b>{parte(resumo.notebooks, totalItensTipo)}</b>
                                <span>celulares {parte(resumo.celulares, totalItensTipo)}</span>
                            </li>
                        )}
                    </ul>
                </div>
            </section>

            {/* Frota e atrasados num cartão só: são a mesma pergunta ("e agora?") e,
                separados, o de atrasados ficava meio vazio ao lado da frota. */}
            <div className="cartao an-agora">
                <Frota frota={dados.agora.frota} />
                <section className="an-agora-secao an-agora-atrasados" aria-labelledby="titulo-atrasados">
                    <header className="an-cartao-cabecalho">
                        <h2 id="titulo-atrasados">Atrasados</h2>
                        {dados.agora.atrasados.length > 0 && (
                            <span className="an-contador-problema">{dados.agora.atrasados.length}</span>
                        )}
                    </header>
                    <ListaAtrasados atrasados={dados.agora.atrasados} />
                </section>
            </div>

            <div className="an-paineis an-paineis-2">
                <section className="cartao an-cartao" aria-labelledby="titulo-professores">
                    <header className="an-cartao-cabecalho">
                        <h2 id="titulo-professores">Professores</h2>
                    </header>
                    {atual.professores.linhas.length === 0 ? (
                        <p className="an-vazio-linha">Sem empréstimos no período</p>
                    ) : (
                        <Ranking
                            cabecalho={["Professor", "Empréstimos"]}
                            aoEscolher={(nome) => abrir({ tipo: "professor", chave: chaveProfessor(nome) })}
                            aoVerTodos={() => abrir({ tipo: "professores", ordem: "emprestimos" })}
                            total={atual.professores.emprestimos}
                            linhas={atual.professores.linhas.map((linha) => ({
                                chave: linha.nome,
                                nome: linha.nome,
                                valor: linha.valor,
                                dica: `${linha.nome} · ${plural(linha.valor, "empréstimo", "empréstimos")} · ${linha.detalhe} · ${parte(
                                    linha.valor,
                                    atual.professores.emprestimos
                                )} do período`,
                            }))}
                            rodape={`Ver todos · ${plural(atual.professores.total, "professor", "professores")}`}
                        />
                    )}
                </section>

                <ProfessoresComAtraso atual={atual} />
            </div>

            <div className="an-paineis an-paineis-3">
                <section className="cartao an-cartao" aria-labelledby="titulo-horario">
                    <header className="an-cartao-cabecalho">
                        <h2 id="titulo-horario">Horário de devolução</h2>
                    </header>
                    <div className="an-horas" role="group" aria-label="Itens devolvidos por hora do dia">
                        {atual.horasDevolucao.map((hora) => {
                            const pico = hora.itens > 0 && hora.itens === maiorHora;
                            return (
                                <button
                                    key={hora.hora}
                                    type="button"
                                    className={pico ? "an-hora an-hora-pico" : "an-hora"}
                                    onClick={() => abrir({ tipo: "hora", hora: hora.hora })}
                                    data-dica-valor={plural(hora.itens, "item", "itens")}
                                    data-dica={`Devolvidos entre ${hora.hora}h e ${hora.hora + 1}h · ${parte(hora.itens, totalHoras)}`}
                                    aria-label={`${hora.hora}h: ${plural(hora.itens, "item devolvido", "itens devolvidos")}`}
                                >
                                    <span className="an-hora-trilho">
                                        {hora.itens > 0 && (
                                            <span style={{ height: `${(100 * hora.itens) / Math.max(1, maiorHora)}%` }} />
                                        )}
                                    </span>
                                    <span className={hora.hora % 2 ? "an-hora-rotulo an-hora-impar" : "an-hora-rotulo"}>
                                        {hora.hora}h
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                </section>

                <section className="cartao an-cartao" aria-labelledby="titulo-semana">
                    <header className="an-cartao-cabecalho">
                        <h2 id="titulo-semana">Dia da semana</h2>
                    </header>
                    <Ranking
                        cabecalho={["Dia", "Média por dia"]}
                        aoEscolher={(chave) => abrir({ tipo: "diaSemana", numero: Number(chave) })}
                        total={atual.total.emprestimos}
                        linhas={atual.diasSemana.map((dia) => ({
                            chave: String(dia.dia),
                            nome: dia.nome,
                            valor: dia.media,
                            valorTexto: decimal(dia.media),
                            lateral: parte(dia.emprestimos, atual.total.emprestimos),
                            dica: `${dia.nome} · ${plural(dia.emprestimos, "empréstimo", "empréstimos")} em ${plural(
                                dia.ocorrencias,
                                dia.dia === 6 || dia.dia === 7 ? "dia" : "dia letivo",
                                dia.dia === 6 || dia.dia === 7 ? "dias" : "dias letivos"
                            )}`,
                        }))}
                    />
                </section>

                <section className="cartao an-cartao" aria-labelledby="titulo-tempo">
                    <header className="an-cartao-cabecalho">
                        <h2 id="titulo-tempo">Tempo até devolver</h2>
                    </header>
                    <Ranking
                        cabecalho={["Tempo", "Itens"]}
                        aoEscolher={(chave) => abrir({ tipo: "faixa", faixa: chave as FaixaTempo })}
                        total={totalTempo}
                        escala={Math.max(1, totalTempo)}
                        linhas={atual.tempoDevolucao.map((faixa) => ({
                            chave: faixa.chave,
                            nome: faixa.nome,
                            valor: faixa.itens,
                            problema: faixa.problema,
                            dica:
                                faixa.chave === "fora"
                                    ? "Itens de dias anteriores que ainda não voltaram."
                                    : faixa.chave === "mesmo"
                                      ? "Devolvidos no dia do empréstimo. Devoluções com data anterior ao empréstimo (data digitada errada) também contam aqui."
                                      : `Devolvidos ${faixa.nome.toLowerCase()} depois do empréstimo.`,
                        }))}
                    />
                </section>
            </div>
        </div>
    );
}

/** Quem mais devolve depois do dia: atraso é problema, então a barra é âmbar; "!" quando ainda há item fora. */
function ProfessoresComAtraso({ atual }: { atual: AnalyticsPeriodo }) {
    const { abrir } = useDetalhes();
    const { linhas, total } = atual.atrasosProfessores;
    return (
        <section className="cartao an-cartao" aria-labelledby="titulo-atraso-professores">
            <header className="an-cartao-cabecalho">
                <h2 id="titulo-atraso-professores">Professores com atraso</h2>
                {total > 0 && (
                    <span
                        className="an-cabecalho-valor"
                        tabIndex={0}
                        data-dica="Professores com pelo menos um item devolvido depois do dia do empréstimo (ou ainda fora), entre os que pegaram equipamento no período. Hoje não entra: o dia ainda não acabou."
                    >
                        <b>{inteiro(total)}</b> de {inteiro(atual.professores.total)}
                    </span>
                )}
            </header>
            {linhas.length === 0 ? (
                <p className="an-vazio-linha">
                    <CircleCheck size={16} aria-hidden="true" />
                    Nenhum atraso no período
                </p>
            ) : (
                <Ranking
                    cabecalho={["Professor", "Atrasos", "Taxa"]}
                    aoEscolher={(nome) => abrir({ tipo: "professor", chave: chaveProfessor(nome) })}
                    aoVerTodos={() => abrir({ tipo: "professores", ordem: "atrasos" })}
                    total={total}
                    linhas={linhas.map((linha) => ({
                        chave: linha.nome,
                        nome: linha.nome,
                        valor: linha.atrasos,
                        lateral: parte(linha.atrasos, linha.itens),
                        alerta: true,
                        problema: linha.aindaFora > 0,
                        dica: [
                            linha.nome,
                            `${inteiro(linha.atrasos)} de ${plural(linha.itens, "item", "itens")} não voltaram no dia`,
                            `maior atraso ${plural(linha.maiorAtraso, "dia", "dias")}`,
                            linha.aindaFora > 0 ? `${inteiro(linha.aindaFora)} ainda fora` : "",
                        ]
                            .filter(Boolean)
                            .join(" · "),
                    }))}
                    rodape={`Ver todos · ${plural(total, "professor", "professores")}`}
                />
            )}
        </section>
    );
}

// ---------------------------------------------------------------
// Partes da situação atual
// ---------------------------------------------------------------

const SITUACAO_SEGMENTO = { uso: "em-uso", atraso: "atrasado", livre: "livre", indisponivel: "indisponivel" } as const;

function Frota({ frota }: { frota: Record<Tipo, FrotaTipo> }) {
    const { abrir } = useDetalhes();
    const tipos = (["notebook", "celular"] as const).filter((tipo) => frota[tipo].total > 0);
    const soma = (campo: "emUso" | "atrasados" | "livres" | "indisponiveis") =>
        tipos.reduce((total, tipo) => total + frota[tipo][campo], 0);
    const total = tipos.reduce((t, tipo) => t + frota[tipo].total, 0);
    const fora = soma("emUso") + soma("atrasados");

    return (
        <section className="an-agora-secao" aria-labelledby="titulo-frota">
            <header className="an-cartao-cabecalho">
                <h2 id="titulo-frota">Equipamentos agora</h2>
                <button
                    type="button"
                    className="an-cabecalho-valor an-cabecalho-botao"
                    onClick={() => abrir({ tipo: "frota", situacao: "fora" })}
                    data-dica="Ver quem está com cada equipamento"
                >
                    <b>{inteiro(fora)}</b> de {inteiro(total)} fora
                </button>
            </header>
            <div className="an-frota">
                {tipos.map((tipo) => {
                    const dados = frota[tipo];
                    const partes = ([
                        { chave: "uso", nome: "Em uso", valor: dados.emUso },
                        { chave: "atraso", nome: "Atrasados", valor: dados.atrasados },
                        { chave: "livre", nome: "Livres", valor: dados.livres },
                        {
                            chave: "indisponivel",
                            nome: "Indisponíveis",
                            valor: dados.indisponiveis,
                            detalhe: dados.estados.map((estado) => `${estado.nome} ${estado.quantidade}`).join(" · "),
                        },
                    ] as { chave: keyof typeof SITUACAO_SEGMENTO; nome: string; valor: number; detalhe?: string }[]).filter((p) => p.valor > 0);
                    return (
                        <div key={tipo} className="an-frota-tipo">
                            <div className="an-frota-topo">
                                <span>{NOME_TIPO[tipo][1]}</span>
                                <span>
                                    {inteiro(dados.emUso + dados.atrasados)} de {inteiro(dados.total)}
                                </span>
                            </div>
                            <div className="an-segmentos" role="group" aria-label={NOME_TIPO[tipo][1]}>
                                {partes.map((p) => (
                                    <button
                                        key={p.chave}
                                        type="button"
                                        className={`an-seg an-seg-${p.chave}`}
                                        style={{ flex: p.valor }}
                                        onClick={() => abrir({ tipo: "frota", situacao: SITUACAO_SEGMENTO[p.chave], tipoEq: tipo })}
                                        data-dica-valor={`${inteiro(p.valor)} de ${inteiro(dados.total)}`}
                                        data-dica={`${NOME_TIPO[tipo][1]} · ${p.nome}${p.detalhe ? ` · ${p.detalhe}` : ""}`}
                                        aria-label={`${NOME_TIPO[tipo][1]} ${p.nome.toLowerCase()}: ${inteiro(p.valor)} de ${inteiro(dados.total)}`}
                                    />
                                ))}
                            </div>
                        </div>
                    );
                })}
            </div>
            <div className="an-legenda an-legenda-botoes">
                {(
                    [
                        ["uso", "Em uso", soma("emUso")],
                        ["atraso", "Atrasados", soma("atrasados")],
                        ["livre", "Livres", soma("livres")],
                        ["indisponivel", "Indisponíveis", soma("indisponiveis")],
                    ] as const
                ).map(([chave, nome, valor]) => (
                    <button key={chave} type="button" onClick={() => abrir({ tipo: "frota", situacao: SITUACAO_SEGMENTO[chave] })}>
                        <i className={`an-seg-${chave}`} />
                        {nome} <b>{inteiro(valor)}</b>
                    </button>
                ))}
            </div>
        </section>
    );
}

const LIMITE_ATRASADOS = 5;

function ListaAtrasados({ atrasados }: { atrasados: Atrasado[] }) {
    if (atrasados.length === 0) {
        return (
            <p className="an-vazio-linha">
                <CircleCheck size={16} aria-hidden="true" />
                Nenhum item atrasado
            </p>
        );
    }
    const visiveis = atrasados.slice(0, LIMITE_ATRASADOS);
    return (
        <>
            <ul className="an-atrasados">
                {visiveis.map((item) => (
                    <li key={`${item.tipo}-${item.numero}`}>
                        <Link
                            href={`/emprestimos/${item.emprestimoId}`}
                            className="an-atrasado"
                            target="_blank"
                            rel="noopener noreferrer"
                            data-dica={`Saiu em ${diaLongo(item.data)} com ${item.professor}. Abre o empréstimo numa nova guia.`}
                        >
                            <span className="an-atrasado-info">
                                <strong>
                                    {NOME_TIPO[item.tipo][0]} {item.numero}
                                </strong>
                                <span>
                                    {item.professor} · desde {diaMes(item.data)}
                                </span>
                            </span>
                            <span className="an-atrasado-dias">{plural(item.diasFora, "dia", "dias")}</span>
                            <ExternalLink size={15} aria-hidden="true" />
                            <span className="an-oculto">(abre numa nova guia)</span>
                        </Link>
                    </li>
                ))}
            </ul>
            {atrasados.length > LIMITE_ATRASADOS && (
                <Link href="/emprestimos" className="an-ver-todos">
                    + {plural(atrasados.length - LIMITE_ATRASADOS, "atrasado", "atrasados")}
                </Link>
            )}
        </>
    );
}

// ---------------------------------------------------------------
// Equipamentos
// ---------------------------------------------------------------

function VisaoEquipamentos({ dados, atual }: { dados: Analytics; atual: AnalyticsPeriodo }) {
    const { abrir } = useDetalhes();
    const { frota, atrasados, diasMapa, hoje } = dados.agora;
    const tipos = ["notebook", "celular"] as const;
    const total = tipos.reduce((t, tipo) => t + frota[tipo].total, 0);
    const fora = tipos.reduce((t, tipo) => t + frota[tipo].emUso + frota[tipo].atrasados, 0);
    const indisponiveis = atual.mapa.filter((linha) => linha.bloqueia && linha.situacao === "livre");
    const estados = tipos.flatMap((tipo) => frota[tipo].estados);
    const porEstado = new Map<string, number>();
    for (const estado of estados) porEstado.set(estado.nome, (porEstado.get(estado.nome) ?? 0) + estado.quantidade);
    const rotuloPeriodo = ROTULO_PERIODO[atual.chave];

    return (
        <div className="an-conteudo">
            <div className="an-cartoes-numero">
                <button
                    type="button"
                    className="cartao an-numero"
                    onClick={() => abrir({ tipo: "frota", situacao: "fora" })}
                    data-dica={tipos.map((tipo) => `${NOME_TIPO[tipo][1]}: ${frota[tipo].emUso + frota[tipo].atrasados} de ${frota[tipo].total}`).join(" · ")}
                >
                    <span className="an-numero-rotulo">Em uso agora</span>
                    <span className="an-numero-valor">
                        {inteiro(fora)}
                        <small>de {inteiro(total)}</small>
                    </span>
                </button>
                <button
                    type="button"
                    className={atrasados.length > 0 ? "cartao an-numero an-numero-problema" : "cartao an-numero"}
                    onClick={() => abrir({ tipo: "frota", situacao: "atrasado" })}
                    data-dica="Itens de dias anteriores que ainda não voltaram."
                >
                    <span className="an-numero-rotulo">
                        {atrasados.length > 0 && <span className="an-marcador" aria-hidden="true">!</span>}
                        Atrasados
                    </span>
                    <span className="an-numero-valor">{inteiro(atrasados.length)}</span>
                </button>
                <button
                    type="button"
                    className="cartao an-numero"
                    onClick={() => abrir({ tipo: "frota", situacao: "indisponivel" })}
                    data-dica={
                        porEstado.size > 0
                            ? [...porEstado.entries()].map(([nome, quantidade]) => `${nome} ${quantidade}`).join(" · ")
                            : "Nenhum equipamento num estado que bloqueia empréstimo."
                    }
                >
                    <span className="an-numero-rotulo">Indisponíveis</span>
                    <span className="an-numero-valor">{inteiro(indisponiveis.length)}</span>
                </button>
                <button
                    type="button"
                    className="cartao an-numero"
                    onClick={() => abrir({ tipo: "frota", situacao: "parado" })}
                    data-dica={`Livres para emprestar e sem nenhuma saída em ${rotuloPeriodo.toLowerCase()}.`}
                >
                    <span className="an-numero-rotulo">Parados · {rotuloPeriodo.toLowerCase()}</span>
                    <span className="an-numero-valor">{inteiro(atual.parados.length)}</span>
                </button>
            </div>

            <div className="an-linha-mapa">
                <section className="cartao an-cartao" aria-labelledby="titulo-mapa">
                    <header className="an-cartao-cabecalho an-cartao-cabecalho-quebra">
                        <h2 id="titulo-mapa">
                            Saídas por dia letivo
                            <span>últimos {diasMapa.length}</span>
                        </h2>
                        <LegendaMapa />
                    </header>
                    <MapaEquipamentos linhas={atual.mapa} dias={diasMapa} hoje={hoje} rotuloPeriodo={rotuloPeriodo} />
                    <Link
                        href={`/admin/analytics/equipamentos?periodo=${atual.chave === "7" ? "30" : atual.chave}`}
                        className="an-ver-periodo"
                    >
                        Agenda completa · {(atual.chave === "7" ? ROTULO_PERIODO["30"] : rotuloPeriodo).toLowerCase()}
                        <ArrowUpRight size={15} aria-hidden="true" />
                    </Link>
                </section>

                <section className="cartao an-cartao an-atencao" aria-labelledby="titulo-atencao">
                    <header className="an-cartao-cabecalho">
                        <h2 id="titulo-atencao">Precisa de atenção</h2>
                    </header>

                    <div className="an-atencao-grupo">
                        <h3>
                            Atrasados
                        </h3>
                        <ListaAtrasados atrasados={atrasados} />
                    </div>

                    <div className="an-atencao-grupo">
                        <h3>
                            Indisponíveis
                            {indisponiveis.length > 0 && (
                                <Link href="/admin/equipamentos" className="an-acao">
                                    Gerenciar
                                </Link>
                            )}
                        </h3>
                        {indisponiveis.length === 0 ? (
                            <p className="an-vazio-linha">Nenhum</p>
                        ) : (
                            <ul className="an-indisponiveis">
                                {indisponiveis.map((linha) => (
                                    <li key={`${linha.tipo}-${linha.id}`}>
                                        <button
                                            type="button"
                                            className="an-popup-link"
                                            onClick={() => abrir({ tipo: "equipamento", tipoEq: linha.tipo, id: linha.id })}
                                        >
                                            {NOME_TIPO[linha.tipo][0]} {linha.numero}
                                        </button>
                                        <SeloEstado nome={linha.estado ?? "Indisponível"} cor={(linha.cor ?? "cinza") as CorEstado} />
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>

                    <div className="an-atencao-grupo">
                        <h3>
                            Parados · {rotuloPeriodo.toLowerCase()}
                        </h3>
                        {atual.parados.length === 0 ? (
                            <p className="an-vazio-linha">Nenhum</p>
                        ) : (
                            <ul className="an-chips">
                                {atual.parados.map((linha) => (
                                    <li key={`${linha.tipo}-${linha.id}`}>
                                        <button
                                            type="button"
                                            className="an-hist-item an-popup-chip"
                                            onClick={() => abrir({ tipo: "equipamento", tipoEq: linha.tipo, id: linha.id })}
                                        >
                                            {NOME_TIPO[linha.tipo][0]} {linha.numero}
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </section>
            </div>
        </div>
    );
}
