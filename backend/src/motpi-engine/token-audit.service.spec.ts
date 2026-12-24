import { JwtService } from '@nestjs/jwt';
import type { ConfigService } from '@nestjs/config';
import type { DataSource } from 'typeorm';

import { TokenAuditService } from './token-audit.service';

/**
 * Doble de la BD: aplica el UPDATE solo si la fila sigue en ISSUED, como
 * PostgreSQL. La concurrencia real se prueba en test/papeletas.e2e-spec.ts.
 */
function crearServicio(tipo: 'EQUIPO' | 'PAPELETA') {
  const fila = {
    jti: '7b0c2c1e-6f1c-4a59-9b51-0d1f0f0f0f0f',
    estado: 'ISSUED',
    solicitud: {
      id_solicitud: 's1',
      tipo,
      usuario: { id_usuario: 'u1' },
    },
  };
  const condiciones: Record<string, string> = {};
  const builder = {
    update: () => builder,
    set: () => builder,
    where: (_sql: string, p: object) => (
      Object.assign(condiciones, p),
      builder
    ),
    andWhere: (_sql: string, p: object) => (
      Object.assign(condiciones, p),
      builder
    ),
    returning: () => builder,
    execute: () => {
      if (fila.jti !== condiciones.jti || fila.estado !== condiciones.estado) {
        return Promise.resolve({ affected: 0, raw: [] });
      }
      fila.estado = 'CONSUMED';
      return Promise.resolve({
        affected: 1,
        raw: [
          { jti: fila.jti, estado: fila.estado, fecha_consumo: new Date() },
        ],
      });
    },
  };
  const dataSource = {
    manager: { createQueryBuilder: () => builder },
    getRepository: () => ({ findOne: () => Promise.resolve(fila) }),
  } as unknown as DataSource;
  const jwt = new JwtService({
    secret: 'secreto-de-prueba',
    signOptions: { issuer: 'motpi', expiresIn: '15m' },
  });
  const config = { getOrThrow: () => 'motpi' } as unknown as ConfigService;

  const firmar = () =>
    jwt.signAsync({ sub: 'u1', jti: fila.jti, solicitudId: 's1' });

  return {
    servicio: new TokenAuditService(dataSource, jwt, config),
    fila,
    firmar,
  };
}

describe('TokenAuditService', () => {
  it('consume un jti una sola vez y rechaza la repetición', async () => {
    const { servicio, firmar } = crearServicio('EQUIPO');
    const token = await firmar();

    await expect(servicio.consumeToken(token)).resolves.toMatchObject({
      status: 'CONSUMED',
    });
    await expect(servicio.consumeToken(token)).rejects.toThrow('ya utilizado');
  });

  it('rechaza un JWT alterado', async () => {
    const { servicio, fila, firmar } = crearServicio('EQUIPO');
    const token = await firmar();
    const [cabecera, , firma] = token.split('.');
    const otro = Buffer.from('{"sub":"u2"}').toString('base64url');

    await expect(
      servicio.consumeToken(`${cabecera}.${otro}.${firma}`),
    ).rejects.toThrow('inválido');
    expect(fila.estado).toBe('ISSUED');
  });

  it('no gasta el token de una papeleta desde el endpoint público', async () => {
    const { servicio, fila, firmar } = crearServicio('PAPELETA');
    const token = await firmar();

    await expect(servicio.consumeToken(token)).rejects.toThrow('al entregar');
    expect(fila.estado).toBe('ISSUED');
  });
});
