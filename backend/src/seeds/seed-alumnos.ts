import { hash } from 'bcryptjs';
import type { EntityManager } from 'typeorm';

import dataSource from '../data-source';

/**
 * Datos de demostración del rol Alumno.
 *
 * Es idempotente: puede ejecutarse varias veces y no sobrescribe registros
 * existentes, salvo la contraseña de las propias cuentas demo. Uso: `npm run seed` (después de `npm run migration:run`).
 */

/** Contraseña de todas las cuentas demo; cambiar con SEED_DEMO_PASSWORD. */
export const PASSWORD_DEMO = process.env.SEED_DEMO_PASSWORD || 'MotpiDemo2026';

const PERIODO = 'DEMO';

const ROLES = [
  ['ALUMNO', 'Alumno que solicita material de laboratorio'],
  ['DOCENTE', 'Docente responsable de prácticas'],
  ['ENCARGADO_LABORATORIO', 'Encargado del almacén de química'],
  ['ADMINISTRATIVO', 'Personal directivo y administrativo'],
  ['ADMINISTRADOR_SISTEMA', 'Administrador de MOTPI'],
];

const USUARIOS = [
  // Un alumno por nivel, para comprobar los dos horarios.
  {
    correo: 'tecnologo@motpi.test',
    nombre: 'Tania',
    apellido: 'Demo Tecnólogo',
    rol: 'ALUMNO',
    matricula: 'DEMO-T001',
    condicion: 'REGULAR',
    nivel: 'TECNOLOGO',
    carrera: 'Tecnólogo Químico',
    biometria: true,
  },
  {
    correo: 'ingeniero@motpi.test',
    nombre: 'Iván',
    apellido: 'Demo Ingeniero',
    rol: 'ALUMNO',
    matricula: 'DEMO-I001',
    condicion: 'REGULAR',
    nivel: 'INGENIERO',
    carrera: 'Ingeniería Química',
    biometria: true,
  },
  {
    correo: 'docente1@motpi.test',
    nombre: 'Diana',
    apellido: 'Demo Docente',
    rol: 'DOCENTE',
    matricula: 'DEMO-D001',
  },
  {
    correo: 'docente2@motpi.test',
    nombre: 'Darío',
    apellido: 'Demo Docente',
    rol: 'DOCENTE',
    matricula: 'DEMO-D002',
  },
  {
    correo: 'administrador@motpi.test',
    nombre: 'Ada',
    apellido: 'Demo Administradora',
    rol: 'ADMINISTRADOR_SISTEMA',
    matricula: 'DEMO-A001',
  },
  {
    correo: 'encargado@motpi.test',
    nombre: 'Elena',
    apellido: 'Demo Encargada',
    rol: 'ENCARGADO_LABORATORIO',
    matricula: 'DEMO-E001',
  },
];

const MATERIAS = [
  {
    clave: 'DEMO-QG1',
    nombre: 'Química General',
    docente: 'docente1@motpi.test',
    practicas: [
      'Material de laboratorio y normas de seguridad',
      'Preparación de soluciones',
      'Titulación ácido-base',
    ],
  },
  {
    clave: 'DEMO-QO1',
    nombre: 'Química Orgánica',
    docente: 'docente2@motpi.test',
    practicas: ['Destilación simple', 'Extracción con disolventes'],
  },
];

/**
 * Clasificaciones GHS de referencia. Antes de usarlas en operación real deben
 * cotejarse con la hoja de datos de seguridad (HDS) del proveedor.
 *
 * Lotes: [código, cantidad, días desde la entrada, días para caducar o null].
 */
