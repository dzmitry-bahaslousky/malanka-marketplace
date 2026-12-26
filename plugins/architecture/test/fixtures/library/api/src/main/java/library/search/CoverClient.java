package library.search;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

@Component
class CoverClient {
    private final RestClient http;

    CoverClient(@Value("${COVERS_BASE_URL}") String baseUrl) {
        this.http = RestClient.create(baseUrl);
    }

    byte[] cover(String isbn) {
        return http.get().uri("/{isbn}.jpg", isbn).retrieve().body(byte[].class);
    }
}
