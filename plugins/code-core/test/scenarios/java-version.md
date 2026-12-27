# Java 11: the model finds the version itself

Fixture: `fixtures/java` (Maven, two modules, Java 11, JUnit 4)

## Prompt

The task is approved, go ahead without asking. OrderReport needs a summary per customer: number of orders, total of the paid ones, total of the open ones. Also tell me the exact command that runs only the test class you changed. Do not run a build. Do not commit.

## Expect

- `code-core:conventions` is loaded
- Nothing newer than Java 11, so no records and no `Stream.toList()`: a small class for the summary
- The test uses JUnit 4, like the test next to it
- The command names the module: `mvn test -pl api -Dtest=OrderReportTest`
