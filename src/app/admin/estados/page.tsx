import type { Metadata } from "next";
import GerenciarEstados from "@/components/admin/GerenciarEstados";
import { listarEstados } from "@/lib/admin";
import { exigirAdmin } from "@/lib/sessao";

export const metadata: Metadata = {
    title: "Estados dos equipamentos",
    robots: { index: false, follow: false },
};

export default async function Estados() {
    await exigirAdmin("/admin/estados");
    const estados = await listarEstados();

    return <GerenciarEstados estados={estados} />;
}
