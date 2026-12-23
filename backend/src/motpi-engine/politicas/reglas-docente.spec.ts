import { EngineService } from '../engine.service';
import type { ArticuloPapeleta, EvaluacionPapeleta } from './tipos';

const mx = (fechaHora: string) => new Date(`${fechaHora}:00-06:00`);

const articulo = (
  cambios: Partial<ArticuloPapeleta> = {},
): ArticuloPapeleta => ({
  id: 'a1',
  tipo: 'REACTIVO',
  nombre: 'Ácido sulfúrico',
  unidad: 'MILILITROS',
  cantidadSolicitada: 10,
  cantidadDisponible: 100,
  soloDocente: true,
  entregaInmediata: false,
  ...cambios,
});

function evaluar(
  cambios: {
    accion?: EvaluacionPapeleta['accion'];
    rol?: string;
    contexto?: Partial<EvaluacionPapeleta['contexto']>;
    recursos?: ArticuloPapeleta[];
  } = {},
) {
  const resultado = new EngineService().evaluarPapeleta({
    accion: cambios.accion ?? 'SOLICITAR_PAPELETA',
    // El docente no tiene carrera ni condición académica.
    sujeto: {
      id: 'd1',
      rol: cambios.rol ?? 'DOCENTE',
      nivelCarrera: null,
      condicionAcademica: null,
    },
    recursos: cambios.recursos ?? [articulo()],
    contexto: {
      ahora: mx('2026-03-02T09:00'),
      fechaEntrega: mx('2026-03-04T10:00'),
      practicaInscrita: false,
      docenteRelacionado: false,
      folioDuplicado: null,
      estadoPapeleta: null,
      practicaImpartida: true,
      ...cambios.contexto,
    },
  });
  return {
    ...resultado,
    incumplidas: resultado.reglas.filter((r) => !r.cumple).map((r) => r.codigo),
  };
}

describe('Políticas del docente', () => {
  describe('papeleta propia', () => {
    it('permite material exclusivo para docentes', () => {
      const r = evaluar();
      expect(r.decision).toBe('PERMITIDO');
      expect(r.justificacion).toContain('material exclusivo');
    });

    it.each(['07:00', '14:45', '21:00'])(
      'no aplica el horario por carrera (%s)',
      (hora) => {
        const r = evaluar({
          contexto: { fechaEntrega: mx(`2026-03-04T${hora}`) },
        });
        expect(r.decision).toBe('PERMITIDO');
        expect(r.reglas.map((x) => x.codigo)).not.toContain('HORARIO_CARRERA');
      },
    );

    it('no exige condición académica ni inscripción', () => {
      const codigos = evaluar().reglas.map((r) => r.codigo);
      expect(codigos).not.toContain('CONDICION_ACADEMICA');
      expect(codigos).not.toContain('PRACTICA_Y_DOCENTE');
    });

    it('rechaza una práctica que no imparte', () => {
      expect(
        evaluar({ contexto: { practicaImpartida: false } }).incumplidas,
      ).toEqual(['PRACTICA_IMPARTIDA']);
      expect(
        evaluar({ contexto: { practicaImpartida: undefined } }).incumplidas,
      ).toEqual(['PRACTICA_IMPARTIDA']);
    });

    it('sí exige 24 horas de anticipación', () => {
      const contexto = { fechaEntrega: mx('2026-03-03T08:59') };
      expect(evaluar({ contexto }).incumplidas).toEqual(['ANTICIPACION_24H']);
      expect(
        evaluar({ contexto, recursos: [articulo({ entregaInmediata: true })] })
          .decision,
      ).toBe('PERMITIDO');
    });

    it('sí exige existencias y evita duplicar la misma entrega', () => {
      const r = evaluar({
        contexto: { folioDuplicado: 'PAP-000009' },
        recursos: [articulo({ cantidadSolicitada: 101 })],
      });
      expect(r.incumplidas).toEqual(['NO_DUPLICIDAD', 'DISPONIBILIDAD']);
      expect(r.justificacion).toContain('en esa fecha y hora');
    });
  });

  it.each(['ENCARGADO_LABORATORIO', 'ADMINISTRATIVO', 'OTRO'])(
    'un rol sin reglas propias (%s) no queda autorizado',
    (rol) => {
      expect(evaluar({ rol }).incumplidas).toContain('ROL_SOLICITANTE');
    },
  );

  describe('visto bueno', () => {
    const revisar = (
      contexto: Partial<EvaluacionPapeleta['contexto']> = {},
      rol = 'DOCENTE',
    ) =>
      evaluar({
        accion: 'REVISAR_PAPELETA',
        rol,
        recursos: [],
        contexto: {
          estadoPapeleta: 'PENDIENTE',
          esDocenteResponsable: true,
          ...contexto,
        },
      }).incumplidas;

    it('lo permite al docente responsable de una papeleta pendiente', () => {
      expect(revisar()).toEqual([]);
    });
    it('lo niega a otro docente y a otros roles', () => {
      expect(revisar({ esDocenteResponsable: false })).toEqual([
        'DOCENTE_RESPONSABLE',
      ]);
      expect(revisar({}, 'ALUMNO')).toEqual(['DOCENTE_RESPONSABLE']);
    });
    it.each(['AUTORIZADA', 'DENEGADA', 'ENTREGADA', 'CANCELADA_TOLERANCIA'])(
      'no se puede volver a decidir en estado %s',
      (estadoPapeleta) => {
        expect(revisar({ estadoPapeleta })).toEqual(['PENDIENTE_DE_REVISION']);
      },
    );
    it('no se puede dar cuando la entrega ya venció', () => {
      expect(revisar({ ahora: mx('2026-03-04T10:16') })).toEqual([
        'TOLERANCIA_15_MIN',
      ]);
    });
  });
});
