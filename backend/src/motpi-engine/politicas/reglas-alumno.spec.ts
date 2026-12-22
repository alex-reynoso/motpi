import { EngineService } from '../engine.service';
import type { ArticuloPapeleta, EvaluacionPapeleta } from './tipos';

/** Hora de Ciudad de México (UTC-6, sin horario de verano). */
const mx = (fechaHora: string) => new Date(`${fechaHora}:00-06:00`);

const articulo = (
  cambios: Partial<ArticuloPapeleta> = {},
): ArticuloPapeleta => ({
  id: 'a1',
  tipo: 'MATERIAL',
  nombre: 'Vaso de precipitados',
  unidad: 'PIEZAS',
  cantidadSolicitada: 1,
  cantidadDisponible: 10,
  soloDocente: false,
  entregaInmediata: false,
  ...cambios,
});

/** Papeleta que cumple todas las reglas; cada prueba altera un solo dato. */
function papeleta(cambios: {
  sujeto?: Partial<EvaluacionPapeleta['sujeto']>;
  contexto?: Partial<EvaluacionPapeleta['contexto']>;
  recursos?: ArticuloPapeleta[];
  accion?: EvaluacionPapeleta['accion'];
}): EvaluacionPapeleta {
  return {
    accion: cambios.accion ?? 'SOLICITAR_PAPELETA',
    sujeto: {
      id: 'u1',
      rol: 'ALUMNO',
      nivelCarrera: 'TECNOLOGO',
      condicionAcademica: 'REGULAR',
      ...cambios.sujeto,
    },
    recursos: cambios.recursos ?? [articulo()],
    contexto: {
      ahora: mx('2026-03-02T09:00'),
      fechaEntrega: mx('2026-03-04T10:00'),
      practicaInscrita: true,
      docenteRelacionado: true,
      folioDuplicado: null,
      estadoPapeleta: null,
      ...cambios.contexto,
    },
  };
}

