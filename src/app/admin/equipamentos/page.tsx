import type { Metadata } from "next";
import GerenciarEquipamentos from "@/components/admin/GerenciarEquipamentos";
import { listarEquipamentosAdmin, listarEstados } from "@/lib/admin";
import { exigirAdmin } from "@/lib/sessao";

export const metadata: Metadata = {
    title: "Equipamentos",
    robots: { index: false, follow: false },
};

export default async function Equipamentos() {
    await exigirAdmin("/admin/equipamentos");
    const [equipamentos, estados] = await Promise.all([listarEquipamentosAdmin(), listarEstados()]);

    return <GerenciarEquipamentos equipamentos={equipamentos} estados={estados} />;
}
