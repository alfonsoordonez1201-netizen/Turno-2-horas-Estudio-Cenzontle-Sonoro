# Celutaller — ventas por mostrador, WhatsApp y tienda web

Sistema de ventas y taller de celulares. Precios en pesos mexicanos (MXN). Todo el texto está en español.

## Pantallas
| Ruta | Quién | Para qué |
|---|---|---|
| `/` | Público | Catálogo, carrito y «Comprar para entrega a domicilio» |
| `/cotizador` | Público | Modelo + falla + fotos → «Presupuesto estimado» (WhatsApp) |
| `/portal` | Cliente | Aprobar presupuesto, estado, devolución y garantía |
| `/mostrador` | Mostrador | Cobro rápido (F2 o `/` busca, Enter agrega, F9 cobra), pedidos web, transferencias |
| `/tecnico` | Técnico | Diagnóstico, consumir refacción, marcar listo |
| `/reparto` | Reparto | Hoja de ruta por zona y ventana, capacidad, entregado / ausente |
| `/admin` | Administración | Descuentos, cierre de caja, informes y CSV, compras, registro, equipo |
| `/demo` | Solo vista previa | Cuentas de prueba (contraseña `Taller2026!`) |

## Reglas clave
- Disponible = físico − reservado. La web nunca muestra lo reservado como libre.
- Web y WhatsApp reservan; la reparación reserva al aprobar el presupuesto; el mostrador descuenta al instante. Pedido web sin confirmar a las 24 h → «Vencido» y se libera.
- Dos canales no venden la última unidad: la base rechaza el segundo y la pantalla muestra el conflicto.
- Cada acción es un comando con identificador: mismo id y mismos datos = un solo efecto; mismo id con otros datos = rechazo; revisión vieja = rechazo sin cambios; un error a medias deshace todo.
- Costo promedio ponderado al recibir compras; el margen usa el costo del día de la venta.
- Devolución ≤ 7 días, sin uso y en su empaque: nota de crédito por el precio pagado (nunca el envío). Garantía ≤ 30 días, misma falla, sin costo.
- Descuento > 10 %: queda «Pendiente de autorización» hasta que lo apruebe administración.
- Envío: Centro $60, media $90, periférica $140; gratis desde $1.500; servicio a domicilio +$250. Ventanas 10:00–14:00 y 15:00–19:00. Horario: lun–vie 10–19, sáb 11:30–18:30.

- Informes: se calculan sobre cobros y reembolsos (venta neta = cobros − reembolsos); el CSV trae las mismas filas.
- Las refacciones tienen su propio stock de taller, separado de vitrina y bodega.
- Número de serie: es una sola unidad (ejemplo: SD-256, serie SN-SD256-000871).
- Cierre de caja: las correcciones se guardan como ajustes ligados; el cierre original no cambia.

## Seguridad (adaptación del «RLS»)
No hay Supabase: la base es D1 (SQLite) y los permisos se aplican en el servidor. El cliente solo ve sus pedidos; reparto solo su ruta aunque cambie el id; quien se registra es cliente; un correo sin confirmar no da acceso a pedidos comprados con ese correo; el catálogo público no trae costos ni stock exacto.

## Datos de ejemplo
`scripts/seed.ts` (solo desarrollo): 60 productos, 25 refacciones, mano de obra, proveedores, 17 pedidos, 12 reparaciones, devoluciones, 6 comandos, 2 propuestas de transferencia, 1 cierre de caja y 1 ajuste. Se pueden editar o borrar. Caso del cargador 20 W: 1 en vitrina, 0 en bodega.
`npx tsx scripts/acceptance.ts` prueba el caso de aceptación, el último número de serie, la devolución doble, el deshacer ante un error y la conciliación del informe, y limpia lo que crea.

## Ejecutar
`npm install` · `npm run db:migrate` · `npx tsx scripts/seed.ts` · `npm run dev`. El SQL completo está en `schema.sql`.
Tarea por hora que libera reservas vencidas: `npx tsx scripts/cron-setup.ts <url> dev`.
