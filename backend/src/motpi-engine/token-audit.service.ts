import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource, EntityManager } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import { randomUUID } from 'crypto';

import { TokenAutorizacion } from '../prestamos/entities/token-autorizacion.entity';
import { SolicitudPrestamo } from '../prestamos/entities/solicitud-prestamo.entity';

interface JwtPayloadMotpi {
  sub: string;
  jti: string;
  solicitudId: string;
  iss: string;
  exp: number;
}

export interface TokenConsumido {
  jti: string;
  estado: string;
  fecha_consumo: Date;
}

@Injectable()
export class TokenAuditService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  /**
   * Registra un `jti` nuevo y firma su JWT.
   *
   * @param expira Vencimiento del JWT. Si se omite aplica el del módulo (15
   * minutos); las papeletas lo extienden hasta el límite de su entrega.
   */
  async issueToken(
    solicitud: SolicitudPrestamo,
    manager: EntityManager,
    expira?: Date,
  ): Promise<{ jti: string; token: string }> {
    const jti = randomUUID();

    const tokenRepository = manager.getRepository(TokenAutorizacion);

    await tokenRepository.save(
      tokenRepository.create({
        jti,
        estado: 'ISSUED',
        fecha_consumo: null,
        solicitud,
      }),
    );

    return { jti, token: await this.firmar(solicitud, jti, expira) };
  }

  /**
   * Firma el JWT de un `jti` ya registrado. Permite volver a mostrar el
   * comprobante sin guardar el JWT: la unicidad depende del `jti`, no de
   * cuántas copias firmadas existan.
   */
  firmar(
    solicitud: SolicitudPrestamo,
    jti: string,
    expira?: Date,
  ): Promise<string> {
    const datos = {
      sub: solicitud.usuario.id_usuario,
      jti,
      solicitudId: solicitud.id_solicitud,
    };

    if (!expira) return this.jwtService.signAsync(datos);

    const segundos = Math.ceil((expira.getTime() - Date.now()) / 1000);
    return this.jwtService.signAsync(datos, {
      expiresIn: Math.max(segundos, 1),
    });
  }

  /** Verifica firma, emisor, vigencia y correspondencia con la BD. */
  async verificar(tokenJwt: string): Promise<TokenAutorizacion> {
    let payload: JwtPayloadMotpi;

    try {
      payload = await this.jwtService.verifyAsync<JwtPayloadMotpi>(tokenJwt, {
        algorithms: ['HS256'],
        // Debe ser el mismo emisor con el que firma JwtModule.
        issuer: this.config.getOrThrow<string>('JWT_ISSUER'),
      });
    } catch {
      throw new BadRequestException('JWT inválido, alterado o expirado.');
    }

    if (!payload.sub || !payload.jti || !payload.solicitudId) {
      throw new BadRequestException('El JWT no contiene los datos requeridos.');
    }

    const registro = await this.dataSource
      .getRepository(TokenAutorizacion)
      .findOne({
        where: { jti: payload.jti },
        relations: { solicitud: { usuario: true } },
      });

    if (
      !registro ||
      registro.solicitud.id_solicitud !== payload.solicitudId ||
      registro.solicitud.usuario.id_usuario !== payload.sub
    ) {
      throw new BadRequestException(
        'El JWT no corresponde a un registro de autorización válido.',
      );
    }

    return registro;
  }

  /**
   * Consume el `jti` en una sola sentencia condicionada. PostgreSQL bloquea la
   * fila durante el UPDATE: de dos intentos simultáneos solo uno la encuentra
   * en ISSUED, y el otro se rechaza como repetición.
   */
  async consumirJti(
    jti: string,
    solicitudId: string,
    manager: EntityManager = this.dataSource.manager,
  ): Promise<TokenConsumido> {
    const resultado = await manager
      .createQueryBuilder()
      .update(TokenAutorizacion)
      .set({
        estado: 'CONSUMED',
        fecha_consumo: () => 'CURRENT_TIMESTAMP',
      })
      .where('jti = :jti', { jti })
      .andWhere('id_solicitud = :solicitudId', { solicitudId })
      .andWhere('estado = :estado', { estado: 'ISSUED' })
      .returning(['jti', 'estado', 'fecha_consumo'])
      .execute();

    if (resultado.affected !== 1) {
      throw new BadRequestException(
        'Token inválido o ya utilizado. Posible intento de Replay Attack.',
      );
    }

    return (resultado.raw as TokenConsumido[])[0];
  }

  /** Anula el token de una papeleta cancelada que nunca se entregó. */
  async revocar(solicitudId: string, manager: EntityManager): Promise<void> {
    await manager
      .createQueryBuilder()
      .update(TokenAutorizacion)
      .set({ estado: 'REVOKED' })
      .where('id_solicitud = :solicitudId', { solicitudId })
      .andWhere('estado = :estado', { estado: 'ISSUED' })
      .execute();
  }

  /** Consumo directo, usado por el flujo de préstamo de equipos. */
  async consumeToken(tokenJwt: string) {
    const registro = await this.verificar(tokenJwt);

    // Este endpoint es público. Si aceptara papeletas, su token podría gastarse
    // sin entregar el material ni verificar la identidad.
    if (registro.solicitud.tipo === 'PAPELETA') {
      throw new BadRequestException(
        'El token de una papeleta solo se consume al entregar el material.',
      );
    }

    const consumido = await this.consumirJti(
      registro.jti,
      registro.solicitud.id_solicitud,
    );

    return {
      success: true,
      jti: consumido.jti,
      status: consumido.estado,
      consumedAt: consumido.fecha_consumo,
    };
  }
}