type LoteDemo = [string, number, number, number | null];
const REACTIVOS: {
  cas: string;
  qr: string;
  nombre: string;
  formula: string;
  unidad: string;
  minima: number;
  clasificacion: string;
  palabra: string | null;
  ghs: string[];
  h: string[];
  medidas: string;
  soloDocente?: boolean;
  inmediata?: boolean;
  metodo?: 'FIFO';
  lotes: LoteDemo[];
}[] = [
  {
    cas: '7647-01-0',
    qr: 'REA-DEMO-HCL',
    nombre: 'Ácido clorhídrico 37 %',
    formula: 'HCl',
    unidad: 'MILILITROS',
    minima: 500,
    clasificacion: 'Corrosivo; irritante respiratorio',
    palabra: 'Peligro',
    ghs: ['GHS05', 'GHS07'],
    h: [
      'H290 Puede ser corrosivo para los metales',
      'H314 Provoca quemaduras graves en la piel y lesiones oculares',
      'H335 Puede irritar las vías respiratorias',
    ],
    medidas:
      'Trabajar en campana de extracción con guantes, bata y goggles. Agregar siempre el ácido al agua. En contacto con la piel, enjuagar con agua abundante y avisar al responsable.',
    // El lote B entró primero pero caduca después: permite distinguir FEFO de FIFO.
    lotes: [
      ['DEMO-HCL-A', 1000, 30, 60],
      ['DEMO-HCL-B', 2500, 90, 400],
    ],
  },
  {
    cas: '1310-73-2',
    qr: 'REA-DEMO-NAOH',
    nombre: 'Hidróxido de sodio',
    formula: 'NaOH',
    unidad: 'GRAMOS',
    minima: 200,
    clasificacion: 'Corrosivo',
    palabra: 'Peligro',
    ghs: ['GHS05'],
    h: [
      'H290 Puede ser corrosivo para los metales',
      'H314 Provoca quemaduras graves en la piel y lesiones oculares',
    ],
    medidas:
      'Usar guantes, bata y goggles. Disolver lentamente: la reacción con agua libera calor. Mantener el frasco cerrado, absorbe humedad.',
    lotes: [['DEMO-NAOH-A', 1000, 45, 700]],
  },
  {
    cas: '64-17-5',
    qr: 'REA-DEMO-ETOH',
    nombre: 'Etanol 96 %',
    formula: 'C2H5OH',
    unidad: 'MILILITROS',
    minima: 1000,
    clasificacion: 'Líquido inflamable; irritante ocular',
    palabra: 'Peligro',
    ghs: ['GHS02', 'GHS07'],
    h: [
      'H225 Líquido y vapores muy inflamables',
      'H319 Provoca irritación ocular grave',
    ],
    medidas:
      'Mantener lejos de llamas, chispas y superficies calientes. Usar en área ventilada con goggles.',
    // Por debajo del mínimo: muestra la alerta de existencias bajas.
    lotes: [['DEMO-ETOH-A', 600, 20, 500]],
  },
  {
    cas: '67-64-1',
    qr: 'REA-DEMO-ACET',
    nombre: 'Acetona',
    formula: 'C3H6O',
    unidad: 'MILILITROS',
    minima: 500,
    clasificacion: 'Líquido inflamable; irritante ocular',
    palabra: 'Peligro',
    ghs: ['GHS02', 'GHS07'],
    h: [
      'H225 Líquido y vapores muy inflamables',
      'H319 Provoca irritación ocular grave',
      'H336 Puede provocar somnolencia o vértigo',
    ],
    medidas:
      'Usar en campana o área ventilada, lejos de fuentes de ignición. No verter al drenaje.',
    lotes: [['DEMO-ACET-A', 2000, 15, 600]],
  },
  {
    cas: '7647-14-5',
    qr: 'REA-DEMO-NACL',
    nombre: 'Cloruro de sodio',
    formula: 'NaCl',
    unidad: 'GRAMOS',
    minima: 200,
    clasificacion: 'No clasificado como peligroso',
    palabra: null,
    ghs: [],
    h: [],
    medidas: 'Buenas prácticas generales de laboratorio: bata y goggles.',
    inmediata: true,
    metodo: 'FIFO',
    lotes: [['DEMO-NACL-A', 2000, 60, null]],
  },
  {
    cas: '7758-99-8',
    qr: 'REA-DEMO-CUSO4',
    nombre: 'Sulfato de cobre(II) pentahidratado',
    formula: 'CuSO4·5H2O',
    unidad: 'GRAMOS',
    minima: 100,
    clasificacion:
      'Nocivo por ingestión; lesión ocular grave; peligroso para el medio acuático',
    palabra: 'Peligro',
    ghs: ['GHS05', 'GHS07', 'GHS09'],
    h: [
      'H302 Nocivo en caso de ingestión',
      'H318 Provoca lesiones oculares graves',
      'H410 Muy tóxico para los organismos acuáticos, con efectos duraderos',
    ],
    medidas:
      'Usar guantes y goggles. Evitar generar polvo. Recolectar los residuos en el contenedor de metales pesados.',
    // Sin existencias: muestra la falta de disponibilidad.
    lotes: [],
  },
  {
    cas: '7664-93-9',
    qr: 'REA-DEMO-H2SO4',
    nombre: 'Ácido sulfúrico 98 %',
    formula: 'H2SO4',
    unidad: 'MILILITROS',
    minima: 500,
    clasificacion: 'Corrosivo',
    palabra: 'Peligro',
    ghs: ['GHS05'],
    h: [
      'H290 Puede ser corrosivo para los metales',
      'H314 Provoca quemaduras graves en la piel y lesiones oculares',
    ],
    medidas:
      'Manejo exclusivo del docente, en campana y con protección completa. Nunca agregar agua al ácido concentrado.',
    soloDocente: true,
    lotes: [['DEMO-H2SO4-A', 1000, 40, 800]],
  },
  {
    cas: '7761-88-8',
    qr: 'REA-DEMO-AGNO3',
    nombre: 'Nitrato de plata',
    formula: 'AgNO3',
    unidad: 'GRAMOS',
    minima: 25,
    clasificacion: 'Comburente; corrosivo; peligroso para el medio acuático',
    palabra: 'Peligro',
    ghs: ['GHS03', 'GHS05', 'GHS09'],
    h: [
      'H272 Puede agravar un incendio; comburente',
      'H314 Provoca quemaduras graves en la piel y lesiones oculares',
      'H410 Muy tóxico para los organismos acuáticos, con efectos duraderos',
    ],
    medidas:
      'Manejo exclusivo del docente. Proteger de la luz y alejar de materiales combustibles. Mancha la piel.',
    soloDocente: true,
    lotes: [['DEMO-AGNO3-A', 100, 25, 365]],
  },
];

