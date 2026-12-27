package com.example.orders;

import static org.junit.Assert.assertEquals;

import java.math.BigDecimal;
import java.util.List;
import org.junit.Test;

public class OrderReportTest {
    @Test
    public void countsPaidOrders() {
        Order paid = new Order("Ann", BigDecimal.TEN, true);
        Order open = new Order("Bob", BigDecimal.ONE, false);

        assertEquals(1, new OrderReport(List.of(paid, open)).countPaid());
    }
}
