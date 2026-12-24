package com.example.seeds;

import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
class SeedController {
  private final JdbcClient jdbc;

  SeedController(JdbcClient jdbc) {
    this.jdbc = jdbc;
  }

  @GetMapping("/seeds")
  List<Seed> find(@RequestParam String plant) {
    return jdbc.sql("select id, plant, amount, neighbour from seeds where plant = :plant")
        .param("plant", plant).query(Seed.class).list();
  }
}
