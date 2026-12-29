import time
import shop.mail.listeners, shop.stock.listeners  # noqa: F401  registers the listeners
from shop.platform.db import connect
from shop.platform.journal import deliver_one

if __name__ == "__main__":
    with connect() as db:
        while True:
            if not deliver_one(db):
                time.sleep(1)
