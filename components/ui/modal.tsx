"use client";
import { useEffect, useId, useRef, type ReactNode } from "react";
export function Modal({ title, eyebrow, footer, busy = false, onClose, children }: {
  title: string; eyebrow: string; footer?: ReactNode; busy?: boolean; onClose: () => void; children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null), titleId = useId();
  useEffect(() => {
    const element = dialog.current, previous = document.body.style.overflow;
    element?.showModal(); document.body.style.overflow = "hidden";
    return () => { element?.close(); document.body.style.overflow = previous; };
  }, []);
  return <dialog ref={dialog} className="record-dialog" aria-labelledby={titleId}
    onCancel={(event) => { if (busy) event.preventDefault(); else onClose(); }}>
    <header className="detail-header"><div><span className="eyebrow">{eyebrow}</span><h2 id={titleId}>{title}</h2></div><button className="button secondary" type="button" disabled={busy} onClick={onClose}>Cerrar</button></header>
    <div className="detail-body">{children}</div>{footer && <footer className="detail-footer">{footer}</footer>}
  </dialog>;
}
