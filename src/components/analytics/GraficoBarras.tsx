import type { CSSProperties } from "react";
import type { Barra, ChaveMetrica } from "@/lib/analytics-calculo";
import { META_MESMO_DIA } from "@/lib/analytics-calculo";
import { diaLongo, diaMes, inteiro, intervalo, marcasEixo, plural, porcentagem } from "./formato";

// Gráfico principal (HTML, sem biblioteca): uma coluna por dia letivo, ou por
// semana quando o período é longo. Barra clara com o topo sólido; o período
// anterior é um traço cinza na altura do valor dele; hoje (ainda em
// andamento) fica tracejado. Em "Devolvidos no dia" o eixo vai de 0 a 100%,
// a meta é uma linha tracejada e os dias abaixo dela ficam em âmbar.

type Props = {
    barras: Barra[];
    metrica: ChaveMetrica;
    agrupamento: "dia" | "semana";
    /** Clicar numa barra abre o dia (ou a semana). */
    aoEscolher?: (barra: Barra) => void;
};

const NOMES: Record<Exclude<ChaveMetrica, "mesmoDia">, [string, string]> = {
    emprestimos: ["empréstimo", "empréstimos"],
    itens: ["item", "itens"],
    professores: ["professor", "professores"],
};

function valorDe(barra: Barra["valores"] | null, metrica: ChaveMetrica): number | null {
    if (!barra) return null;
    return metrica === "mesmoDia" ? barra.mesmoDia : barra[metrica];
}

function rotuloPeriodo(barra: Barra, agrupamento: "dia" | "semana") {
    return agrupamento === "dia" ? diaLongo(barra.inicio) : `Semana ${intervalo(barra.inicio, barra.fim)}`;
}

/** Até 7 rótulos no eixo X, espaçados por igual e sempre incluindo o último. */
function indicesRotulo(total: number) {
    if (total <= 7) return new Set(Array.from({ length: total }, (_, i) => i));
    const passo = Math.ceil((total - 1) / 6);
    const indices = new Set<number>();
    for (let i = total - 1; i >= 0; i -= passo) indices.add(i);
    return indices;
}

export default function GraficoBarras({ barras, metrica, agrupamento, aoEscolher }: Props) {
    const taxa = metrica === "mesmoDia";
    const valores = barras.map((barra) => valorDe(barra.valores, metrica));
    const anteriores = barras.map((barra) => valorDe(barra.anterior, metrica));
    const maximo = taxa ? 100 : Math.max(0, ...valores.map((v) => v ?? 0), ...anteriores.map((v) => v ?? 0));
    const marcas = taxa ? [0, 25, 50, 75, 100] : marcasEixo(maximo);
    const topo = marcas[marcas.length - 1];
    const rotulos = indicesRotulo(barras.length);
    const temAnterior = anteriores.some((v) => v !== null);

    const altura = (v: number) => `${(100 * v) / topo}%`;

    function descrever(barra: Barra, i: number) {
        const periodo = rotuloPeriodo(barra, agrupamento);
        const valor = valores[i];
        const anterior = anteriores[i];
        if (taxa) {
            if (valor === null) {
                return { valor: "—", texto: `${periodo} · ${barra.parcial ? "dia em andamento" : "sem itens"}` };
            }
            const base = barra.valores.mesmoDiaBase;
            const devolvidos = Math.round((valor / 100) * base);
            let texto = `${periodo} · ${devolvidos} de ${plural(base, "item", "itens")}`;
            if (anterior !== null && barra.anterior) texto += ` · antes ${porcentagem(anterior)}`;
            return { valor: porcentagem(valor), texto };
        }
        const [singular, pluralNome] = NOMES[metrica];
        let texto = periodo + (barra.parcial ? " · em andamento" : "");
        if (anterior !== null) texto += ` · antes ${inteiro(anterior)}`;
        return { valor: plural(valor ?? 0, singular, pluralNome), texto };
    }

    const resumoAria = (() => {
        const comValor = valores.filter((v): v is number => v !== null);
        if (comValor.length === 0) return "Sem dados no período";
        const ultimo = barras.length - 1;
        return `${barras.length} ${agrupamento === "dia" ? "dias" : "semanas"}, de ${diaMes(barras[0].inicio)} a ${diaMes(
            barras[ultimo].fim
        )}. Maior valor ${taxa ? porcentagem(Math.max(...comValor)) : inteiro(Math.max(...comValor))}.`;
    })();

    const espaco = barras.length > 40 ? 2 : barras.length > 20 ? 4 : 8;

    return (
        <div className="an-grafico" style={{ "--an-espaco": `${espaco}px` } as CSSProperties}>
            <div className="an-grafico-area" role="group" aria-label={resumoAria}>
                <div className="an-grafico-grade" aria-hidden="true">
                    {marcas.map((marca) => (
                        <span key={marca} className="an-grafico-linha" style={{ bottom: altura(marca) }}>
                            <span className="an-grafico-marca">{taxa ? `${marca}%` : inteiro(marca)}</span>
                        </span>
                    ))}
                    {taxa && <span className="an-grafico-meta" style={{ bottom: altura(META_MESMO_DIA) }} />}
                </div>

                <div className="an-grafico-colunas">
                    {barras.map((barra, i) => {
                        const valor = valores[i];
                        const anterior = anteriores[i];
                        const abaixoDaMeta = taxa && valor !== null && valor < META_MESMO_DIA;
                        const { valor: valorDica, texto } = descrever(barra, i);
                        const classes = [
                            "an-coluna",
                            barra.parcial ? "an-coluna-parcial" : "",
                            abaixoDaMeta ? "an-coluna-problema" : "",
                        ].join(" ");
                        return (
                            <button
                                key={barra.inicio}
                                type="button"
                                className={classes}
                                data-dica-valor={valorDica}
                                data-dica={texto}
                                aria-label={`${texto.split(" · ")[0]}: ${valorDica}. Abrir detalhes`}
                                onClick={aoEscolher ? () => aoEscolher(barra) : undefined}
                            >
                                {/* Na taxa, 0% é um valor de verdade (e um problema): fica um traço visível. */}
                                {valor !== null && (valor > 0 || taxa) && (
                                    <span className="an-coluna-barra" style={{ height: altura(valor) }} />
                                )}
                                {anterior !== null && (
                                    <span className="an-coluna-anterior" style={{ bottom: altura(anterior) }} />
                                )}
                            </button>
                        );
                    })}
                </div>
            </div>

            <div className="an-grafico-eixo-x" aria-hidden="true">
                {barras.map((barra, i) => (
                    <span key={barra.inicio}>{rotulos.has(i) ? diaMes(barra.inicio) : ""}</span>
                ))}
            </div>

            <div className="an-legenda" aria-hidden="true">
                <span>
                    <i className="an-legenda-barra" />
                    {agrupamento === "dia" ? "Por dia letivo" : "Por semana"}
                </span>
                {temAnterior && (
                    <span>
                        <i className="an-legenda-anterior" />
                        Dias letivos anteriores
                    </span>
                )}
                {barras.some((barra) => barra.parcial) && (
                    <span>
                        <i className="an-legenda-parcial" />
                        Em andamento
                    </span>
                )}
                {taxa && (
                    <>
                        <span>
                            <i className="an-legenda-meta" />
                            Meta {META_MESMO_DIA}%
                        </span>
                        <span>
                            <i className="an-legenda-problema" />
                            Abaixo da meta
                        </span>
                    </>
                )}
            </div>
        </div>
    );
}
