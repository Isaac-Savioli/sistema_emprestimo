"use client";

// Página completa de um período (aba Equipamentos > 30 dias, 90 dias ou Tudo). Desvios do padrão da skill:
// - Agenda com rolagem horizontal: no período inteiro são até ~65 dias letivos. Cada grupo
//   (notebooks, celulares) tem a sua barra de rolagem, e as duas andam juntas para as datas
//   ficarem alinhadas. Número e total ficam presos; a rolagem começa nos dias mais recentes.
// - Sem lista longa embaixo: clicar num dia (data ou célula) abre o popup daquele dia;
//   clicar no número do equipamento abre o histórico dele no período.
// - Sem "7 dias": seria o mesmo que o mapa de 10 dias da aba Equipamentos.

import { useEffect, useRef, type CSSProperties } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PERIODOS, ROTULO_PERIODO, diaDaSemana, type LinhaMapa, type PaginaEquipamentos, type Tipo } from "@/lib/analytics-calculo";
import AoVivo from "./AoVivo";
import Detalhes, { useDetalhes } from "./Detalhes";
import Dica from "./Dica";
import { LegendaMapa } from "./MapaEquipamentos";
import { diaCurto, diaLongo, inteiro, intervalo, plural } from "./formato";

type Props = {
    dados: PaginaEquipamentos;
    versao: string;
    atualizadoEm: string;
};

const NOME_TIPO: Record<Tipo, [string, string]> = {
    notebook: ["Notebook", "Notebooks"],
    celular: ["Celular", "Celulares"],
};

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

const PERIODOS_PAGINA = PERIODOS.filter((chave) => chave !== "7");

export default function AgendaEquipamentos({ dados, versao, atualizadoEm }: Props) {
    const voltar = `/admin/analytics?${new URLSearchParams(
        dados.chave === "30" ? { aba: "equipamentos" } : { periodo: dados.chave, aba: "equipamentos" }
    )}`;
    const parados = dados.linhas.filter((l) => !l.bloqueia && l.situacao === "livre" && l.usoPeriodo === 0);

    return (
        <Detalhes
            dados={{
                agenda: dados.agenda,
                janela: { inicio: dados.inicio, fim: dados.fim },
                rotulo: ROTULO_PERIODO[dados.chave],
                diasNoPeriodo: dados.dias.length,
                hoje: dados.hoje,
                equipamentos: dados.equipamentosAgora,
                parados: parados.map((l) => ({ tipo: l.tipo, id: l.id })),
            }}
        >
            <main className="pagina an-pagina" aria-labelledby="titulo-equipamentos">
                <header className="an-topo">
                    <div>
                        <Link href={voltar} className="voltar">
                            <ArrowLeft size={18} aria-hidden="true" />
                            Analytics
                        </Link>
                        <h1 id="titulo-equipamentos">Equipamentos</h1>
                    </div>
                    <div className="an-controles">
                        <nav className="an-segmentado" aria-label="Período">
                            {PERIODOS_PAGINA.map((chave) => (
                                <Link
                                    key={chave}
                                    href={`/admin/analytics/equipamentos?periodo=${chave}`}
                                    aria-current={chave === dados.chave ? "true" : undefined}
                                    replace
                                    scroll={false}
                                >
                                    {ROTULO_PERIODO[chave]}
                                </Link>
                            ))}
                        </nav>
                        <AoVivo versao={versao} atualizadoEm={atualizadoEm} />
                    </div>
                </header>

                <div className="an-subtopo">
                    <span
                        className="an-periodo-texto"
                        tabIndex={0}
                        data-dica="Dias de segunda a sexta. Fim de semana só entra se tiver empréstimo."
                    >
                        {intervalo(dados.inicio, dados.fim)} · {plural(dados.dias.length, "dia letivo", "dias letivos")}
                    </span>
                </div>

                <div className="an-conteudo">
                    <Resumo dados={dados} />

                    <section className="cartao an-cartao" aria-labelledby="titulo-agenda">
                        <header className="an-cartao-cabecalho an-cartao-cabecalho-quebra">
                            <h2 id="titulo-agenda">
                                Agenda
                                <span>{ROTULO_PERIODO[dados.chave].toLowerCase()}</span>
                            </h2>
                            <LegendaMapa />
                        </header>
                        <Grade dados={dados} />
                    </section>
                </div>

                <Dica />
            </main>
        </Detalhes>
    );
}

// ---------------------------------------------------------------
// Números do período (cada um abre o detalhe)
// ---------------------------------------------------------------

