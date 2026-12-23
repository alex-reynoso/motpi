import { Injectable } from '@nestjs/common';
import {
  Accion,
  CondicionAcademica,
  EvaluateAccessDto,
  EvaluateMultipleAccessDto,
  TipoRecurso,
} from './dto/evaluate-access.dto';

import { normalizarRol } from '../auth/roles';
import { REGLAS_ALUMNO } from './politicas/reglas-alumno';
import { REGLAS_ALMACEN } from './politicas/reglas-almacen';
import { REGLAS_DOCENTE } from './politicas/reglas-docente';
import type {
  EvaluacionPapeleta,
  ResultadoPapeleta,
} from './politicas/tipos';

const REGLAS = [...REGLAS_ALUMNO, ...REGLAS_DOCENTE, ...REGLAS_ALMACEN];

export type Decision = 'PERMITIDO' | 'DENEGADO';

export interface EvaluationResult {
  decision: Decision;
  justificacion: string;
}

@Injectable()
export class EngineService {
  /**
   * ================================================================
   * MOTPI - Módulo de Hian
   * ================================================================
   *
   * RESPONSABILIDAD:
   *   Evaluar políticas ABAC.
   *
   * NO RESPONSABILIDADES:
   *   - Generar tokens
   *   - Consumir tokens
   *   - Registrar auditoría
   *   - Manejar HTTP
   *
   * Entrada:
   *   Sujeto + Recurso + Acción + Contexto
   *
   * Salida:
   *   Decision + Justificación
   * ================================================================
   */

  /**
   * Asociación entre tipo de equipo y materia académica.
   */
  private readonly recursoMateria: Record<TipoRecurso, string[]> = {
    [TipoRecurso.OSCILOSCOPIO]: ['Sistemas Electrónicos', 'Circuitos'],
    [TipoRecurso.MULTIMETRO]: ['Sistemas Electrónicos', 'Circuitos'],
    [TipoRecurso.FUENTE_VARIABLE]: ['Sistemas Electrónicos', 'Circuitos'],
    [TipoRecurso.GENERADOR_SEÑALES]: [
      'Sistemas Electrónicos',
      'Circuitos',
    ],
  };

  evaluate(dto: EvaluateAccessDto): EvaluationResult {
    // Validación de la acción.
    if (dto.accion !== Accion.PRESTAMO) {
      return {
        decision: 'DENEGADO',
        justificacion: 'Acción no autorizada por la política institucional.',
      };
    }

    // REGLA 1: Condición académica.
    if (dto.sujeto.condicionAcademica !== CondicionAcademica.REGULAR) {
      return {
        decision: 'DENEGADO',
        justificacion: 'Condición académica irregular detectada.',
      };
    }

    // REGLA 2: Horario del laboratorio.
    const minutosSolicitud = this.convertirHoraAMinutos(
      dto.contexto.horaSolicitud,
    );

    const inicioLaboratorio = 8 * 60;
    const finLaboratorio = 18 * 60;

    if (
      minutosSolicitud < inicioLaboratorio ||
      minutosSolicitud > finLaboratorio
    ) {
      return {
        decision: 'DENEGADO',
        justificacion:
          'Solicitud fuera del horario de atención del laboratorio.',
      };
    }

    // REGLA 3: Materia asociada al recurso.
    const materiasPermitidas =
      this.recursoMateria[dto.recurso.tipo] ?? [];

    const estaInscrito = dto.sujeto.materiasInscritas.some((materia) =>
      materiasPermitidas.some(
        (permitida) =>
          permitida.toLowerCase() === materia.toLowerCase(),
      ),
    );

    if (!estaInscrito) {
      return {
        decision: 'DENEGADO',
        justificacion:
          'El estudiante no está inscrito en la materia vinculada al recurso.',
      };
    }

    // Validación adicional: materia actual inscrita.
    const materiaActualInscrita =
      dto.sujeto.materiasInscritas.some(
        (materia) =>
          materia.toLowerCase() ===
          dto.contexto.materiaActual.toLowerCase(),
      );

    if (!materiaActualInscrita) {
      return {
        decision: 'DENEGADO',
        justificacion:
          'El estudiante no está inscrito en la materia vinculada al recurso.',
      };
    }

    // Todas las reglas fueron satisfechas.
    return {
      decision: 'PERMITIDO',
      justificacion:
        'Solicitud autorizada: El sujeto cumple con la materia, horario y condición académica requerida.',
    };
  }
 
  evaluateMultiple(
    dto: EvaluateMultipleAccessDto,
  ): EvaluationResult & {
    resultados: {
      recursoId: string;
      decision: Decision;
      justificacion: string;
    }[];
  } {
    const resultados = dto.recursos.map((recurso) => {
      const resultado = this.evaluate({
        sujeto: dto.sujeto,
        recurso,
        accion: dto.accion,
        contexto: dto.contexto,
      });

      return {
        recursoId: recurso.id,
        decision: resultado.decision,
        justificacion: resultado.justificacion,
      };
    });

    const recursosDenegados = resultados.filter(
      (resultado) => resultado.decision === 'DENEGADO',
    );

    if (recursosDenegados.length > 0) {
      return {
        decision: 'DENEGADO',
        justificacion: recursosDenegados
          .map(
            (resultado) =>
              `Equipo ${resultado.recursoId}: ${resultado.justificacion}`,
          )
          .join(' | '),
        resultados,
      };
    }

    return {
      decision: 'PERMITIDO',
      justificacion:
        'Todos los equipos cumplen las políticas institucionales de autorización.',
      resultados,
    };
  }

  /**
   * Evalúa una papeleta contra las reglas que aplican a la acción y al rol.
   *
   * No se detiene en la primera falla: el alumno recibe todos los motivos en
   * una sola respuesta y puede corregir la papeleta completa.
   */
  evaluarPapeleta(evaluacion: EvaluacionPapeleta): ResultadoPapeleta {
    const rol = normalizarRol(evaluacion.sujeto.rol);
    const reglas = REGLAS.filter(
      (regla) =>
        regla.acciones.includes(evaluacion.accion) &&
        (!regla.roles || regla.roles.includes(rol)),
    ).map((regla) => ({
      codigo: regla.codigo,
      ...regla.evaluar(evaluacion),
    }));

    // Denegar por defecto: una acción sin reglas nunca debe autorizarse.
    if (reglas.length === 0) {
      return {
        decision: 'DENEGADO',
        justificacion: 'No existe una política que autorice esta acción.',
        reglas,
      };
    }

    const incumplidas = reglas.filter((regla) => !regla.cumple);

    return {
      decision: incumplidas.length === 0 ? 'PERMITIDO' : 'DENEGADO',
      justificacion: (incumplidas.length === 0 ? reglas : incumplidas)
        .map((regla) => regla.mensaje)
        .join(' '),
      reglas,
    };
  }

  private convertirHoraAMinutos(hora: string): number {
    const [horas, minutos] = hora.split(':').map(Number);
    return horas * 60 + minutos;
  }
} 