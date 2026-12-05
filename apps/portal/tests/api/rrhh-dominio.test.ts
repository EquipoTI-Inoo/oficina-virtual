/** Reglas de RRHH (fusión, 5 dic): tolerancia de 10 minutos, horario, saldo de horas y validación. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { enLima, estadoDeEntrada, horarioDelDia, saldoHoras, salidaConExtra, tipoDesdeInooWork, validarSolicitud } from "../../src/dominio/rrhh";

const horario = [{ dia: "Lunes", inicio: "09:00", fin: "18:00" }, { dia: "Martes", inicio: "10:00", fin: "16:00" }];

test("hora de Lima: siempre UTC−5", () => {
  assert.deepEqual(enLima("2026-12-07T14:05:00Z"), { fecha: "2026-12-07", minutos: 9 * 60 + 5, dia: "Lunes" });
  assert.equal(enLima("2026-12-08T03:00:00Z").fecha, "2026-12-07", "las 10 de la noche en Lima siguen siendo el lunes");
});

test("tolerancia: hasta el minuto 10 a tiempo; desde el 11, tarde", () => {
  assert.equal(estadoDeEntrada("2026-12-07T14:10:59Z", horario), "A_TIEMPO");
  assert.equal(estadoDeEntrada("2026-12-07T14:11:00Z", horario), "TARDE");
  assert.equal(estadoDeEntrada("2026-12-08T15:10:00Z", horario), "A_TIEMPO", "el martes entra a las 10");
  assert.equal(estadoDeEntrada("2026-12-07T15:00:00Z", horario, 60), "A_TIEMPO", "con una entrada tardía de 1 h aprobada");
  assert.deepEqual(horarioDelDia([], "Sábado"), { inicio: 540, fin: 1080, conHorario: false }, "sin horario, 9 a 18");
});

test("horas extra sugeridas al salir después del horario", () => {
  assert.equal(salidaConExtra("2026-12-07T23:30:00Z", horario), 0.5);
  assert.equal(salidaConExtra("2026-12-07T22:00:00Z", horario), 0);
});

test("saldo: extra aprobadas − canjes − horas de permiso; lo pendiente no cuenta", () => {
  const s = saldoHoras([
    { tipo: "HORAS_EXTRA", estado: "APROBADA", horas: 5, horasAusencia: 0 },
    { tipo: "HORAS_EXTRA", estado: "PENDIENTE", horas: 9, horasAusencia: 0 },
    { tipo: "CANJE", estado: "APROBADA", horas: 2, horasAusencia: 0 },
    { tipo: "PERMISO", estado: "APROBADA", horas: 0, horasAusencia: 1.5 },
    { tipo: "MEDICA", estado: "APROBADA", horas: 0, horasAusencia: 8 },
  ]);
  assert.deepEqual(s, { extra: 5, canjeadas: 2, ausencias: 1.5, neto: 1.5 });
});

test("tipos de InooWork", () => {
  assert.deepEqual(["overtime", "redemption", "Canje de Horas", "remote_work", "raro"].map(tipoDesdeInooWork), ["HORAS_EXTRA", "CANJE", "CANJE", "REMOTO", "OTRA"]);
});

test("validar: vacaciones con rango, horas extra con horas, siempre un aprobador", () => {
  const ap = ["00000000-0000-4000-8001-000000000004"];
  assert.deepEqual(validarSolicitud({ tipo: "VACACIONES", fecha: "2026-12-20", fechaFin: "2026-12-10", motivo: "Viaje", aprobadores: ap }).errores.map((e) => e.campo), ["fechaFin"]);
  assert.deepEqual(validarSolicitud({ tipo: "HORAS_EXTRA", fecha: "2026-12-07", motivo: "Cierre", aprobadores: [] }).errores.map((e) => e.campo), ["horas", "aprobadores"]);
  const ok = validarSolicitud({ tipo: "PERMISO", fecha: "2026-12-07", motivo: " Médico ", horas: 3, horasAusencia: 2, aprobadores: ap });
  assert.deepEqual(ok.solicitud && [ok.solicitud.motivo, ok.solicitud.horas, ok.solicitud.horasAusencia], ["Médico", 0, 2]);
});
