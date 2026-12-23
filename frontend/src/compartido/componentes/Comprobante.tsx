import QRCode from 'qrcode'
import { useCallback } from 'react'

import type { ApiPortal } from '../api'
import { ESTADOS, cantidad, fechaHora } from '../formato'
import { useConsulta } from '../hooks'
import { Cargable, Modal } from './Comunes'

const AVISO_TOKEN = {
  ISSUED: 'Válido para una sola entrega.',
  CONSUMED: 'Token usado: el material ya se entregó.',
  REVOKED: 'Token anulado: la papeleta se canceló.',
}

/** Comprobante con formato de ticket de 80 mm. */
export default function Comprobante({
  api,
  id,
  onCerrar,
}: {
  api: ApiPortal
  id: string
  onCerrar: () => void
}) {
  const consultar = useCallback(async () => {
    const datos = await api.comprobante(id)
    // El QR lleva el JWT firmado, que el almacén escanea al entregar.
    const qr = datos.jwt
      ? await QRCode.toDataURL(datos.jwt, {
          errorCorrectionLevel: 'L',
          margin: 2,
          width: 640,
        })
      : null
    return { ...datos, qr }
  }, [api, id])
  const consulta = useConsulta(consultar)

  return (
    <Modal titulo="Comprobante" onCerrar={onCerrar}>
      <Cargable consulta={consulta}>
        {({ papeleta: p, solicitante, qr, fechaEmision }) => (
          <>
            {/* Aquí y no en el CSS global: solo debe regir con el ticket abierto. */}
            <style>{'@page { size: 80mm 200mm; margin: 4mm; }'}</style>
            <article className="al-ticket">
              <h4>MOTPI · Almacén de química</h4>
              <p className="folio">{p.folio}</p>
              <p>{ESTADOS[p.estado].texto}</p>
              <hr />
              <p><b>{solicitante.rol === 'DOCENTE' ? 'Docente' : 'Alumno'}:</b> {solicitante.nombre}</p>
              <p><b>Registro:</b> {solicitante.numeroRegistro}</p>
              {solicitante.carrera && <p><b>Carrera:</b> {solicitante.carrera}</p>}
              <p><b>Práctica:</b> {p.practica.numero}. {p.practica.nombre}</p>
              <p><b>Materia:</b> {p.practica.materia}</p>
              {solicitante.rol === 'ALUMNO' && <p><b>Docente:</b> {p.docente}</p>}
              <p><b>Entrega:</b> {fechaHora(p.fechaEntrega)}</p>
              <p><b>Tolerancia hasta:</b> {fechaHora(p.fechaLimiteTolerancia)}</p>
              {p.prestamo && (
                <p><b>Devolver antes de:</b> {fechaHora(p.prestamo.fechaLimite)}</p>
              )}
              <hr />
              <ul>
                {p.articulos.map((a) => (
                  <li key={a.id}>
                    <span>{a.nombre}</span>
                    <span>{cantidad(a.cantidad, a.unidad)}</span>
                  </li>
                ))}
              </ul>
              <hr />
              {qr && <img src={qr} alt="Código QR con el token de entrega" />}
              <p className="centro">{AVISO_TOKEN[p.token!.estado]}</p>
              <p className="centro jti">{p.token!.jti}</p>
              <p className="centro">Emitido: {fechaHora(fechaEmision)}</p>
            </article>
            <button
              type="button"
              className="al-boton principal"
              onClick={() => window.print()}
            >
              Imprimir ticket
            </button>
          </>
        )}
      </Cargable>
    </Modal>
  )
}
