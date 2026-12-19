---
name: setup
description: Set up a Java project for Claude Code — find its build tool, Java version, frameworks, test stack and code checkers, check the local JDK and build wrapper, and write a "Java" section with the build and test commands into the project's CLAUDE.md. Runs only when the user calls it with /java-core:setup; never starts on its own.
disable-model-invocation: true
---

# Java project setup

The `conventions` skill holds the rules for every Java project. What differs from project to project (how to build it, how to run one test, which Java version and libraries it uses) belongs in the project's own `CLAUDE.md`. A plugin cannot ship that file, so this skill finds those facts and proposes the section.

## What this skill never does

- Never write or change a file before the user agrees to the exact text.
- Never install a JDK, Maven, Gradle or anything else. Report what is missing and how to get it.
- Never read `.env` files, `application-*.properties`/`.yml` values or other files with secrets. Look at file names and build files only.
- Never run a full build or the whole test suite. The checks below run only `--version` commands.

## Steps

### 1. Find the facts

Read the build files at the project root and in its modules. For each fact, keep the file and line it came from.

| Fact | Where to look |
|---|---|
| Build tool | `pom.xml` → Maven; `build.gradle` or `build.gradle.kts` → Gradle; `settings.gradle(.kts)` or `<modules>` → multi-module |
| Wrapper | `mvnw` / `mvnw.cmd`, `gradlew` / `gradlew.bat`. Prefer the wrapper over a global `mvn` or `gradle` |
| Java version | Maven: `maven.compiler.release`, `maven.compiler.source`, `java.version`, compiler plugin `<release>`. Gradle: `java { toolchain { languageVersion = JavaLanguageVersion.of(N) } }`, `sourceCompatibility`. Also `.java-version`, `.sdkmanrc`, `.tool-versions` |
| Framework | `spring-boot-starter-parent` or `org.springframework.boot` plugin → Spring Boot (note its version); `io.quarkus` → Quarkus; `io.micronaut` → Micronaut |
| Test stack | `junit-jupiter` → JUnit 5; `junit:junit` → JUnit 4; `mockito`, `assertj`, `testcontainers`, `spring-boot-starter-test` |
| Code generation | `lombok`, `mapstruct` |
| Code checkers and formatters | `maven-checkstyle-plugin` / `checkstyle`, `spotless`, `maven-pmd-plugin` / `pmd`, `spotbugs`, `jacoco`, `.editorconfig` |

When a fact is not in the files, write it down as unknown. Do not guess.

### 2. Check the machine

Run only these, from the project root:

```bash
java -version
./mvnw --version     # Maven projects with a wrapper
./gradlew --version  # Gradle projects with a wrapper
```

On Windows use `mvnw.cmd` / `gradlew.bat`. Without a wrapper, try `mvn --version` or `gradle --version`.

Compare the JDK's major version with the project's Java version. When they differ, or a command fails, say what is wrong and what the user can do (for example: "The project needs Java 21, the machine has 17. Install JDK 21 or select it with SDKMAN: `sdk install java 21-tem`"). Do not fix it yourself.

### 3. Propose the CLAUDE.md section

Read the project's `CLAUDE.md` if it exists. When it already has a Java section, propose only the lines that are missing or no longer true, and keep everything else.

Fill in this template with what step 1 found. Leave out a line whose fact is unknown or does not apply.

```markdown
## Java

- Java <version>, <Maven|Gradle> <single-module|multi-module>, <framework and version>.
- Build: `<command>`
- All tests: `<command>`
- One test class: `<command>`
- One test method: `<command>`
- Format / check: `<command>`
- Tests use <JUnit 5, Mockito, AssertJ, Testcontainers>.
- <Lombok | MapStruct> is used: <one line on what that means for edits, e.g. "keep using Lombok annotations instead of writing getters">.
```

Commands by build tool (use the wrapper when the project has one):

| Task | Maven | Gradle |
|---|---|---|
| Build without tests | `./mvnw -q package -DskipTests` | `./gradlew build -x test` |
| All tests | `./mvnw test` | `./gradlew test` |
| One test class | `./mvnw test -Dtest=InvoiceServiceTest` | `./gradlew test --tests InvoiceServiceTest` |
| One test method | `./mvnw test -Dtest=InvoiceServiceTest#calculatesTotal` | `./gradlew test --tests InvoiceServiceTest.calculatesTotal` |
| One module | add `-pl <module> -am` | prefix the task: `:<module>:test` |
| Spotless | `./mvnw spotless:apply` | `./gradlew spotlessApply` |
| Checkstyle | `./mvnw checkstyle:check` | `./gradlew checkstyleMain` |

Show the user:

1. What you found, at most one line per fact, each with its file (`pom.xml:42 — Java 21`).
2. The result of the machine check.
3. The exact section text, and where it goes in `CLAUDE.md` (a new file, a new section, or the lines that change).

Then ask, in the user's language, whether to write it. Write the section only after a clear yes. When the project has no `CLAUDE.md`, create one that holds only this section.

## After writing

Tell the user in one line what was written and where, and that they can edit or remove the section like any other part of `CLAUDE.md`.
