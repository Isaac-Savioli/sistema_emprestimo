"use client";

import { useEffect, useId, type ReactNode } from "react";

type ModalProps = {
    titulo: string;
    children: ReactNode;
    aoFechar: () => void;
    /** Impede fechar (Esc / clique fora) enquanto algo está sendo salvo. */
    bloqueado?: boolean;
};

export default function Modal({ titulo, children, aoFechar, bloqueado = false }: ModalProps) {
    const tituloId = useId();

    useEffect(() => {
        function aoTeclar(event: KeyboardEvent) {
            if (event.key === "Escape" && !bloqueado) aoFechar();
        }
        window.addEventListener("keydown", aoTeclar);
        return () => window.removeEventListener("keydown", aoTeclar);
    }, [aoFechar, bloqueado]);

    return (
        <div
            className="sobreposicao"
            onClick={(event) => {
                if (event.target === event.currentTarget && !bloqueado) aoFechar();
            }}
        >
            <div className="modal" role="dialog" aria-modal="true" aria-labelledby={tituloId}>
                <h2 id={tituloId}>{titulo}</h2>
                {children}
            </div>
        </div>
    );
}
