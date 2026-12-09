import { formatarDataHora } from "@/lib/formatar";
import { NOMES_TIPO, type Equipamento, type ItemEmprestimo, type TipoEquipamento } from "@/lib/tipos";

type Props = {
    tipo: TipoEquipamento;
    equipamentos: (Equipamento | ItemEmprestimo)[];
};

/**
 * Lista compacta dos equipamentos. Itens de um empréstimo que já voltaram
 * aparecem riscados ("devolvido") ou com a troca ("trocado pelo 12").
 */
export default function ChipsEquipamentos({ tipo, equipamentos }: Props) {
    const nome = NOMES_TIPO[tipo].singular;

    return (
        <ul className="chips" aria-label={NOMES_TIPO[tipo].plural}>
            {equipamentos.map((equipamento) => {
                const item = "devolvido_em" in equipamento ? equipamento : null;
                // O mesmo equipamento pode se repetir num empréstimo (saiu numa troca e voltou).
                const chave = item ? `item-${item.item_id}` : equipamento.id;

                if (item?.trocado_por) {
                    return (
                        <li
                            key={chave}
                            className="chip chip-trocado"
                            title={item.devolvido_em ? `Trocado em ${formatarDataHora(item.devolvido_em)}` : undefined}
                        >
                            <span className="chip-riscado">{nome} {item.numero}</span>
                            <span className="chip-situacao">trocado pelo {item.trocado_por}</span>
                        </li>
                    );
                }
                if (item?.devolvido_em) {
                    return (
                        <li
                            key={chave}
                            className="chip chip-devolvido"
                            title={`Devolvido em ${formatarDataHora(item.devolvido_em)}`}
                        >
                            <span className="chip-riscado">{nome} {item.numero}</span>
                            <span className="chip-situacao">devolvido</span>
                        </li>
                    );
                }
                return (
                    <li key={chave} className="chip">
                        {nome} {equipamento.numero}
                    </li>
                );
            })}
        </ul>
    );
}
