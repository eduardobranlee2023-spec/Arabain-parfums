import React from 'react';
import Link from 'next/link';
import { ArrowLeft, ShieldCheck } from 'lucide-react';

export default function TerminosPage() {
  return (
    <div className="min-h-screen bg-[#050507] px-4 py-10 text-zinc-200">
      <div className="mx-auto max-w-3xl">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-gold-400 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver a la tienda
        </Link>

        <div className="mt-6 rounded-3xl border border-gold-500/20 bg-obsidian-900/70 p-6 sm:p-10">
          <div className="flex items-center gap-2.5 text-gold-400">
            <ShieldCheck className="h-6 w-6" />
            <span className="text-xs font-semibold uppercase tracking-[0.2em]">
              Políticas de la Tienda
            </span>
          </div>
          <h1 className="mt-2 font-serif text-3xl font-bold text-white">Términos y Condiciones</h1>
          <p className="mt-2 text-xs text-zinc-400">
            Arabian Perfumes ARG • Av. Luis Vernet 3860, B1842 Monte Grande, Provincia de Buenos Aires
          </p>

          <div className="mt-8 space-y-6 text-sm leading-relaxed text-zinc-300">
            <section>
              <h2 className="font-serif text-lg font-semibold text-gold-300">1. Productos y autenticidad</h2>
              <p className="mt-1.5 text-xs sm:text-sm">
                La tienda ofrece perfumes originales y réplicas. La ficha de cada producto identifica cuál de las dos categorías corresponde antes de comprar. Los decants son fracciones de fragancia en un atomizador y no un frasco original sellado, salvo que la publicación indique expresamente lo contrario. Ante dudas sobre un artículo, consultanos antes de realizar el pedido.
              </p>
            </section>

            <section>
              <h2 className="font-serif text-lg font-semibold text-gold-300">2. Precios, stock y pedidos</h2>
              <p className="mt-1.5 text-xs sm:text-sm">
                Los precios se muestran en pesos argentinos. La disponibilidad se confirma al revisar el pedido; enviar una orden no significa que el pago ya haya sido aprobado. El pedido queda sujeto a verificación de la transferencia y de la disponibilidad de los productos. Si hubiera una diferencia o faltara stock, nos comunicaremos para acordar cómo continuar o cancelar y reintegrar el importe correspondiente.
              </p>
            </section>

            <section>
              <h2 className="font-serif text-lg font-semibold text-gold-300">3. Medios de pago</h2>
              <p className="mt-1.5 text-xs sm:text-sm">
                El pago se realiza por transferencia al alias y titular informados en el checkout. No agregamos recargo por este medio. Podés adjuntar el comprobante para facilitar la verificación; el pedido se confirma cuando la tienda acredita y aprueba el pago.
              </p>
            </section>

            <section>
              <h2 className="font-serif text-lg font-semibold text-gold-300">4. Envíos y retiros</h2>
              <p className="mt-1.5 text-xs sm:text-sm">
                Los envíos se realizan mediante piloto en las localidades de Gran Buenos Aires y CABA que aparecen en el checkout. El costo es fijo por localidad y se informa antes de confirmar la compra; si una tarifa aún no está publicada, no se ofrecerá el envío pago a esa zona. La fecha y franja horaria se coordinan con el cliente y pueden variar por disponibilidad o causas ajenas a la tienda. También se ofrece retiro sin cargo en Av. Luis Vernet 3860, Monte Grande, coordinando previamente.
              </p>
            </section>

            <section>
              <h2 className="font-serif text-lg font-semibold text-gold-300">5. Cambios, devoluciones y reclamos</h2>
              <p className="mt-1.5 text-xs sm:text-sm">
                Si recibís un producto equivocado, dañado o con una falla, escribinos para revisar el caso y buscar una solución. Para agilizar la gestión, conservá el producto y su embalaje y compartí fotos del inconveniente. Las solicitudes se evalúan según el estado del artículo y la normativa aplicable; esta política no limita los derechos que correspondan por ley. Contacto: WhatsApp <strong>11 3106-6550</strong>.
              </p>
            </section>

            <section>
              <h2 className="font-serif text-lg font-semibold text-gold-300">6. Datos personales</h2>
              <p className="mt-1.5 text-xs sm:text-sm">
                Usamos los datos que ingresás (por ejemplo, nombre, contacto y domicilio) para gestionar el pedido, verificar el pago y coordinar la entrega o el retiro. Mantenelos correctos y contactanos si necesitás solicitar una corrección o consultar sobre su tratamiento.
              </p>
            </section>

            <section>
              <h2 className="font-serif text-lg font-semibold text-gold-300">7. Aceptación y contacto</h2>
              <p className="mt-1.5 text-xs sm:text-sm">
                Al finalizar una compra confirmás que revisaste el producto, la localidad y el costo de entrega seleccionados. Si necesitás asistencia antes o después de comprar, podés comunicarte por WhatsApp al <strong>11 3106-6550</strong>.
              </p>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
