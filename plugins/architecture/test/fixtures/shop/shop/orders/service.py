import shop.mail.listeners, shop.stock.listeners  # noqa: F401  registers the listeners
from shop.platform.journal import record

def pay(db, order_id):
    with db.transaction() as _:
        row = db.execute("UPDATE orders SET status = 'paid' WHERE id = %s AND status = 'new' RETURNING customer_id, email, total_cents", (order_id,)).fetchone()
        if row:
            record(db, "order-paid", {"order_id": order_id, "customer_id": row[0], "email": row[1], "total_cents": row[2]})

def cancel(db, order_id):
    with db.transaction() as _:
        row = db.execute("UPDATE orders SET status = 'cancelled' WHERE id = %s AND status = 'paid' RETURNING email", (order_id,)).fetchone()
        if row:
            record(db, "order-cancelled", {"order_id": order_id, "email": row[0]})
