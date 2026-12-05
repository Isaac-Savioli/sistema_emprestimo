import type { Metadata } from "next";
import { Geist } from "next/font/google";
import Link from "next/link";
import { Laptop } from "lucide-react";
import Navegacao from "@/components/Navegacao";
import "./globals.css";

const geistSans = Geist({
    variable: "--font-geist-sans",
    subsets: ["latin"],
});

export const metadata: Metadata = {
    title: {
        default: "Sistema de Empréstimos",
        template: "%s · Empréstimos",
    },
    description: "Sistema para gerenciamento de empréstimos de notebooks",
    icons: {
        icon: "/favicon.svg",
    },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
    return (
        <html lang="pt-BR">
            <body className={geistSans.variable}>
                <header className="topo">
                    <nav className="topo-conteudo" aria-label="Principal">
                        <Link href="/" className="marca">
                            <Laptop size={22} aria-hidden="true" />
                            Empréstimos
                        </Link>
                        <Navegacao />
                    </nav>
                </header>

                {children}

                <footer className="rodape">Desenvolvido por Isaac Savioli</footer>
            </body>
        </html>
    );
}
