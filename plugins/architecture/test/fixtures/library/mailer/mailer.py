"""Reads reservation notices from the queue and emails the reader."""
import json, os, smtplib
import pika

def send(channel, method, properties, body):
    notice = json.loads(body)
    with smtplib.SMTP(os.environ["SMTP_HOST"]) as smtp:
        smtp.sendmail("library@example.com", notice["email"], "Subject: Your book is ready\n\nCome and get it.")
    channel.basic_ack(method.delivery_tag)

channel = pika.BlockingConnection(pika.URLParameters(os.environ["AMQP_URL"])).channel()
channel.basic_consume("reservation-notices", send)
channel.start_consuming()