function Resumo({ dados }: { dados: PaginaEquipamentos }) {
    const { abrir } = useDetalhes();
    const { resumo } = dados;
    const rotulo = ROTULO_PERIODO[dados.chave].toLowerCase();
    const maisUsado = resumo.maisUsado ? dados.linhas.find((l) => l.tipo === resumo.maisUsado!.tipo && l.numero === resumo.maisUsado!.numero) : null;
    return (
        <div className="an-cartoes-numero an-cartoes-5">
            <div className="cartao an-numero" tabIndex={0} data-dica="Cada equipamento que saiu conta uma vez, incluindo adições e trocas.">
                <span className="an-numero-rotulo">Saídas</span>
                <span className="an-numero-valor">{inteiro(resumo.saidas)}</span>
            </div>
            <div className="cartao an-numero" tabIndex={0} data-dica={`Equipamentos que saíram pelo menos uma vez em ${rotulo}.`}>
                <span className="an-numero-rotulo">Usados</span>
                <span className="an-numero-valor">
                    {inteiro(resumo.usados)}
                    <small>de {inteiro(resumo.total)}</small>
                </span>
            </div>
            <button
                type="button"
                className="cartao an-numero"
                disabled={!maisUsado}
                onClick={() => maisUsado && abrir({ tipo: "equipamento", tipoEq: maisUsado.tipo, id: maisUsado.id })}
                data-dica="Equipamento com mais saídas no período. Ver o histórico dele."
            >
                <span className="an-numero-rotulo">
                    Mais usado
                    {resumo.maisUsado && <small>· {plural(resumo.maisUsado.saidas, "saída", "saídas")}</small>}
                </span>
                <span className="an-numero-valor">
                    {resumo.maisUsado ? `${NOME_TIPO[resumo.maisUsado.tipo][0]} ${resumo.maisUsado.numero}` : "—"}
                </span>
            </button>
            <button
                type="button"
                className="cartao an-numero"
                onClick={() => abrir({ tipo: "frota", situacao: "parado" })}
                data-dica={`Livres para emprestar e sem nenhuma saída em ${rotulo}.`}
            >
                <span className="an-numero-rotulo">Parados</span>
                <span className="an-numero-valor">{inteiro(resumo.parados)}</span>
            </button>
            <button
                type="button"
                className={resumo.atrasadosAgora > 0 ? "cartao an-numero an-numero-problema" : "cartao an-numero"}
                onClick={() => abrir({ tipo: "frota", situacao: "atrasado" })}
                data-dica="Itens de dias anteriores que ainda não voltaram (hoje, não só no período)."
            >
                <span className="an-numero-rotulo">
                    {resumo.atrasadosAgora > 0 && <span className="an-marcador" aria-hidden="true">!</span>}
                    Atrasados agora
                </span>
                <span className="an-numero-valor">{inteiro(resumo.atrasadosAgora)}</span>
            </button>
        </div>
    );
}

// ---------------------------------------------------------------
// Agenda: equipamentos × todos os dias do período
// ---------------------------------------------------------------

function nivel(saidas: number) {
    if (saidas === 0) return "an-nivel-0";
    if (saidas === 1) return "an-nivel-1";
    if (saidas === 2) return "an-nivel-2";
    return "an-nivel-3";
}

/** Faixas de mês para o cabeçalho: rótulo e quantas colunas ocupa. */
function faixasDeMes(dias: string[]) {
    const variosAnos = dias.length > 0 && dias[0].slice(0, 4) !== dias[dias.length - 1].slice(0, 4);
    const faixas: { chave: string; rotulo: string; colunas: number }[] = [];
    for (const dia of dias) {
        const chave = dia.slice(0, 7);
        const ultima = faixas[faixas.length - 1];
        if (ultima && ultima.chave === chave) ultima.colunas++;
        else {
            const mes = MESES[Number(dia.slice(5, 7)) - 1];
            faixas.push({ chave, rotulo: variosAnos ? `${mes}/${dia.slice(2, 4)}` : mes, colunas: 1 });
        }
    }
    return faixas;
}

function Grade({ dados }: { dados: PaginaEquipamentos }) {
    const grade = useRef<HTMLDivElement>(null);
    const { dias } = dados;
    const grupos = (["notebook", "celular"] as const)
        .map((tipo) => ({ tipo, linhas: dados.linhas.filter((linha) => linha.tipo === tipo) }))
        .filter((grupo) => grupo.linhas.length > 0);
    // Segunda-feira (fora a primeira coluna) ganha um respiro: separa as semanas.
    const novaSemana = dias.map((dia, i) => i > 0 && diaDaSemana(dia) <= diaDaSemana(dias[i - 1]));

    // Começa nos dias mais recentes (à direita).
    useEffect(() => {
        for (const elemento of grade.current?.querySelectorAll<HTMLElement>(".an-ag-rolagem") ?? []) {
            elemento.scrollLeft = elemento.scrollWidth;
        }
    }, [dados.chave]);

    // Rolar um grupo leva o outro junto: as colunas de data ficam alinhadas.
    function sincronizar(origem: HTMLElement) {
        for (const elemento of origem.closest(".an-ag")?.querySelectorAll<HTMLElement>(".an-ag-rolagem") ?? []) {
            if (elemento !== origem && elemento.scrollLeft !== origem.scrollLeft) elemento.scrollLeft = origem.scrollLeft;
        }
    }

    return (
        <div ref={grade} className="an-ag" style={{ "--an-colunas": dias.length } as CSSProperties}>
            {grupos.map((grupo) => (
                <div key={grupo.tipo} className="an-ag-grupo">
                    <h3 className="an-ag-grupo-nome">{NOME_TIPO[grupo.tipo][1]}</h3>
                    <div className="an-ag-rolagem" onScroll={(evento) => sincronizar(evento.currentTarget)}>
                        <TabelaGrupo dados={dados} tipo={grupo.tipo} linhas={grupo.linhas} novaSemana={novaSemana} />
                    </div>
                </div>
            ))}
        </div>
    );
}

