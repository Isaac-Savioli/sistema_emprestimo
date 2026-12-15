"use client";

import type { CSSProperties } from "react";
import { useDetalhes } from "./Detalhes";
import type { LinhaMapa, Tipo } from "@/lib/analytics-calculo";
import { diaCurto, diaLongo, inteiro, plural } from "./formato";

// Mapa de calor: equipamentos nas linhas, últimos dias letivos nas colunas.
// Azul em níveis para o uso (mais saídas = mais forte); âmbar só para atraso,
// sempre com um marcador além da cor ("!" no dia em que saiu, listras nos dias
// em que continua fora). "Em uso agora" é um anel. Sem números nas células
// (são centenas): o valor exato fica na dica. Tudo abre detalhe: a célula abre o dia
// com o equipamento em destaque, o número abre o equipamento, a data abre o dia.

type Props = {
    linhas: LinhaMapa[];
    dias: string[];
    hoje: string;
    rotuloPeriodo: string;
};

const NOME_TIPO: Record<Tipo, [string, string]> = {
    notebook: ["Notebook", "Notebooks"],
    celular: ["Celular", "Celulares"],
};

function nivel(saidas: number) {
    if (saidas === 0) return "an-nivel-0";
    if (saidas === 1) return "an-nivel-1";
    if (saidas === 2) return "an-nivel-2";
    return "an-nivel-3";
}

export default function MapaEquipamentos({ linhas, dias, hoje, rotuloPeriodo }: Props) {
    const { abrir } = useDetalhes();
    const grupos = (["notebook", "celular"] as const)
        .map((tipo) => ({ tipo, linhas: linhas.filter((linha) => linha.tipo === tipo) }))
        .filter((grupo) => grupo.linhas.length > 0);
    // Os 5 dias mais antigos somem no celular (a tela não comporta 10 colunas).
    const antigos = Math.max(0, dias.length - 5);

    return (
        <div className="an-mapa" style={{ "--an-colunas": dias.length } as CSSProperties}>
            {grupos.map((grupo) => (
                <div key={grupo.tipo} className="an-mapa-grupo">
                    <h3 className="an-mapa-grupo-nome">{NOME_TIPO[grupo.tipo][1]}</h3>
                    <div role="table" aria-label={`${NOME_TIPO[grupo.tipo][1]}: saídas por dia letivo`}>
                    <div className="an-mapa-linha an-mapa-topo" role="row">
                        <span role="columnheader" aria-label="Equipamento" />
                        {dias.map((dia, i) => (
                            <span key={dia} role="columnheader" className={i < antigos ? "an-mapa-antigo" : undefined}>
                                <button
                                    type="button"
                                    className={["an-mapa-dia", "an-mapa-dia-botao", dia === hoje ? "an-mapa-hoje" : ""].join(" ")}
                                    onClick={() => abrir({ tipo: "dia", data: dia })}
                                    data-dica={`Ver os empréstimos de ${diaLongo(dia).toLowerCase()}`}
                                    aria-label={`${diaLongo(dia)}: ver os empréstimos`}
                                >
                                    {diaCurto(dia)}
                                    <b>{dia.slice(8, 10)}</b>
                                </button>
                            </span>
                        ))}
                        <span className="an-mapa-total-cab" role="columnheader">
                            {rotuloPeriodo}
                        </span>
                    </div>

                    {grupo.linhas.map((linha) => {
                        const nome = `${NOME_TIPO[linha.tipo][0]} ${linha.numero}`;
                        return (
                            <div key={linha.id} className={linha.bloqueia ? "an-mapa-linha an-mapa-bloqueado" : "an-mapa-linha"} role="row">
                                <span role="rowheader">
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
                                        <span key={dia} role="cell" className={i < antigos ? "an-mapa-celula an-mapa-antigo" : "an-mapa-celula"}>
                                        <button
                                            type="button"
                                            onClick={() => abrir({ tipo: "dia", data: dia, destaque: { tipo: linha.tipo, id: linha.id } })}
                                            className={[
                                                "an-celula",
                                                nivel(celula.saidas),
                                                celula.marca ? `an-celula-${celula.marca}` : "",
                                            ].join(" ")}
                                            data-dica-valor={valor}
                                            data-dica={`${nome} · ${diaLongo(dia)}${situacao}${quem}`}
                                            aria-label={`${nome}, ${diaLongo(dia)}: ${valor}${situacao}`}
                                        >
                                            {celula.marca === "atrasado" && <span aria-hidden="true">!</span>}
                                        </button>
                                        </span>
                                    );
                                })}
                                <span
                                    className={linha.usoPeriodo === 0 ? "an-mapa-total an-mapa-total-zero" : "an-mapa-total"}
                                    role="cell"
                                >
                                    {linha.usoPeriodo === 0 ? "—" : inteiro(linha.usoPeriodo)}
                                </span>
                            </div>
                        );
                    })}
                    </div>
                </div>
            ))}
        </div>
    );
}

export function LegendaMapa() {
    return (
        <div className="an-legenda an-legenda-mapa" aria-hidden="true">
            <span><i className="an-celula an-nivel-0" />0</span>
            <span><i className="an-celula an-nivel-1" />1</span>
            <span><i className="an-celula an-nivel-2" />2</span>
            <span><i className="an-celula an-nivel-3" />3+</span>
            <span><i className="an-celula an-nivel-1 an-celula-agora" />Em uso</span>
            <span><i className="an-celula an-nivel-1 an-celula-atrasado">!</i>Atrasado</span>
        </div>
    );
}