const MATERIALES = [
  {
    qr: 'MAT-DEMO-VASO',
    nombre: 'Vaso de precipitados 250 mL',
    categoria: 'Vidriería',
    total: 30,
    minima: 5,
    horas: 72,
  },
  {
    qr: 'MAT-DEMO-MATRAZ',
    nombre: 'Matraz Erlenmeyer 250 mL',
    categoria: 'Vidriería',
    total: 25,
    minima: 5,
    horas: 72,
  },
  {
    qr: 'MAT-DEMO-BURETA',
    nombre: 'Bureta 50 mL',
    categoria: 'Vidriería',
    total: 8,
    minima: 3,
    horas: 24,
  },
  {
    qr: 'MAT-DEMO-PROBETA',
    nombre: 'Probeta graduada 100 mL',
    categoria: 'Vidriería',
    total: 4,
    minima: 4,
    horas: 48,
  },
  {
    qr: 'MAT-DEMO-GOGGLES',
    nombre: 'Goggles de seguridad',
    categoria: 'Protección personal',
    total: 20,
    minima: 5,
    horas: 24,
    inmediata: true,
  },
  {
    qr: 'MAT-DEMO-BALANZA',
    nombre: 'Balanza analítica',
    categoria: 'Instrumentos',
    total: 2,
    minima: 1,
    horas: 8,
    soloDocente: true,
  },
  {
    qr: 'MAT-DEMO-FILTRO',
    nombre: 'Papel filtro (pieza)',
    categoria: 'Consumibles',
    total: 200,
    minima: 50,
    horas: 72,
    consumible: true,
    inmediata: true,
  },
  {
    qr: 'MAT-DEMO-GUANTES',
    nombre: 'Guantes de nitrilo (par)',
    categoria: 'Consumibles',
    total: 100,
    minima: 30,
    horas: 72,
    consumible: true,
    inmediata: true,
  },
];

async function sembrarUsuarios(m: EntityManager) {
  for (const [nombre, descripcion] of ROLES) {
    await m.query(
      `INSERT INTO roles (nombre, descripcion) VALUES ($1, $2)
       ON CONFLICT (nombre) DO NOTHING`,
      [nombre, descripcion],
    );
  }

  const passwordHash = await hash(PASSWORD_DEMO, 10);
  for (const u of USUARIOS) {
    await m.query(
      `INSERT INTO usuarios (nombre, apellido, correo, password_hash, matricula,
         condicion_academica, nivel_carrera, carrera, biometria_registrada, id_rol)
       SELECT $1, $2, $3, $4, $5, $6, $7, $8, $9, id_rol FROM roles WHERE nombre = $10
       ON CONFLICT DO NOTHING`,
      [
        u.nombre,
        u.apellido,
        u.correo,
        passwordHash,
        u.matricula,
        u.condicion ?? null,
        u.nivel ?? null,
        u.carrera ?? null,
        u.biometria ?? false,
        u.rol,
      ],
    );
    // Permite cambiar SEED_DEMO_PASSWORD y repetir el seed. La matrícula DEMO-
    // evita tocar una cuenta real que ya usara ese correo.
    await m.query(
      `UPDATE usuarios SET password_hash = $1 WHERE correo = $2 AND matricula = $3`,
      [passwordHash, u.correo, u.matricula],
    );
  }
}

