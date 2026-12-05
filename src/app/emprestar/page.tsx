import type { Metadata } from "next";
import { connection } from "next/server";
import Formulario from "@/components/Formulario";
import { listarEquipamentos, listarProfessores } from "@/lib/emprestimos";

export const metadata: Metadata = { title: "Emprestar" };

export default async function Emprestar() {
    // Sempre busca a disponibilidade na hora (nunca uma versão gerada no build).
    await connection();

    const [equipamentos, professores] = await Promise.all([
        listarEquipamentos(),
        listarProfessores(),
    ]);

    return <Formulario equipamentos={equipamentos} professores={professores} />;
}
