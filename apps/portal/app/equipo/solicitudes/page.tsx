import { redirect } from "next/navigation";

/** 5 dic: las solicitudes de RRHH se aprueban en «Por revisar» (los avisos viejos apuntan aquí). */
export default function Pagina() {
  redirect("/equipo/por-revisar");
}
