import { NOMES_TIPO, type Equipamento, type TipoEquipamento } from "@/lib/tipos";

type Props = {
    tipo: TipoEquipamento;
    equipamentos: Equipamento[];
};

export default function ChipsEquipamentos({ tipo, equipamentos }: Props) {
    return (
        <ul className="chips" aria-label={NOMES_TIPO[tipo].plural}>
            {equipamentos.map((equipamento) => (
                <li key={equipamento.id} className="chip">
                    {NOMES_TIPO[tipo].singular} {equipamento.numero}
                </li>
            ))}
        </ul>
    );
}
