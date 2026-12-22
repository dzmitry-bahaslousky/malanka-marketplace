# Calling other services over HTTP

Read when the code calls another service's HTTP API. The shared web rules in `index.md` also apply.

**How it works.** A remote call is the slowest and least reliable line in your code: the network drops, the other side is slow or down, and while you wait, a request thread of your own is blocked. Every rule below follows from that.

## Rules · [docs](https://docs.spring.io/spring-framework/reference/integration/rest-clients.html)

- Pick the client by the version and the code style: `RestClient` for blocking code where it exists (Framework 6.1, Boot 3.2), else `RestTemplate` built from Boot's `RestTemplateBuilder`; `WebClient` only in reactive code. Where the version supports HTTP interfaces (`@HttpExchange`), declare a frequently used API as an interface and let Spring implement it.
- Build each client once, as a bean, from Boot's builder (so its converters and observability come along), with the base URL and timeouts from a properties record. Clients are thread-safe; never build one per call.
- Set connect and read timeouts on every client. Without them a hung service blocks your threads until they run out.
- Translate remote failures at the edge: 4xx/5xx and I/O errors become your own exception (`RatesUnavailableException`) with the status and the URL in the message. The rest of the code never sees the remote API's types or error format.
- Map only the fields you read into your own record; ignore the rest, so a new field on their side breaks nothing.

**When not to.** Do not call your own application over HTTP to reuse code: call the service bean. Do not put a raw HTTP library or `HttpURLConnection` next to Spring's clients: you lose the shared configuration, converters and metrics.

## How to test · [docs](https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html#testing.spring-boot-applications.autoconfigured-rest-client)

- Test a client with `@RestClientTest(RatesClient.class)` and `MockRestServiceServer`: it answers with prepared responses, no network. Check the request (URL, headers), the mapping, and that a `500` and a timeout become your own exception. Call `verify()` at the end.
- To test real network behaviour (slow responses, dropped connections), use a mock web server such as WireMock or OkHttp `MockWebServer`.

## Before you finish

- [ ] One client bean, from Boot's builder, with base URL and timeouts from properties
- [ ] Remote errors become your own exception; no remote types outside the client
- [ ] Tests cover a success, a `4xx`/`5xx` and a timeout

## Example

```java
@ConfigurationProperties("rates")
@Validated
record RatesProperties(@NotNull URI baseUrl, @NotNull Duration connectTimeout, @NotNull Duration readTimeout) {}

@Component
class RatesClient {
    private final RestClient restClient;   // RestTemplate from RestTemplateBuilder on versions without RestClient

    RatesClient(RestClient.Builder builder, RatesProperties properties) {
        var http = HttpClient.newBuilder().connectTimeout(properties.connectTimeout()).build();
        var requestFactory = new JdkClientHttpRequestFactory(http);
        requestFactory.setReadTimeout(properties.readTimeout());
        this.restClient = builder
                .baseUrl(properties.baseUrl().toString())
                .requestFactory(requestFactory)
                .build();
    }

    BigDecimal rate(String from, String to) {
        try {
            return restClient.get().uri("/rates/{from}/{to}", from, to)
                    .retrieve()
                    .body(RateResponse.class)
                    .rate();
        } catch (RestClientException e) {
            throw new RatesUnavailableException(from, to, e);
        }
    }

    record RateResponse(BigDecimal rate) {}
}
```
