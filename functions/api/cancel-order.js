const norm = s => String(s || '').replace(/\s+/g, '');

export async function onRequestPost({ request, env }) {
  const b = await request.json().catch(() => null);
  if (!b) return Response.json({ error: 'Invalid request' }, { status: 400 });

  const id = String(b.id || '').trim();
  const phone = norm(b.phone);
  if (!id || !phone) {
    return Response.json({ error: 'Order number and phone are required' }, { status: 400 });
  }

  const order = await env.DB.prepare(
    "SELECT id, phone, status FROM orders WHERE id = ?"
  ).bind(id).first();
  if (!order || norm(order.phone) !== phone) {
    return Response.json({ error: 'Order not found' }, { status: 404 });
  }
  if (order.status !== 'pending') {
    return Response.json({ error: 'This order can no longer be cancelled' }, { status: 409 });
  }

  const { results: items } = await env.DB.prepare(
    "SELECT product_id, qty FROM order_items WHERE order_id = ?"
  ).bind(id).all();

  const stmts = [
    env.DB.prepare("UPDATE orders SET status = 'cancelled' WHERE id = ? AND status = 'pending'").bind(id)
  ];
  for (const it of items) {
    if (it.product_id) {
      stmts.push(env.DB.prepare(
        "UPDATE products SET stock = stock + ? WHERE id = ?"
      ).bind(it.qty, it.product_id));
    }
  }
  await env.DB.batch(stmts);

  return Response.json({ ok: true, id, status: 'cancelled' });
}
