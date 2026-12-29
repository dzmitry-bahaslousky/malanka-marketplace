from shop.platform.journal import listen

@listen("order-cancelled", "stock-return")
def put_back(db, journal_id, body):
    db.execute("UPDATE stock s SET quantity = s.quantity + l.quantity FROM order_lines l WHERE l.order_id = %s AND l.product_id = s.product_id", (body["order_id"],))
