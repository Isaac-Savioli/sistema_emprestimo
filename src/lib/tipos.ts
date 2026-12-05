export type TipoEquipamento = "notebook" | "celular";

export type Equipamento = {
    id: number;
    numero: string;
};

export type EquipamentoDisponivel = Equipamento & {
    disponivel: boolean;
};

export type EquipamentosPorTipo = Record<TipoEquipamento, EquipamentoDisponivel[]>;

export type Emprestimo = {
    id: number;
    professor: string;
    /** Formato AAAA-MM-DD */
    data_emprestimo: string;
    tipo_emprestimo: TipoEquipamento;
    devolvido: boolean;
    /** ISO 8601 ou null se ainda não foi devolvido */
    devolvido_em: string | null;
    equipamentos: Equipamento[];
};

export const NOMES_TIPO: Record<TipoEquipamento, { singular: string; plural: string }> = {
    notebook: { singular: "Notebook", plural: "Notebooks" },
    celular: { singular: "Celular", plural: "Celulares" },
};