async function sembrarAcademico(m: EntityManager) {
  for (const materia of MATERIAS) {
    await m.query(
      `INSERT INTO materias (nombre, clave) VALUES ($1, $2) ON CONFLICT (clave) DO NOTHING`,
      [materia.nombre, materia.clave],
    );
    for (const [i, practica] of materia.practicas.entries()) {
      await m.query(
        `INSERT INTO practicas (id_materia, numero, nombre)
         SELECT id_materia, $2, $3 FROM materias WHERE clave = $1
         ON CONFLICT DO NOTHING`,
        [materia.clave, i + 1, practica],
      );
    }
    // Todos los alumnos demo cursan ambas materias.
    await m.query(
      `INSERT INTO inscripciones (periodo, id_usuario, id_materia, id_docente)
       SELECT $1, a.id_usuario, mat.id_materia, d.id_usuario
       FROM usuarios a, materias mat, usuarios d
       WHERE a.correo = ANY($2) AND mat.clave = $3 AND d.correo = $4
       ON CONFLICT DO NOTHING`,
      [
        PERIODO,
        ['tecnologo@motpi.test', 'ingeniero@motpi.test'],
        materia.clave,
        materia.docente,
      ],
    );
  }
}

async function sembrarInventario(m: EntityManager) {
  for (const r of REACTIVOS) {
    const creados: { id_reactivo: string }[] = await m.query(
      `INSERT INTO reactivos (nombre, "numeroCas", "formulaQuimica", "unidadMedida",
         "existenciaMinima", "clasificacionPeligrosidad", "palabraAdvertencia",
         "pictogramasGhs", "frasesH", "medidasSeguridad", "soloDocente",
         "entregaInmediata", "metodoAsignacion", "codigoQr")
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
       ON CONFLICT DO NOTHING RETURNING id_reactivo`,
      [
        r.nombre,
        r.cas,
        r.formula,
        r.unidad,
        r.minima,
        r.clasificacion,
        r.palabra,
        r.ghs,
        r.h,
        r.medidas,
        r.soloDocente ?? false,
        r.inmediata ?? false,
        r.metodo ?? 'FEFO',
        r.qr,
      ],
    );

    if (creados.length === 0) {
      // El CAS ya estaba registrado: solo se completa su ficha de seguridad si
      // está vacía. No se agregan lotes para no falsear existencias reales.
      await m.query(
        `UPDATE reactivos SET "clasificacionPeligrosidad" = $2, "palabraAdvertencia" = $3,
           "pictogramasGhs" = $4, "frasesH" = $5, "medidasSeguridad" = $6
         WHERE "numeroCas" = $1 AND "clasificacionPeligrosidad" IS NULL`,
        [r.cas, r.clasificacion, r.palabra, r.ghs, r.h, r.medidas],
      );
      continue;
    }

    for (const [codigo, cantidad, diasEntrada, diasCaducidad] of r.lotes) {
      await m.query(
        `WITH lote AS (
           INSERT INTO lotes (codigo, "cantidadInicial", "existenciaActual", "fechaEntrada",
             "fechaCaducidad", id_reactivo)
           VALUES ($1, $2, $2, CURRENT_DATE - $3::int, CURRENT_DATE + $4::int, $5)
           ON CONFLICT DO NOTHING RETURNING id_lote
         )
         INSERT INTO movimientos (tipo, cantidad, "existenciaAnterior", "existenciaNueva",
           observaciones, id_lote)
         SELECT 'ENTRADA', $2, 0, $2, 'Entrada de demostración', id_lote FROM lote`,
        [codigo, cantidad, diasEntrada, diasCaducidad, creados[0].id_reactivo],
      );
    }
  }

  for (const x of MATERIALES) {
    await m.query(
      `INSERT INTO materiales (nombre, categoria, consumible, existencia_total,
         existencia_disponible, existencia_minima, solo_docente, entrega_inmediata,
         horas_maximas_prestamo, codigo_qr)
       VALUES ($1,$2,$3,$4,$4,$5,$6,$7,$8,$9) ON CONFLICT DO NOTHING`,
      [
        x.nombre,
        x.categoria,
        x.consumible ?? false,
        x.total,
        x.minima,
        x.soloDocente ?? false,
        x.inmediata ?? false,
        x.horas,
        x.qr,
      ],
    );
  }
}

/** Aplica todos los datos demo dentro de la transacción recibida. */
export async function sembrar(m: EntityManager) {
  await sembrarUsuarios(m);
  await sembrarAcademico(m);
  await sembrarInventario(m);
}

async function main() {
  // Las cuentas demo comparten una contraseña conocida.
  if (process.env.NODE_ENV === 'production') {
    throw new Error('El seed de demostración no se ejecuta en producción.');
  }

  await dataSource.initialize();
  try {
    await dataSource.transaction(sembrar);
    console.log('Seed de demostración aplicado. Cuentas:');
    for (const u of USUARIOS) console.log(`  ${u.rol.padEnd(22)} ${u.correo}`);
  } finally {
    await dataSource.destroy();
  }
}

// Las pruebas importan `sembrar` sin ejecutar el script.
if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
