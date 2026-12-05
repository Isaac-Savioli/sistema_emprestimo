"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
    { rotulo: "Início", href: "/" },
    { rotulo: "Emprestar", href: "/emprestar" },
    { rotulo: "Devolver", href: "/emprestimos" },
];

export default function Navegacao() {
    const caminho = usePathname();

    return (
        <ul className="nav-links">
            {LINKS.map(({ rotulo, href }) => {
                const ativo = href === "/" ? caminho === "/" : caminho.startsWith(href);
                return (
                    <li key={href}>
                        <Link href={href} className="nav-link" aria-current={ativo ? "page" : undefined}>
                            {rotulo}
                        </Link>
                    </li>
                );
            })}
        </ul>
    );
}
