package com.example.orders;

import java.math.BigDecimal;

public class Order {
    private final String customer;
    private final BigDecimal total;
    private final boolean paid;

    public Order(String customer, BigDecimal total, boolean paid) {
        this.customer = customer;
        this.total = total;
        this.paid = paid;
    }

    public String getCustomer() {
        return customer;
    }

    public BigDecimal getTotal() {
        return total;
    }

    public boolean isPaid() {
        return paid;
    }
}
