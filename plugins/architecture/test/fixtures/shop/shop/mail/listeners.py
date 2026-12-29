import os, smtplib
from shop.platform.journal import listen

@listen("order-paid", "mail-receipt")
def receipt(db, journal_id, body):
    with smtplib.SMTP(os.environ["SMTP_HOST"]) as smtp:
        smtp.sendmail("shop@example.com", body["email"], f"Message-ID: <journal-{journal_id}@example.com>\nSubject: Thank you\n\nOrder {body['order_id']} is paid.")
