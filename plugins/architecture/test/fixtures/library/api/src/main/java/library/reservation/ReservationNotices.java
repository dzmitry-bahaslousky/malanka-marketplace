package library.reservation;

import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.stereotype.Component;

@Component
class ReservationNotices {
    private final RabbitTemplate rabbit;

    ReservationNotices(RabbitTemplate rabbit) {
        this.rabbit = rabbit;
    }

    void bookIsReady(long reservationId, String email) {
        rabbit.convertAndSend("reservation-notices", new Notice(reservationId, email));
    }

    record Notice(long reservationId, String email) {}
}
