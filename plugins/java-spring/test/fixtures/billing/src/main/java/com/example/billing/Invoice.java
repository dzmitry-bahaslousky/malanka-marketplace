package com.example.billing;

import java.math.BigDecimal;

public class Invoice {
    public Long id;
    public String number;
    public String customer;
    public BigDecimal amount;
    public String status;
    public String internalNote;
}
