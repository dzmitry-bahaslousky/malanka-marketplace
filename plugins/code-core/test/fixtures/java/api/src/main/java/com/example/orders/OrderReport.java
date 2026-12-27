package com.example.orders;

import java.util.List;

public class OrderReport {
    private final List<Order> orders;

    public OrderReport(List<Order> orders) {
        this.orders = orders;
    }

    public long countPaid() {
        return orders.stream().filter(Order::isPaid).count();
    }
}
