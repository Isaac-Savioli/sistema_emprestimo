import type { CorEstado } from "@/lib/tipos";

type Props = {
    nome: string;
    cor: CorEstado;
};

/** Etiqueta colorida do estado. A cor vem de uma lista fixa (nunca CSS digitado). */
export default function SeloEstado({ nome, cor }: Props) {
    return (
        <span className={`selo selo-estado cor-${cor}`}>
            <span className="ponto-cor" aria-hidden="true" />
            {nome}
        </span>
    );
}
