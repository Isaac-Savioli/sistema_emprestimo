import { formatarDataHora } from "@/lib/formatar";
import { NOMES_TIPO, type ItemEmprestimo, type TipoEquipamento } from "@/lib/tipos";

type Props = {
    tipo: TipoEquipamento;
    itens: ItemEmprestimo[];
};

/** Registro item a item: o que está com o professor, o que voltou e as trocas. */
export default function SituacaoItens({ tipo, itens }: Props) {
    const nome = NOMES_TIPO[tipo].singular;

    return (
        <ul className="situacao-itens" aria-label={`Situação dos ${NOMES_TIPO[tipo].plural.toLowerCase()}`}>
            {itens.map((item) => {
                const origem = item.no_lugar_de
                    ? ` · entrou no lugar do ${item.no_lugar_de}`
                    : item.adicionado_em
                      ? ` · adicionado em ${formatarDataHora(item.adicionado_em)}`
                      : "";
                let classe = "situacao-pendente";
                let texto = `Com o professor${origem}`;

                if (item.trocado_por && item.devolvido_em) {
                    classe = "situacao-trocado";
                    texto = `Trocado pelo ${nome.toLowerCase()} ${item.trocado_por} em ${formatarDataHora(item.devolvido_em)}${origem}`;
                } else if (item.devolvido_em) {
                    classe = "situacao-devolvido";
                    texto = `Devolvido em ${formatarDataHora(item.devolvido_em)}${origem}`;
                }

                return (
                    <li key={item.item_id} className={`situacao-item ${classe}`}>
                        <span className="situacao-nome">
                            {nome} {item.numero}
                        </span>
                        <span className="situacao-texto">{texto}</span>
                    </li>
                );
            })}
        </ul>
    );
}
