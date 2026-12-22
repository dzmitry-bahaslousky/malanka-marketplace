package com.example.billing;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

@RestController
public class InvoiceController {
    @Autowired InvoiceService service;

    @PostMapping("/createInvoice")
    public Invoice create(@RequestBody Invoice invoice) {
        try {
            return service.create(invoice);
        } catch (Exception e) {
            return null;
        }
    }

    @GetMapping("/getInvoice")
    public Invoice get(@RequestParam Long id) {
        return service.get(id);
    }
}
