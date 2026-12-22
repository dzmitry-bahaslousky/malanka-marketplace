package com.example.billing;

import java.util.*;
import org.springframework.stereotype.Component;

@Component
public class InvoiceStore {
    private final Map<Long, Invoice> invoices = new HashMap<>();
    public Optional<Invoice> find(Long id) { return Optional.ofNullable(invoices.get(id)); }
    public Collection<Invoice> all() { return invoices.values(); }
    public Invoice save(Invoice invoice) { invoices.put(invoice.id, invoice); return invoice; }
}
