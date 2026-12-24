import { EngineService } from '../engine.service';
import type {
  AccionPapeleta,
  ArticuloPapeleta,
  ContextoPapeleta,
} from './tipos';

const AHORA = new Date('2026-03-04T10:00:00-06:00');

const matraz: ArticuloPapeleta = {
  id: 'd1',
  tipo: 'MATERIAL',
  nombre: 'Matraz',
  unidad: 'PIEZAS',
  cantidadSolicitada: 2,
  cantidadDisponible: 2,
  soloDocente: false,
  entregaInmediata: false,
  consumible: false,
};

function evaluar(
  accion: AccionPapeleta,
  contexto: Partial<ContextoPapeleta> = {},
  recursos: ArticuloPapeleta[] = [],
  rol = 'ENCARGADO_LABORATORIO',
) {
  return new EngineService().evaluarPapeleta({
    accion,
    sujeto: { id: 'e1', rol, nivelCarrera: null, condicionAcademica: null },
    recursos,
    contexto: {
      ahora: AHORA,
      fechaEntrega: AHORA,
      practicaInscrita: true,
      docenteRelacionado: true,
      folioDuplicado: null,
      estadoPapeleta: null,
      ...contexto,
    },
  });
}

describe('Políticas del almacén', () => {
  it.each(['ALUMNO', 'DOCENTE'])('no permiten operar a %s', (rol) => {
    const r = evaluar(
      'DEVOLVER_MATERIAL',
      { prestamoActivo: true },
      [matraz],
      rol,
    );
    expect(r.decision).toBe('DENEGADO');
    expect(r.justificacion).toContain('personal del almacén');
  });

  describe('preparación', () => {
    it.each([
      ['AUTORIZADA', 'PERMITIDO'],
      ['PENDIENTE', 'DENEGADO'],
      ['CANCELADA_TOLERANCIA', 'DENEGADO'],
      ['ENTREGADA', 'DENEGADO'],
    ])('una papeleta %s queda %s', (estadoPapeleta, decision) => {
      expect(evaluar('PREPARAR_PAPELETA', { estadoPapeleta }).decision).toBe(
        decision,
      );
    });
  });

  describe('devolución', () => {
    const devolver = (cambios: Partial<ArticuloPapeleta>, activo = true) =>
      evaluar('DEVOLVER_MATERIAL', { prestamoActivo: activo }, [
        { ...matraz, ...cambios },
      ]);

    it('admite todo o una parte', () => {
      expect(devolver({}).decision).toBe('PERMITIDO');
      expect(devolver({ cantidadSolicitada: 1 }).decision).toBe('PERMITIDO');
    });

    it('rechaza más piezas de las pendientes', () => {
      const r = devolver({ cantidadSolicitada: 3 });
      expect(r.decision).toBe('DENEGADO');
      expect(r.justificacion).toContain('Matraz (3 de 2)');
    });

    it('excluye los consumibles', () => {
      const r = devolver({ consumible: true });
      expect(r.decision).toBe('DENEGADO');
      expect(r.justificacion).toContain('consumibles');
    });

    it('exige un préstamo activo', () => {
      expect(devolver({}, false).decision).toBe('DENEGADO');
    });
  });

  describe('generación de adeudos', () => {
    const generar = (contexto: Partial<ContextoPapeleta>, consumible = false) =>
      evaluar('GENERAR_ADEUDO', contexto, [{ ...matraz, consumible }]);

    it.each(['LIMPIEZA', 'DANO', 'PERDIDA'])('admite %s', (tipoAdeudo) => {
      expect(generar({ tipoAdeudo }).decision).toBe('PERMITIDO');
    });

    it.each(['LIMPIEZA', 'DANO', 'PERDIDA', 'NO_DEVUELTO'])(
      'excluye el consumo autorizado (%s)',
      (tipoAdeudo) => {
        const r = generar({ tipoAdeudo, plazoVencido: true }, true);
        expect(r.decision).toBe('DENEGADO');
        expect(r.justificacion).toContain('consumo fue autorizado');
      },
    );

    it('espera a que venza el plazo', () => {
      const tipoAdeudo = 'NO_DEVUELTO';
      expect(generar({ tipoAdeudo, plazoVencido: false }).decision).toBe(
        'DENEGADO',
      );
      expect(generar({ tipoAdeudo, plazoVencido: true }).decision).toBe(
        'PERMITIDO',
      );
    });

    it('rechaza una causa desconocida', () => {
      expect(generar({ tipoAdeudo: 'OTRA' }).decision).toBe('DENEGADO');
    });
  });

  describe('liquidación', () => {
    it.each([
      ['DANO', 'PENDIENTE', 'PERMITIDO'],
      ['DANO', 'LIQUIDADO', 'DENEGADO'],
      // Solo la devolución cierra este adeudo.
      ['NO_DEVUELTO', 'PENDIENTE', 'DENEGADO'],
    ])('%s %s queda %s', (tipoAdeudo, estadoAdeudo, decision) => {
      expect(
        evaluar('LIQUIDAR_ADEUDO', { tipoAdeudo, estadoAdeudo }).decision,
      ).toBe(decision);
    });
  });
});