describe('Políticas de papeletas de alumno', () => {
  const engine = new EngineService();
  const evaluar = (cambios: Parameters<typeof papeleta>[0]) =>
    engine.evaluarPapeleta(papeleta(cambios));
  const incumplidas = (cambios: Parameters<typeof papeleta>[0]) =>
    evaluar(cambios)
      .reglas.filter((r) => !r.cumple)
      .map((r) => r.codigo);

  it('permite una papeleta válida y justifica la decisión', () => {
    const r = evaluar({});
    expect(r.decision).toBe('PERMITIDO');
    expect(r.justificacion).toContain('07:30 a 14:30');
  });

  it('acepta el rol histórico ESTUDIANTE como alumno', () => {
    expect(evaluar({ sujeto: { rol: 'ESTUDIANTE' } }).decision).toBe(
      'PERMITIDO',
    );
  });

  describe('horario por carrera', () => {
    it.each([
      ['TECNOLOGO', '07:29', false],
      ['TECNOLOGO', '07:30', true],
      ['TECNOLOGO', '14:30', true],
      ['TECNOLOGO', '14:31', false],
      ['TECNOLOGO', '15:00', false],
      ['INGENIERO', '14:59', false],
      ['INGENIERO', '15:00', true],
      ['INGENIERO', '20:00', true],
      ['INGENIERO', '20:01', false],
      ['INGENIERO', '10:00', false],
    ] as const)('%s a las %s: permitido = %s', (nivel, hora, permitido) => {
      expect(
        incumplidas({
          sujeto: { nivelCarrera: nivel },
          contexto: { fechaEntrega: mx(`2026-03-04T${hora}`) },
        }),
      ).toEqual(permitido ? [] : ['HORARIO_CARRERA']);
    });

    it('deniega si el perfil no indica el nivel', () => {
      expect(incumplidas({ sujeto: { nivelCarrera: null } })).toEqual([
        'HORARIO_CARRERA',
      ]);
    });
  });

  describe('anticipación de 24 horas', () => {
    const con = (fechaEntrega: string, recursos?: ArticuloPapeleta[]) =>
      incumplidas({ contexto: { fechaEntrega: mx(fechaEntrega) }, recursos });

    it('acepta exactamente 24 horas', () => {
      expect(con('2026-03-03T09:00')).toEqual([]);
    });
    it('rechaza 23 h 59 min', () => {
      expect(con('2026-03-03T08:59')).toEqual(['ANTICIPACION_24H']);
    });
    it('exime si todo es de entrega inmediata', () => {
      expect(
        con('2026-03-02T09:30', [articulo({ entregaInmediata: true })]),
      ).toEqual([]);
    });
    it('exige el plazo si un solo artículo no es inmediato, y lo nombra', () => {
      const r = evaluar({
        contexto: { fechaEntrega: mx('2026-03-02T09:30') },
        recursos: [
          articulo({ entregaInmediata: true, nombre: 'Guantes' }),
          articulo({ nombre: 'Bureta' }),
        ],
      });
      expect(r.decision).toBe('DENEGADO');
      expect(r.justificacion).toContain('Bureta');
      expect(r.justificacion).not.toContain('Guantes');
      expect(r.justificacion).toContain('03/03/2026 09:00');
    });
    it('rechaza una fecha pasada aunque sea inmediata', () => {
      expect(
        con('2026-03-02T08:00', [articulo({ entregaInmediata: true })]),
      ).toEqual(['ANTICIPACION_24H']);
    });
  });

  it('impide duplicar la papeleta de una práctica', () => {
    const r = evaluar({ contexto: { folioDuplicado: 'PAP-000007' } });
    expect(r.decision).toBe('DENEGADO');
    expect(r.justificacion).toContain('PAP-000007');
  });

  it('bloquea material exclusivo para docentes', () => {
    expect(
      incumplidas({ recursos: [articulo({ soloDocente: true })] }),
    ).toEqual(['EXCLUSIVO_DOCENTE']);
  });

  it('rechaza por existencias insuficientes e indica cuánto hay', () => {
    const r = evaluar({
      recursos: [articulo({ cantidadSolicitada: 11, cantidadDisponible: 10 })],
    });
    expect(r.justificacion).toContain('pediste 11, hay 10');
  });

  it('rechaza práctica o docente ajenos y condición irregular', () => {
    expect(incumplidas({ contexto: { practicaInscrita: false } })).toEqual([
      'PRACTICA_Y_DOCENTE',
    ]);
    expect(incumplidas({ contexto: { docenteRelacionado: false } })).toEqual([
      'PRACTICA_Y_DOCENTE',
    ]);
    expect(
      incumplidas({ sujeto: { condicionAcademica: 'IRREGULAR' } }),
    ).toEqual(['CONDICION_ACADEMICA']);
  });

  it('reporta todos los motivos a la vez', () => {
    expect(
      incumplidas({
        contexto: { fechaEntrega: mx('2026-03-02T16:00') },
        recursos: [articulo({ soloDocente: true, cantidadDisponible: 0 })],
      }),
    ).toEqual([
      'HORARIO_CARRERA',
      'ANTICIPACION_24H',
      'EXCLUSIVO_DOCENTE',
      'DISPONIBILIDAD',
    ]);
  });

  it('impide modificar una papeleta enviada', () => {
    const r = evaluar({
      accion: 'MODIFICAR_PAPELETA',
      contexto: { estadoPapeleta: 'AUTORIZADA' },
    });
    expect(r.decision).toBe('DENEGADO');
    expect(r.justificacion).toContain('no admite cambios');
  });

  describe('entrega', () => {
    const entregar = (ahora: string, identidadVerificada = true) =>
      incumplidas({
        accion: 'RECIBIR_PAPELETA',
        contexto: {
          ahora: mx(ahora),
          estadoPapeleta: 'AUTORIZADA',
          identidadVerificada,
        },
      });

    it('admite hasta 15 minutos de retraso', () => {
      expect(entregar('2026-03-04T10:15')).toEqual([]);
      expect(entregar('2026-03-04T10:16')).toEqual(['TOLERANCIA_15_MIN']);
    });
    it('exige verificar la identidad', () => {
      expect(entregar('2026-03-04T10:00', false)).toEqual([
        'IDENTIDAD_VERIFICADA',
      ]);
    });
  });

  it('deniega por defecto una acción sin reglas', () => {
    expect(evaluar({ accion: 'OTRA' as never }).decision).toBe('DENEGADO');
  });
});