function TabelaGrupo({ dados, tipo, linhas, novaSemana }: { dados: PaginaEquipamentos; tipo: Tipo; linhas: LinhaMapa[]; novaSemana: boolean[] }) {
    const { abrir } = useDetalhes();
    const { dias, hoje } = dados;
    const faixas = faixasDeMes(dias);
    const comDiaDaSemana = dias.length <= 12;
    const rotulo = ROTULO_PERIODO[dados.chave];

    return (
        <div role="table" aria-label={`${NOME_TIPO[tipo][1]}: saídas por dia`} className="an-ag-tabela">
            <div className="an-ag-linha an-ag-meses" role="row">
                <span className="an-ag-preso" aria-hidden="true" />
                {faixas.map((faixa) => (
                    <span key={faixa.chave} className="an-ag-mes" style={{ gridColumn: `span ${faixa.colunas}` }} aria-hidden="true">
                        <span>{faixa.rotulo}</span>
                    </span>
                ))}
                <span className="an-ag-preso-fim" aria-hidden="true" />
            </div>
            <div className="an-ag-linha an-ag-topo" role="row">
                <span className="an-ag-preso" role="columnheader" aria-label="Equipamento" />
                {dias.map((dia, i) => (
                    <span key={dia} role="columnheader" className={novaSemana[i] ? "an-ag-semana" : undefined}>
                        <button
                            type="button"
                            className={["an-mapa-dia", "an-mapa-dia-botao", dia === hoje ? "an-mapa-hoje" : ""].join(" ")}
                            onClick={() => abrir({ tipo: "dia", data: dia })}
                            data-dica={`Ver os empréstimos de ${diaLongo(dia).toLowerCase()}`}
                            aria-label={`${diaLongo(dia)}: ver os empréstimos`}
                        >
                            {comDiaDaSemana && diaCurto(dia)}
                            <b>{dia.slice(8, 10)}</b>
                        </button>
                    </span>
                ))}
                <span className="an-ag-preso-fim an-mapa-total-cab" role="columnheader">
                    {rotulo}
                </span>
            </div>

            {linhas.map((linha) => {
                const nome = `${NOME_TIPO[linha.tipo][0]} ${linha.numero}`;
                return (
                    <div key={linha.id} role="row" className={linha.bloqueia ? "an-ag-linha an-mapa-bloqueado" : "an-ag-linha"}>
                        <span className="an-ag-preso" role="rowheader">
                            <button
                                type="button"
                                className="an-ag-rotulo"
                                onClick={() => abrir({ tipo: "equipamento", tipoEq: linha.tipo, id: linha.id })}
                                data-dica={`${nome}${linha.estado ? ` · ${linha.estado}` : ""} · ver o histórico`}
                            >
                                {linha.numero}
                                {linha.estado && <i className={`ponto-cor cor-${linha.cor ?? "cinza"}`} aria-label={linha.estado} />}
                            </button>
                        </span>
                        {linha.celulas.map((celula, i) => {
                            const dia = dias[i];
                            let situacao = "";
                            if (celula.marca === "atrasado") situacao = " · saiu e não voltou";
                            else if (celula.marca === "fora") situacao = " · continua fora";
                            else if (celula.marca === "agora") situacao = " · em uso agora";
                            const quem = celula.professores.length > 0 ? ` · ${celula.professores.join(", ")}` : "";
                            const valor = plural(celula.saidas, "saída", "saídas");
                            return (
                                <span key={dia} role="cell" className={novaSemana[i] ? "an-mapa-celula an-ag-semana" : "an-mapa-celula"}>
                                    <button
                                        type="button"
                                        className={["an-celula", nivel(celula.saidas), celula.marca ? `an-celula-${celula.marca}` : ""].join(" ")}
                                        onClick={() => abrir({ tipo: "dia", data: dia, destaque: { tipo: linha.tipo, id: linha.id } })}
                                        data-dica-valor={valor}
                                        data-dica={`${nome} · ${diaLongo(dia)}${situacao}${quem}`}
                                        aria-label={`${nome}, ${diaLongo(dia)}: ${valor}${situacao}. Ver o dia`}
                                    >
                                        {celula.marca === "atrasado" && <span aria-hidden="true">!</span>}
                                    </button>
                                </span>
                            );
                        })}
                        <span
                            role="cell"
                            className={linha.usoPeriodo === 0 ? "an-ag-preso-fim an-mapa-total an-mapa-total-zero" : "an-ag-preso-fim an-mapa-total"}
                        >
                            {linha.usoPeriodo === 0 ? "—" : inteiro(linha.usoPeriodo)}
                        </span>
                    </div>
                );
            })}
        </div>
    );
}
