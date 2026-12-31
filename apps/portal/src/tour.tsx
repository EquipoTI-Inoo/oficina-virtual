"use client";
/**
 * Recorrido guiado bajo demanda (no se abre solo al cargar para no interrumpir flujos ni capturas).
 * Persiste `inoo.tour.visto.<espacio>` en localStorage cuando la persona lo completa o lo cierra.
 */
import { useEffect, useState } from "react";
import { LuX } from "react-icons/lu";
import { useNavegacion } from "./base";

interface PasoTour {
  titulo: string;
  texto: string;
  ruta: string;
}

const PASOS_CLIENTE: PasoTour[] = [
  {
    titulo: "Inicio",
    texto: "Resumen rápido de tus proyectos activos, próximos hitos y qué requiere tu atención hoy.",
    ruta: "/inicio",
  },
  {
    titulo: "Mis proyectos",
    texto: "Sigue el avance etapa por etapa, tus entregables y la fecha estimada de cada cierre.",
    ruta: "/servicios",
  },
  {
    titulo: "Entregables por revisar",
    texto: "Revisa documentos, prototipos y piezas en un solo lugar. Puedes aprobar o pedir cambios puntuales.",
    ruta: "/entregables",
  },
  {
    titulo: "Soporte",
    texto: "Abre tickets para cualquier consulta o ajuste; tu equipo responde aquí mismo con seguimiento.",
    ruta: "/soporte",
  },
];

const PASOS_EQUIPO: PasoTour[] = [
  {
    titulo: "Mi panel",
    texto: "Tu vista diaria con tareas pendientes, novedades, asistencia y avisos del equipo.",
    ruta: "/equipo/mi-panel",
  },
  {
    titulo: "Clientes",
    texto: "Alta guiada de marcas, ingresos, responsables y acceso directo a la ficha de cada cliente.",
    ruta: "/equipo/clientes",
  },
  {
    titulo: "Proyectos",
    texto: "Tableros en tabla, kanban, calendario y línea de tiempo con filtros que se guardan en la URL.",
    ruta: "/equipo/proyectos",
  },
  {
    titulo: "Jarvis",
    texto: "Asistentes de IA por área con conversaciones guardadas en el enlace y herramientas conectadas.",
    ruta: "/equipo/jarvis",
  },
  {
    titulo: "Mi bóveda",
    texto: "Tus accesos cifrados en el navegador. Compartir con Jarvis es opcional (30 min) y queda auditado.",
    ruta: "/equipo/boveda",
  },
];

export function TourGuiado({
  espacio,
  abierto,
  alCerrar,
}: {
  espacio: "cliente" | "equipo";
  abierto: boolean;
  alCerrar: () => void;
}) {
  const pasos = espacio === "cliente" ? PASOS_CLIENTE : PASOS_EQUIPO;
  const [indice, setIndice] = useState(0);
  const { ir } = useNavegacion();

  useEffect(() => {
    if (!abierto) return;
    setIndice(0);
  }, [abierto]);

  useEffect(() => {
    if (!abierto) return;
    const alTecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") finalizar();
      else if (e.key === "ArrowRight") setIndice((i) => Math.min(i + 1, pasos.length - 1));
      else if (e.key === "ArrowLeft") setIndice((i) => Math.max(i - 1, 0));
    };
    window.addEventListener("keydown", alTecla);
    return () => window.removeEventListener("keydown", alTecla);
  });

  if (!abierto) return null;

  const finalizar = () => {
    try {
      window.localStorage.setItem(`inoo.tour.visto.${espacio}`, "1");
    } catch {
      /* sin almacenamiento */
    }
    alCerrar();
  };

  const paso = pasos[indice];
  const esUltimo = indice === pasos.length - 1;

  return (
    <div className="tour-capa" role="dialog" aria-modal="true" aria-label="Recorrido guiado" onClick={finalizar}>
      <div className="tour-tarjeta" onClick={(e) => e.stopPropagation()}>
        <div className="fila entre" style={{ gap: 8 }}>
          <span className="texto-xs texto-muted negrita">
            Recorrido · {indice + 1} / {pasos.length}
          </span>
          <button type="button" className="boton-icono" aria-label="Cerrar recorrido" onClick={finalizar}>
            <LuX size={16} />
          </button>
        </div>
        <h2 style={{ fontSize: "var(--t-xl)", fontWeight: 600, margin: 0 }}>{paso.titulo}</h2>
        <p className="texto-sm texto-muted" style={{ margin: 0, lineHeight: 1.5 }}>{paso.texto}</p>
        <div className="fila entre" style={{ gap: 8, flexWrap: "wrap", marginTop: 4 }}>
          <button type="button" className="enlace texto-xs" onClick={() => { ir(paso.ruta); finalizar(); }}>
            Ir a {paso.titulo}
          </button>
          <span className="fila" style={{ gap: 8 }}>
            <button type="button" className="boton boton--chico" disabled={indice === 0} onClick={() => setIndice((i) => i - 1)}>
              Anterior
            </button>
            <button
              type="button"
              className="boton boton--chico boton--primario"
              onClick={() => (esUltimo ? finalizar() : setIndice((i) => i + 1))}
            >
              {esUltimo ? "Terminar" : "Siguiente"}
            </button>
          </span>
        </div>
      </div>
    </div>
  );
}
