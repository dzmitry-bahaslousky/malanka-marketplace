package com.example.billing;

import java.util.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class InvoiceService {
    @Autowired InvoiceStore store;
    @Value("${billing.max-amount}") String maxAmount;
    private Invoice lastCreated;

    public Invoice create(Invoice invoice) {
        lastCreated = store.save(invoice);
        return lastCreated;
    }

    public Invoice get(Long id) {
        return store.find(id).orElse(null);
    }
}
