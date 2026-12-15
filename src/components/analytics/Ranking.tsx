import { ChevronRight } from "lucide-react";
import { inteiro, parte } from "./formato";

// Lista ordenada com a barra fina de participação na base de cada linha
// (no lugar de um bloco colorido atrás do texto). Com `aoEscolher`, cada linha
// é um botão que abre o detalhe; com `aoVerTodos`, o rodapé abre a lista inteira.

export type LinhaLista = {
    chave: string;
    nome: string;
    valor: number;
    /** Texto do valor, quando não é um inteiro simples ("13,2"). */
    valorTexto?: string;
    /** Coluna da direita (participação); por padrão, a parte do total. */
    lateral?: string;
    dica?: string;
    /** Problema: barra e valor em âmbar, com marcador. */
    problema?: boolean;
    /** Só a barra em âmbar (painel que já é sobre problemas), sem marcador. */
    alerta?: boolean;
};

type Props = {
    linhas: LinhaLista[];
    /** Base das barras: o maior valor (padrão) ou o total. */
    escala?: number;
    total: number;
    /** Nome, valor e (opcional) a coluna da direita. */
    cabecalho: [string, string] | [string, string, string];
    rodape?: string;
    aoEscolher?: (chave: string) => void;
    aoVerTodos?: () => void;
};

export default function Ranking({ linhas, escala, total, cabecalho, rodape, aoEscolher, aoVerTodos }: Props) {
    const maior = escala ?? Math.max(1, ...linhas.map((linha) => linha.valor));

    return (
        <div className="an-ranking">
            <div className="an-ranking-cabecalho" aria-hidden="true">
                <span className="an-ranking-nome">{cabecalho[0]}</span>
                <span>{cabecalho[1]}</span>
                <span className="an-ranking-lateral">{cabecalho[2] ?? ""}</span>
                {aoEscolher && <span className="an-ranking-seta-espaco" />}
            </div>
            <ul>
                {linhas.map((linha) => {
                    const classe = [
                        "an-ranking-linha",
                        linha.problema ? "an-ranking-problema" : "",
                        linha.alerta ? "an-ranking-alerta" : "",
                    ].join(" ");
                    const conteudo = (
                        <>
                            <span className="an-ranking-nome">
                                {linha.problema && <span className="an-marcador" aria-hidden="true">!</span>}
                                {linha.nome}
                            </span>
                            <span className="an-ranking-valor">{linha.valorTexto ?? inteiro(linha.valor)}</span>
                            <span className="an-ranking-lateral">{linha.lateral ?? parte(linha.valor, total)}</span>
                            {aoEscolher && <ChevronRight size={15} aria-hidden="true" className="an-popup-seta" />}
                            <span className="an-trilho" aria-hidden="true">
                                <span style={{ width: `${linha.valor > 0 ? Math.max(1.5, (100 * linha.valor) / maior) : 0}%` }} />
                            </span>
                        </>
                    );
                    return (
                        <li key={linha.chave}>
                            {aoEscolher ? (
                                <button type="button" className={classe} data-dica={linha.dica} onClick={() => aoEscolher(linha.chave)}>
                                    {conteudo}
                                </button>
                            ) : (
                                <div className={classe} tabIndex={linha.dica ? 0 : undefined} data-dica={linha.dica}>
                                    {conteudo}
                                </div>
                            )}
                        </li>
                    );
                })}
            </ul>
            {rodape &&
                (aoVerTodos ? (
                    <button type="button" className="an-ranking-rodape an-ranking-todos" onClick={aoVerTodos}>
                        {rodape}
                        <ChevronRight size={14} aria-hidden="true" />
                    </button>
                ) : (
                    <p className="an-ranking-rodape">{rodape}</p>
                ))}
        </div>
    );
}
